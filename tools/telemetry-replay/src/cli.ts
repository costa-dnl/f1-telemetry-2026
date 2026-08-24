import dgram from "node:dgram";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { carDamagePacket, carStatusPacket, carTelemetry2Packet, carTelemetryPacket, eventPacket, lapDataPacket, motionPacket, participantsPacket, sessionHistoryPacket, sessionPacket } from "./packets.js";

const MAGIC = Buffer.from("F1TR2026", "ascii");
const args = process.argv.slice(2);
const command = args[0];

function option(name: string, fallback?: string) {
  const direct = args.find((value) => value.startsWith(`--${name}=`));
  if (direct) return direct.slice(name.length + 3);
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
}

const host = option("host", "127.0.0.1")!;
const port = Number(option("port", "20777"));

async function send(socket: dgram.Socket, packet: Buffer) {
  await new Promise<void>((resolve, reject) => socket.send(packet, port, host, (error) => error ? reject(error) : resolve()));
}

async function simulate() {
  const durationSeconds = Number(option("duration", "120"));
  const rateHz = Number(option("rate", "60"));
  const socket = dgram.createSocket("udp4");
  const startedAt = performance.now();
  let frame = 0;
  const emittedEvents = new Set<string>();
  const emitOnce = async (key: string, at: number, code: string, details: number[]) => {
    if (sessionTimeNow >= at && !emittedEvents.has(key)) { emittedEvents.add(key); await send(socket, eventPacket(frame, sessionTimeNow, code, details)); }
  };
  let sessionTimeNow = 0;
  console.log(`Simulating F1 2026 telemetry to ${host}:${port} at ${rateHz} Hz for ${durationSeconds}s`);
  const timer = setInterval(async () => {
    const sessionTime = (performance.now() - startedAt) / 1000;
    sessionTimeNow = sessionTime;
    frame++;
    await send(socket, motionPacket(frame, sessionTime));
    await send(socket, carTelemetryPacket(frame, sessionTime));
    await send(socket, lapDataPacket(frame, sessionTime));
    await send(socket, carStatusPacket(frame, sessionTime));
    await send(socket, carTelemetry2Packet(frame, sessionTime));
    if (frame % rateHz === 0) {
      await send(socket, sessionHistoryPacket(frame, sessionTime));
      await send(socket, carDamagePacket(frame, sessionTime));
      await send(socket, sessionPacket(frame, sessionTime));
    }
    if (frame === 1 || frame % (rateHz * 5) === 0) await send(socket, participantsPacket(frame, sessionTime));
    await emitOnce("collision", 2, "COLL", [6, 7, 1]);
    await emitOnce("warning", 3, "PENA", [5, 18, 0, 255, 0, 1, 0]);
    await emitOnce("drive-through", 4, "PENA", [0, 21, 4, 255, 0, 1, 0]);
    await emitOnce("vsc", 5, "SCAR", [2, 0]);
    await emitOnce("drive-through-served", 6, "DTSV", [4]);
    await emitOnce("red-flag", 7, "RDFL", []);
    if (sessionTime >= durationSeconds) { clearInterval(timer); socket.close(); console.log("Simulation complete"); }
  }, Math.round(1000 / rateHz));
}

async function replay() {
  const file = option("file");
  if (!file) throw new Error("Replay requires --file <capture.f1tr>");
  const speed = Number(option("speed", "1"));
  if (!(speed > 0)) throw new Error("--speed must be greater than zero");
  const data = await readFile(path.resolve(process.env.INIT_CWD ?? process.cwd(), file));
  if (!data.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Invalid capture header");
  const records: Array<{ at: number; packet: Buffer }> = [];
  let offset = MAGIC.length;
  while (offset < data.length) {
    if (offset + 6 > data.length) throw new Error("Truncated capture record header");
    const at = data.readUInt32LE(offset);
    const length = data.readUInt16LE(offset + 4);
    offset += 6;
    if (offset + length > data.length) throw new Error("Truncated capture packet");
    records.push({ at, packet: data.subarray(offset, offset + length) });
    offset += length;
  }
  const socket = dgram.createSocket("udp4");
  const replaySessionUid = BigInt(Date.now());
  console.log(`Replaying ${records.length} packets to ${host}:${port} at ${speed}x with isolated session ${replaySessionUid}`);
  const start = performance.now();
  for (const record of records) {
    const target = record.at / speed;
    const delay = target - (performance.now() - start);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    const packet = Buffer.from(record.packet);
    if (packet.length >= 15) packet.writeBigUInt64LE(replaySessionUid, 7);
    await send(socket, packet);
  }
  socket.close();
  console.log("Replay complete");
}

async function analyze() {
  const file = option("file"); if (!file) throw new Error("Analyze requires --file <capture.f1tr>");
  const data = await readFile(path.resolve(process.env.INIT_CWD ?? process.cwd(), file));
  if (!data.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Invalid capture header");
  let offset = MAGIC.length, records = 0, nonIncreasing = 0;
  const packetIds = new Map<number, number>(), sessionUids = new Map<string, number>(), frames = new Map<string, number>();
  while (offset < data.length) {
    if (offset + 6 > data.length) throw new Error("Truncated capture record header");
    const length = data.readUInt16LE(offset + 4); offset += 6;
    if (offset + length > data.length) throw new Error("Truncated capture packet");
    const packetId = data.readUInt8(offset + 6), sessionUid = data.readBigUInt64LE(offset + 7).toString(), frame = data.readUInt32LE(offset + 23);
    packetIds.set(packetId, (packetIds.get(packetId) ?? 0) + 1); sessionUids.set(sessionUid, (sessionUids.get(sessionUid) ?? 0) + 1);
    const flow = `${sessionUid}:${packetId}`, previous = frames.get(flow); if (previous !== undefined && frame <= previous) nonIncreasing++; frames.set(flow, frame);
    offset += length; records++;
  }
  console.log(JSON.stringify({ file: path.resolve(process.env.INIT_CWD ?? process.cwd(), file), records, bytes: data.length,
    packetIds: Object.fromEntries(packetIds), sessionUids: Object.fromEntries(sessionUids), nonIncreasingWithinSessionAndType: nonIncreasing, complete: offset === data.length }, null, 2));
}

if (command === "simulate") await simulate();
else if (command === "replay") await replay();
else if (command === "analyze") await analyze();
else throw new Error("Use: simulate | replay | analyze");
