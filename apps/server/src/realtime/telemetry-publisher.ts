import type { WebSocket } from "ws";
import type { TelemetryStateStore } from "../telemetry/state/telemetry-state-store.js";

export class TelemetryPublisher {
  private readonly clients = new Set<WebSocket>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly store: TelemetryStateStore, private readonly rateHz: number) {}

  add(client: WebSocket) {
    this.clients.add(client);
    client.on("close", () => this.clients.delete(client));
    client.send(JSON.stringify({ type: "serverStatus", schemaVersion: 1, ...this.store.snapshot().connection }));
    client.send(JSON.stringify(this.store.snapshot()));
  }

  start() {
    this.timer = setInterval(() => {
      if (this.clients.size === 0) return;
      const message = JSON.stringify(this.store.snapshot());
      for (const client of this.clients) if (client.readyState === client.OPEN) client.send(message);
    }, Math.round(1000 / this.rateHz));
  }

  stop() { if (this.timer) clearInterval(this.timer); }
}
