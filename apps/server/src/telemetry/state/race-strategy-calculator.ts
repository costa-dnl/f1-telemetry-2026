interface StrategyLapData { currentLap: number }

export interface RaceStrategySnapshot {
  fuelConsumptionKgPerLap: number | null;
  fuelRequiredKg: number | null;
  fuelMarginKg: number | null;
  fuelAutonomyLaps: number | null;
  tyreWearPercentPerLap: number | null;
  tyreLifeRemainingLaps: number | null;
  pitWindow: { opensInLaps: number; closesInLaps: number } | null;
  recommendation: string;
  reason: string;
  confidence: "low" | "medium" | "high";
  sampleCount: number;
}

export class RaceStrategyCalculator {
  private lap: number | null = null;
  private fuelKg: number | null = null;
  private lapStartFuelKg: number | null = null;
  private wearPercent: number | null = null;
  private lapStartWearPercent: number | null = null;
  private tyreAgeLaps: number | null = null;
  private fuelSamples: number[] = [];
  private wearSamples: number[] = [];

  updateStatus(fuelKg: number, tyreAgeLaps: number) {
    if (Number.isFinite(fuelKg) && fuelKg >= 0) this.fuelKg = fuelKg;
    if (Number.isFinite(tyreAgeLaps) && tyreAgeLaps >= 0) {
      if (this.tyreAgeLaps !== null && tyreAgeLaps < this.tyreAgeLaps) this.resetTyreSet();
      this.tyreAgeLaps = tyreAgeLaps;
    }
  }

  updateWear(values: number[]) {
    const valid = values.filter((value) => Number.isFinite(value) && value >= 0 && value <= 100);
    if (!valid.length) return;
    const wear = valid.reduce((sum, value) => sum + value, 0) / valid.length;
    if (this.wearPercent !== null && wear < this.wearPercent - 0.5) this.resetTyreSet();
    this.wearPercent = wear;
  }

  updateLap(data: StrategyLapData) {
    if (this.lap === null) {
      this.lap = data.currentLap;
      this.lapStartFuelKg = this.fuelKg;
      this.lapStartWearPercent = this.wearPercent;
      return;
    }
    if (data.currentLap < this.lap) { this.resetSamples(); this.lap = data.currentLap; return; }
    if (data.currentLap === this.lap) return;
    if (data.currentLap === this.lap + 1) {
      if (this.fuelKg !== null && this.lapStartFuelKg !== null) this.addSample(this.fuelSamples, this.lapStartFuelKg - this.fuelKg, 0.05, 10);
      if (this.wearPercent !== null && this.lapStartWearPercent !== null) this.addSample(this.wearSamples, this.wearPercent - this.lapStartWearPercent, 0.01, 30);
    } else this.resetSamples();
    this.lap = data.currentLap;
    this.lapStartFuelKg = this.fuelKg;
    this.lapStartWearPercent = this.wearPercent;
  }

  snapshot(totalLaps: number | null, currentLap: number | null, rainPercentage: number | null): RaceStrategySnapshot {
    const fuelConsumption = this.average(this.fuelSamples);
    const wearRate = this.average(this.wearSamples);
    const remainingLaps = totalLaps !== null && currentLap !== null ? Math.max(0, totalLaps - currentLap + 1) : null;
    const fuelRequired = fuelConsumption !== null && remainingLaps !== null ? fuelConsumption * remainingLaps + Math.min(0.5, fuelConsumption * 0.25) : null;
    const fuelMargin = fuelRequired !== null && this.fuelKg !== null ? this.fuelKg - fuelRequired : null;
    const autonomy = fuelConsumption !== null && this.fuelKg !== null ? this.fuelKg / fuelConsumption : null;
    const tyreLife = wearRate !== null && this.wearPercent !== null ? Math.max(0, (80 - this.wearPercent) / wearRate) : null;
    const pitWindow = tyreLife !== null && remainingLaps !== null && tyreLife < remainingLaps
      ? { opensInLaps: Math.max(0, Math.floor(tyreLife - 3)), closesInLaps: Math.max(0, Math.floor(tyreLife)) }
      : null;
    const sampleCount = Math.min(this.fuelSamples.length || Number.MAX_SAFE_INTEGER, this.wearSamples.length || Number.MAX_SAFE_INTEGER);
    const effectiveSamples = sampleCount === Number.MAX_SAFE_INTEGER ? Math.max(this.fuelSamples.length, this.wearSamples.length) : sampleCount;
    const confidence = effectiveSamples >= 4 ? "high" : effectiveSamples >= 2 ? "medium" : "low";
    let recommendation = "Colete mais voltas para formar uma referência";
    let reason = "É necessária ao menos uma volta completa com dados válidos.";
    if (rainPercentage !== null && rainPercentage >= 50) {
      recommendation = "Prepare uma troca para pneus de chuva"; reason = `${rainPercentage}% de probabilidade indicada pela previsão da sessão.`;
    } else if (fuelMargin !== null && fuelMargin < -0.2) {
      recommendation = "Economize combustível"; reason = `Déficit projetado de ${Math.abs(fuelMargin).toFixed(1)} kg até o final.`;
    } else if (pitWindow) {
      recommendation = pitWindow.opensInLaps === 0 ? "Janela de parada aberta" : `Planeje a parada em ${pitWindow.opensInLaps} voltas`;
      reason = `Vida útil estimada dos pneus: ${tyreLife!.toFixed(1)} voltas.`;
    } else if (fuelMargin !== null && tyreLife !== null) {
      recommendation = "Mantenha o plano atual"; reason = `Margem de combustível de ${fuelMargin.toFixed(1)} kg e pneus dentro da janela estimada.`;
    }
    return { fuelConsumptionKgPerLap: fuelConsumption, fuelRequiredKg: fuelRequired, fuelMarginKg: fuelMargin,
      fuelAutonomyLaps: autonomy, tyreWearPercentPerLap: wearRate, tyreLifeRemainingLaps: tyreLife, pitWindow,
      recommendation, reason, confidence, sampleCount: effectiveSamples };
  }

  reset() { this.lap = null; this.fuelKg = null; this.lapStartFuelKg = null; this.wearPercent = null; this.lapStartWearPercent = null; this.tyreAgeLaps = null; this.resetSamples(); }

  /** Descarta a referência do jogo anterior; a volta da troca é parcial e não vira amostra. */
  private resetTyreSet() { this.wearSamples = []; this.wearPercent = null; this.lapStartWearPercent = null; }
  private resetSamples() { this.fuelSamples = []; this.wearSamples = []; this.lapStartFuelKg = this.fuelKg; this.lapStartWearPercent = this.wearPercent; }
  private addSample(target: number[], value: number, minimum: number, maximum: number) { if (value < minimum || value > maximum) return;target.push(value);if(target.length>5)target.shift(); }
  private average(values: number[]) { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null; }
}
