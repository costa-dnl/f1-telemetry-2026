interface Sample { distanceM: number; timeMs: number }
interface LapDeltaData { currentLap: number; lastLapTimeMs: number; currentLapTimeMs: number; currentLapInvalid: boolean; lapDistanceM: number }

export class DeltaCalculator {
  private lapNumber: number | null = null;
  private samples: Sample[] = [];
  private lapValid = true;
  private reference: { lapTimeMs: number; samples: Sample[] } | null = null;

  update(lap: LapDeltaData): number | null {
    if (this.lapNumber === null) this.lapNumber = lap.currentLap;
    if (lap.currentLap !== this.lapNumber) {
      if (lap.currentLap > this.lapNumber && this.lapValid && lap.lastLapTimeMs > 0 && this.samples.length >= 10 &&
          (!this.reference || lap.lastLapTimeMs < this.reference.lapTimeMs)) {
        this.reference = { lapTimeMs: lap.lastLapTimeMs, samples: [...this.samples] };
      }
      this.lapNumber = lap.currentLap; this.samples = []; this.lapValid = true;
    }
    const previous = this.samples.at(-1);
    if (previous && (lap.currentLapTimeMs < previous.timeMs || lap.lapDistanceM < previous.distanceM - 30)) {
      this.samples = []; this.lapValid = true;
    }
    if (lap.currentLapInvalid) this.lapValid = false;
    if (lap.lapDistanceM >= 0 && (!this.samples.length || lap.lapDistanceM > this.samples.at(-1)!.distanceM + 1)) {
      this.samples.push({ distanceM: lap.lapDistanceM, timeMs: lap.currentLapTimeMs });
    }
    if (!this.reference || lap.lapDistanceM < 0) return null;
    const referenceTime = this.interpolate(this.reference.samples, lap.lapDistanceM);
    return referenceTime === null ? null : lap.currentLapTimeMs - referenceTime;
  }

  hasReference() { return this.reference !== null; }
  referenceLapTimeMs() { return this.reference?.lapTimeMs ?? null; }
  reset() { this.lapNumber = null; this.samples = []; this.lapValid = true; this.reference = null; }

  private interpolate(samples: Sample[], distance: number) {
    if (!samples.length || distance < samples[0].distanceM || distance > samples.at(-1)!.distanceM) return null;
    let low = 0, high = samples.length - 1;
    while (low + 1 < high) { const middle = Math.floor((low + high) / 2); if (samples[middle].distanceM <= distance) low = middle; else high = middle; }
    const before = samples[low], after = samples[high];
    if (after.distanceM === before.distanceM) return before.timeMs;
    return before.timeMs + (after.timeMs - before.timeMs) * ((distance - before.distanceM) / (after.distanceM - before.distanceM));
  }
}
