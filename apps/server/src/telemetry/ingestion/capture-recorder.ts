import { createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { createWriteStream, type WriteStream } from "node:fs";
import path from "node:path";
import type { UdpDatagram, UdpReceiver } from "./udp-receiver.js";

const MAGIC = Buffer.from("F1TR2026", "ascii");

export class CaptureRecorder {
  private active: { id: string; label: string; startedAt: number; firstReceivedAt: number | null; packets: number; bytes: number; primaryFile: string; mirrorFile: string; primary: WriteStream; mirror: WriteStream; hash: ReturnType<typeof createHash> } | null = null;
  private readonly root: string;

  constructor(receiver: UdpReceiver, root = "recordings-protected") {
    this.root = path.resolve(process.env.INIT_CWD ?? process.cwd(), root);
    receiver.on("datagram", (datagram: UdpDatagram) => this.record(datagram));
  }

  async start(label = "sessao-real") {
    if (this.active) throw new Error("A recording is already active");
    const safeLabel = label.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "sessao-real";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const id = `${stamp}_${safeLabel}_${randomUUID().slice(0, 8)}`;
    const directory = path.join(this.root, id), mirrorDirectory = path.join(this.root, "_mirror", id);
    await Promise.all([mkdir(this.root, { recursive: true }), mkdir(path.join(this.root, "_mirror"), { recursive: true })]);
    await Promise.all([mkdir(directory, { recursive: false }), mkdir(mirrorDirectory, { recursive: false })]);
    const primaryFile = path.join(directory, `${id}.f1tr`), mirrorFile = path.join(mirrorDirectory, `${id}.f1tr`);
    const primary = createWriteStream(primaryFile, { flags: "wx" }), mirror = createWriteStream(mirrorFile, { flags: "wx" });
    primary.write(MAGIC); mirror.write(MAGIC); const hash = createHash("sha256"); hash.update(MAGIC);
    this.active = { id, label: safeLabel, startedAt: Date.now(), firstReceivedAt: null, packets: 0, bytes: MAGIC.length, primaryFile, mirrorFile, primary, mirror, hash };
    return this.status();
  }

  status() {
    const capture = this.active;
    return { recording: Boolean(capture), id: capture?.id ?? null, label: capture?.label ?? null, startedAt: capture?.startedAt ?? null,
      packets: capture?.packets ?? 0, bytes: capture?.bytes ?? 0, primaryFile: capture?.primaryFile ?? null, mirrorFile: capture?.mirrorFile ?? null, protected: Boolean(capture) };
  }

  private record({ buffer, receivedAt }: UdpDatagram) {
    const capture = this.active; if (!capture) return;
    capture.firstReceivedAt ??= receivedAt;
    const header = Buffer.allocUnsafe(6);
    header.writeUInt32LE(receivedAt - capture.firstReceivedAt, 0);
    header.writeUInt16LE(buffer.length, 4);
    capture.primary.write(header); capture.primary.write(buffer); capture.mirror.write(header); capture.mirror.write(buffer);
    capture.hash.update(header); capture.hash.update(buffer); capture.packets++; capture.bytes += header.length + buffer.length;
  }

  async stop() {
    const capture = this.active; if (!capture) throw new Error("No recording is active"); this.active = null;
    await Promise.all([this.finish(capture.primary), this.finish(capture.mirror)]);
    const sha256 = capture.hash.digest("hex"), stoppedAt = Date.now();
    const manifest = JSON.stringify({ schemaVersion: 1, id: capture.id, label: capture.label, startedAt: capture.startedAt, stoppedAt,
      packets: capture.packets, bytes: capture.bytes, sha256, primaryFile: capture.primaryFile, mirrorFile: capture.mirrorFile,
      deletionPolicy: "No application deletion endpoint; capture files are read-only." }, null, 2);
    const manifests = [path.join(path.dirname(capture.primaryFile), "manifest.json"), path.join(path.dirname(capture.mirrorFile), "manifest.json")];
    await Promise.all(manifests.map((file) => writeFile(file, manifest, { flag: "wx" })));
    await Promise.all([capture.primaryFile, capture.mirrorFile, ...manifests].map((file) => chmod(file, 0o444)));
    return { recording: false, id: capture.id, label: capture.label, startedAt: capture.startedAt, packets: capture.packets, bytes: capture.bytes,
      primaryFile: capture.primaryFile, mirrorFile: capture.mirrorFile, protected: true, sha256 };
  }

  async close() { if (this.active) await this.stop(); }
  private finish(stream: WriteStream): Promise<void> { return new Promise((resolve, reject) => { stream.once("error", reject); stream.end(resolve); }); }
}
