export type ConnectionStatus = "waiting" | "connected" | "interrupted";

export class ConnectionMonitor {
  private everConnected = false;
  private lastValidPacketAt: number | null = null;

  constructor(private readonly timeoutMs: number, private readonly now: () => number = Date.now) {}

  markValidPacket(receivedAt = this.now()) {
    this.everConnected = true;
    this.lastValidPacketAt = receivedAt;
  }

  status(at = this.now()): ConnectionStatus {
    if (this.lastValidPacketAt === null) return "waiting";
    if (at - this.lastValidPacketAt <= this.timeoutMs) return "connected";
    return this.everConnected ? "interrupted" : "waiting";
  }

  lastSeenAt() {
    return this.lastValidPacketAt;
  }
}
