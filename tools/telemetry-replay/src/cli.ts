import dgram from "node:dgram";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PacketParseError, parseHeader, parsePacket } from "@f1/protocol-2026";
import { carDamagePacket, carSetupsPacket, carStatusPacket, carTelemetry2Packet, carTelemetryPacket, eventPacket, lapDataPacket, motionExPacket, motionPacket, participantsPacket, sessionHistoryPacket, sessionPacket } from "./packets.js";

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
    await send(socket, motionExPacket(frame, sessionTime));
    await send(socket, carTelemetryPacket(frame, sessionTime));
    await send(socket, lapDataPacket(frame, sessionTime));
    await send(socket, carStatusPacket(frame, sessionTime));
    await send(socket, carTelemetry2Packet(frame, sessionTime));
    if (frame % rateHz === 0) {
      await send(socket, sessionHistoryPacket(frame, sessionTime));
      await send(socket, carDamagePacket(frame, sessionTime));
      await send(socket, sessionPacket(frame, sessionTime));
      await send(socket, carSetupsPacket(frame, sessionTime));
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
  let offset = MAGIC.length, records = 0, duplicateFrames = 0, backwardsFrames = 0, accepted = 0, unsupported = 0, invalid = 0;
  const packetIds = new Map<number, number>(), sessionUids = new Map<string, number>(), frames = new Map<string, number>();
  const packetSizes = new Map<number, Map<number, number>>(), outcomes = new Map<string, { outcome: "accepted" | "unsupported" | "invalid"; error?: string }>();
  const errors = new Map<string, number>(), formats = new Map<number, number>(), playerIndexes = new Map<number, number>(), trackIds = new Map<number, number>();
  while (offset < data.length) {
    if (offset + 6 > data.length) throw new Error("Truncated capture record header");
    const length = data.readUInt16LE(offset + 4); offset += 6;
    if (offset + length > data.length) throw new Error("Truncated capture packet");
    const packet = data.subarray(offset, offset + length);
    const packetId = data.readUInt8(offset + 6), sessionUid = data.readBigUInt64LE(offset + 7).toString(), frame = data.readUInt32LE(offset + 23);
    packetIds.set(packetId, (packetIds.get(packetId) ?? 0) + 1); sessionUids.set(sessionUid, (sessionUids.get(sessionUid) ?? 0) + 1);
    const sizes = packetSizes.get(packetId) ?? new Map<number, number>(); sizes.set(length, (sizes.get(length) ?? 0) + 1); packetSizes.set(packetId, sizes);
    const flow = `${sessionUid}:${packetId}`, previous = frames.get(flow); if (previous === frame) duplicateFrames++; else if (previous !== undefined && frame < previous) backwardsFrames++; frames.set(flow, frame);
    let signature = `${packetId}:${length}`;
    try { const header = parseHeader(packet); formats.set(header.packetFormat, (formats.get(header.packetFormat) ?? 0) + 1); playerIndexes.set(header.playerCarIndex, (playerIndexes.get(header.playerCarIndex) ?? 0) + 1); signature += `:${header.packetFormat}:${header.packetVersion}:${header.playerCarIndex}`; }
    catch (error) { signature += ":invalid-header"; }
    let outcome = outcomes.get(signature);
    if (!outcome) {
      try {
        const parsed = parsePacket(packet); outcome = { outcome: "accepted" };
        if (parsed.kind === "session") trackIds.set(parsed.session.trackId, (trackIds.get(parsed.session.trackId) ?? 0) + 1);
      } catch (error) {
        const unsupportedPacket = error instanceof PacketParseError && error.code === "UNSUPPORTED_PACKET";
        outcome = { outcome: unsupportedPacket ? "unsupported" : "invalid", error: error instanceof Error ? error.message : String(error) };
      }
      outcomes.set(signature, outcome);
    }
    if (outcome.outcome === "accepted") accepted++; else if (outcome.outcome === "unsupported") unsupported++; else invalid++;
    if (outcome.error) errors.set(outcome.error, (errors.get(outcome.error) ?? 0) + 1);
    offset += length; records++;
  }
  const namedPacketIds: Record<number, string> = { 0:"Motion",1:"Session",2:"Lap Data",3:"Event",4:"Participants",5:"Car Setups",6:"Car Telemetry",7:"Car Status",8:"Final Classification",9:"Lobby Info",10:"Car Damage",11:"Session History",12:"Tyre Sets",13:"Motion Ex",14:"Time Trial",15:"Lap Positions",16:"Car Telemetry 2" };
  const packetBreakdown = Object.fromEntries([...packetIds].map(([id, count]) => [id, { name: namedPacketIds[id] ?? "Unknown", count, sizes: Object.fromEntries(packetSizes.get(id) ?? []) }]));
  console.log(JSON.stringify({ file: path.resolve(process.env.INIT_CWD ?? process.cwd(), file), records, bytes: data.length,
    integrity: { complete: offset === data.length, duplicateFrames, backwardsFrames }, parser: { accepted, unsupported, invalid, errors: Object.fromEntries(errors) },
    packetIds: packetBreakdown, formats: Object.fromEntries(formats), sessionUids: Object.fromEntries(sessionUids), playerIndexes: Object.fromEntries(playerIndexes), trackIds: Object.fromEntries(trackIds) }, null, 2));
}

if (command === "simulate") await simulate();
else if (command === "replay") await replay();
else if (command === "analyze") await analyze();
else throw new Error("Use: simulate | replay | analyze");
