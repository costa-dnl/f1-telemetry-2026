export interface TelemetryMetrics {
  received: number;
  accepted: number;
  invalid: number;
  unsupported: number;
  outOfOrder: number;
  lastSource: string | null;
  lastError: string | null;
  lastUnsupported: string | null;
}

export class TelemetryDiagnostics {
  private receivedTimes: number[] = [];
  readonly metrics: TelemetryMetrics = {
    received: 0,
    accepted: 0,
    invalid: 0,
    unsupported: 0,
    outOfOrder: 0,
    lastSource: null,
    lastError: null,
    lastUnsupported: null
  };

  recordReceived(at: number) {
    this.metrics.received++;
    this.receivedTimes.push(at);
    this.prune(at);
  }

  packetsPerSecond(at = Date.now()) {
    this.prune(at);
    return this.receivedTimes.length;
  }

  private prune(at: number) {
    const cutoff = at - 1000;
    let remove = 0;
    while (remove < this.receivedTimes.length && this.receivedTimes[remove] < cutoff) remove++;
    if (remove) this.receivedTimes.splice(0, remove);
  }
}
