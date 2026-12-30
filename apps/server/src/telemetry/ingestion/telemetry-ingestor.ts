import { PacketParseError, parseHeader, parsePacket } from "@f1/protocol-2026";
import type { UdpDatagram, UdpReceiver } from "./udp-receiver.js";
import type { TelemetryStateStore } from "../state/telemetry-state-store.js";
import type { TelemetryDiagnostics } from "../diagnostics/telemetry-diagnostics.js";

export class TelemetryIngestor {
  constructor(receiver: UdpReceiver, private readonly store: TelemetryStateStore, private readonly diagnostics: TelemetryDiagnostics) {
    receiver.on("datagram", (datagram: UdpDatagram) => this.handle(datagram));
  }

  private handle({ buffer, remote, receivedAt }: UdpDatagram) {
    const metrics = this.diagnostics.metrics;
    this.diagnostics.recordReceived(receivedAt);
    metrics.lastSource = `${remote.address}:${remote.port}`;
    try {
      const packet = parsePacket(buffer);
      this.store.apply(packet, receivedAt);
    } catch (error) {
      if (error instanceof PacketParseError && error.code === "UNSUPPORTED_PACKET") {
        try {
          parseHeader(buffer);
          metrics.unsupported++;
          metrics.lastUnsupported = error.message;
          return;
        } catch {
          metrics.invalid++;
        }
      } else {
        metrics.invalid++;
      }
      metrics.lastError = error instanceof Error ? error.message : String(error);
    }
  }
}
