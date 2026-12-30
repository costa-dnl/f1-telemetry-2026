import type { WebSocket } from "ws";
import type { TelemetryStateStore } from "../telemetry/state/telemetry-state-store.js";
import { RaceEngineer, type EngineerClientCommand } from "../engineer/race-engineer.js";

export class TelemetryPublisher {
  private readonly clients = new Map<WebSocket, string | null>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly store: TelemetryStateStore, private readonly rateHz: number, private readonly engineer: RaceEngineer) {
    this.engineer.on("changed", () => this.broadcastEngineer());
  }

  add(client: WebSocket) {
    this.clients.set(client, null);
    client.on("message", (data) => this.handleClientMessage(client, data.toString()));
    client.on("close", () => { const clientId=this.clients.get(client);this.clients.delete(client);if(clientId)this.engineer.disconnect(clientId); });
    client.send(JSON.stringify({ type: "serverStatus", schemaVersion: 1, ...this.store.snapshot().connection }));
    client.send(JSON.stringify(this.store.snapshot()));
    client.send(JSON.stringify(this.engineer.state(null)));
  }

  start() {
    this.timer = setInterval(() => {
      const snapshot = this.store.snapshot(); this.engineer.update(snapshot);
      if (this.clients.size === 0) return;
      const message = JSON.stringify(snapshot);
      for (const client of this.clients.keys()) if (client.readyState === client.OPEN) client.send(message);
    }, Math.round(1000 / this.rateHz));
  }

  stop() { if (this.timer) clearInterval(this.timer); }

  private handleClientMessage(client: WebSocket, raw: string) {
    let command: EngineerClientCommand;
    try { command = JSON.parse(raw) as EngineerClientCommand; } catch { return; }
    if (!command || typeof command.clientId !== "string" || command.clientId.length < 8 || command.clientId.length > 100) return;
    if (command.type === "engineerClientState" && typeof command.voiceEnabled === "boolean") {
      const previous=this.clients.get(client);if(previous&&previous!==command.clientId)this.engineer.disconnect(previous);
      this.clients.set(client,command.clientId);this.engineer.setClientState(command.clientId,command.voiceEnabled);client.send(JSON.stringify(this.engineer.state(command.clientId)));return;
    }
    if (this.clients.get(client) !== command.clientId) return;
    if (command.type === "engineerAck" && Number.isInteger(command.messageId) && ["speaking","read","playbackError"].includes(command.outcome)) this.engineer.acknowledge(command.clientId,command.messageId,command.outcome);
    if (command.type === "engineerRemove" && Number.isInteger(command.messageId)) this.engineer.remove(command.messageId,command.clientId);
    if (command.type === "engineerClearPending") this.engineer.clear(command.clientId);
    if (command.type === "engineerTest") this.engineer.test();
  }

  private broadcastEngineer() {
    for (const [client,clientId] of this.clients) if (client.readyState === client.OPEN) client.send(JSON.stringify({ type:"engineerMessage",schemaVersion:1,state:this.engineer.state(clientId) }));
  }
}
