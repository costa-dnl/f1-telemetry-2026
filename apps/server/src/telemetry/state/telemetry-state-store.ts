import { PacketId, type ParsedPacket, type PlayerCarTelemetry, type PlayerLapData, type PlayerCarStatus, type PlayerCarDamage, type PlayerCarTelemetry2, type SessionData, type CarMotionPosition, type CarLapSummary, type Participant, type CarTelemetry, type CarStatus, type CarDamage, type CarTelemetry2, type SessionHistoryData, type TyreSetsData, type CarSetup, type MotionExData } from "@f1/protocol-2026";
import type { ConnectionMonitor } from "./connection-monitor.js";
import type { TelemetryDiagnostics } from "../diagnostics/telemetry-diagnostics.js";
import { DeltaCalculator } from "./delta-calculator.js";
import { ProximityDetector, type ProximitySnapshot } from "./proximity-detector.js";
import { RaceStrategyCalculator, type RaceStrategySnapshot } from "./race-strategy-calculator.js";

interface TimedValue<T> { value: T; updatedAt: number }
export interface DriverSnapshot {
  carIndex: number; name: string; position: number; player: boolean; telemetryPublic: boolean; dataSource: "direct" | "estimated" | "unavailable"; confidence: "high" | "medium" | "low";
  currentLap: number; lastLapTimeMs: number | null; bestLapTimeMs: number | null; currentLapTimeMs: number | null; sector: number | null;
  deltaMs: number | null;
  sectorsMs: [number | null, number | null, number | null]; bestSectorsMs: [number | null, number | null, number | null]; laps: SessionHistoryData["laps"];
  positionHistory: Array<{ lapNumber: number; position: number }>;
  gapToLeaderMs: number; gapToFrontMs: number; pitStatus: number; lapDistanceM: number;
  speed: number | null; gear: number | null; rpm: number | null; revLightsPercent: number | null; drs: boolean | null;
  fuelKg: number | null; fuelRemainingLaps: number | null; ersPercent: number | null; tyreCompound: number | null; tyreAgeLaps: number | null; tyreLifeRemainingLaps: number | null;
  tyres: { surfaceTemperaturesC: number[] | null; innerTemperaturesC: number[] | null; pressuresPsi: number[] | null; wearPercent: number[] | null; damagePercent: number[] | null };
  damage: { frontWingPercent: number | null; rearWingPercent: number | null; floorPercent: number | null; enginePercent: number | null; gearboxPercent: number | null; drsFault: boolean | null; ersFault: boolean | null };
  strategy: RaceStrategySnapshot | null;
}

export interface TelemetrySnapshot {
  type: "telemetrySnapshot";
  schemaVersion: 1;
  sequence: number;
  generatedAt: number;
  session: { uid: string | null; timeSeconds: number | null };
  connection: { status: "waiting" | "connected" | "interrupted"; lastSeenAt: number | null; packetsPerSecond: number };
  car: {
    speed: number | null;
    gear: number | null;
    rpm: number | null;
    position: number | null;
    currentLap: number | null;
    lastLapTimeMs: number | null;
    bestLapTimeMs: number | null;
    throttle: number | null; brake: number | null; maxRpm: number | null; revLightsPercent: number | null; drs: boolean | null;
    drsAllowed: boolean | null; drsActivationDistanceM: number | null;
    pitLimiter: boolean | null; fuelKg: number | null; fuelRemainingLaps: number | null;
    ersEnergyMj: number | null; ersDeployMode: number | null; overtakeActive: boolean | null;
    activeAeroMode: number | null; activeAeroAvailable: boolean | null; activeAeroActivationDistanceM: number | null; tyreCompound: number | null; tyreAgeLaps: number | null;
  };
  tyres: { surfaceTemperaturesC: number[] | null; innerTemperaturesC: number[] | null; pressuresPsi: number[] | null; wearPercent: number[] | null };
  damage: { frontWingPercent: number | null; rearWingPercent: number | null; floorPercent: number | null; enginePercent: number | null; gearboxPercent: number | null; drsFault: boolean | null; ersFault: boolean | null };
  setup: CarSetup | null;
  dynamics: MotionExData | null;
  race: { totalLaps: number | null; sessionType: number | null; trackId: number | null; trackLengthM: number | null; timeLeftS: number | null; pitSpeedLimitKph: number | null; flag: number | null; safetyCarStatus: number | null; weather: number | null; airTemperatureC: number | null; trackTemperatureC: number | null; rainForecast: { minutes: number; percentage: number } | null; lastEvent: string | null };
  map: { cars: Array<{ index: number; x: number; z: number; player: boolean }> };
  classification: Array<{ carIndex: number; position: number; name: string; teamId: number | null; colour: string | null; currentLap: number; gapToLeaderMs: number; gapToFrontMs: number; pitStatus: number; lapDistanceM: number; player: boolean }>;
  drivers: DriverSnapshot[];
  nearby: { ahead: { name: string; gapMs: number } | null; behind: { name: string; gapMs: number } | null };
  proximity: ProximitySnapshot;
  timing: { currentLapTimeMs: number | null; sector: number | null; sector1TimeMs: number | null; sector2TimeMs: number | null; sector3TimeMs: number | null; bestSectorsMs: [number | null, number | null, number | null]; deltaMs: number | null; safetyCarDeltaMs: number | null; referenceLapTimeMs: number | null; lapValid: boolean | null };
  report: Array<{ id: number; sessionTime: number; lap: number | null; category: "flag" | "safetyCar" | "collision" | "warning" | "penalty" | "driveThrough" | "weather" | "drs" | "disqualification"; severity: "info" | "warning" | "critical"; title: string; detail: string; involvedCars?: number[] }>;
  updatedAt: { telemetry: number | null; lap: number | null; history: number | null; status: number | null; damage: number | null; session: number | null };
}

export class TelemetryStateStore {
  private sessionUid: bigint | null = null;
  private sessionTime: number | null = null;
  private frames = new Map<number, number>();
  private telemetry: TimedValue<PlayerCarTelemetry> | null = null;
  private lap: TimedValue<PlayerLapData> | null = null;
  private bestLap: TimedValue<number> | null = null;
  private carStatus: TimedValue<PlayerCarStatus> | null = null;
  private carDamage: TimedValue<PlayerCarDamage> | null = null;
  private telemetry2: TimedValue<PlayerCarTelemetry2> | null = null;
  private session: TimedValue<SessionData> | null = null;
  private lastEvent: TimedValue<string> | null = null;
  private motion: TimedValue<CarMotionPosition[]> | null = null;
  private lapCars: TimedValue<CarLapSummary[]> | null = null;
  private participants: TimedValue<Participant[]> | null = null;
  private telemetryCars: TimedValue<CarTelemetry[]> | null = null;
  private statusCars: TimedValue<CarStatus[]> | null = null;
  private damageCars: TimedValue<CarDamage[]> | null = null;
  private telemetry2Cars: TimedValue<CarTelemetry2[]> | null = null;
  private histories = new Map<number, SessionHistoryData>();
  private tyreSets = new Map<number, TyreSetsData>();
  private lapPositions = new Map<number, number[]>();
  private setup: TimedValue<CarSetup> | null = null;
  private motionEx: TimedValue<MotionExData> | null = null;
  private readonly delta = new DeltaCalculator();
  private readonly driverDeltas = new Map<number, DeltaCalculator>();
  private readonly driverDeltaValues = new Map<number, number | null>();
  private readonly proximity = new ProximityDetector();
  private readonly strategies = new Map<number, RaceStrategyCalculator>();
  private currentDeltaMs: number | null = null;
  private bestSectorsMs: [number | null, number | null, number | null] = [null, null, null];
  private report: TelemetrySnapshot["report"] = [];
  private reportSequence = 0;
  private lastFiaFlag: number | null = null;
  private lastSafetyCarStatus: number | null = null;
  private lastWeather: number | null = null;
  private disqualifiedCars = new Set<number>();
  private sequence = 0;
  private playerCarIndex = 0;

  constructor(
    private readonly connection: ConnectionMonitor,
    private readonly diagnostics: TelemetryDiagnostics,
    private readonly now: () => number = Date.now
  ) {}

  apply(packet: ParsedPacket, receivedAt = this.now()): boolean {
    if (this.sessionUid !== packet.header.sessionUid) this.resetForSession(packet.header.sessionUid);
    const previousFrame = this.frames.get(packet.header.packetId);
    const acceptsSameFrame = packet.header.packetId === PacketId.Event || packet.header.packetId === PacketId.LapPositions;
    const isLate = previousFrame !== undefined && (acceptsSameFrame
      ? packet.header.overallFrameIdentifier < previousFrame
      : packet.header.overallFrameIdentifier <= previousFrame);
    if (isLate) {
      this.diagnostics.metrics.outOfOrder++;
      return false;
    }
    this.frames.set(packet.header.packetId, packet.header.overallFrameIdentifier);
    this.playerCarIndex = packet.header.playerCarIndex;
    this.sessionTime = packet.header.sessionTime;

    if (packet.kind === "carTelemetry") { this.telemetry = { value: packet.player, updatedAt: receivedAt }; if (packet.cars) this.telemetryCars = { value: packet.cars, updatedAt: receivedAt }; }
    if (packet.kind === "lapData") {
      const previousLap = this.lap?.value;
      if (previousLap && packet.player.currentLap > previousLap.currentLap && !previousLap.currentLapInvalid && packet.player.lastLapTimeMs > 0) {
        const sector3 = packet.player.lastLapTimeMs - previousLap.sector1TimeMs - previousLap.sector2TimeMs;
        this.updateBestSector(0, previousLap.sector1TimeMs); this.updateBestSector(1, previousLap.sector2TimeMs);
        if (previousLap.sector1TimeMs > 0 && previousLap.sector2TimeMs > 0) this.updateBestSector(2, sector3);
      }
      this.currentDeltaMs = this.delta.update(packet.player);
      for (const car of packet.cars) {
        let calculator = this.driverDeltas.get(car.carIndex);
        if (!calculator) { calculator = new DeltaCalculator(); this.driverDeltas.set(car.carIndex, calculator); }
        this.driverDeltaValues.set(car.carIndex, calculator.update(car));
        this.strategyFor(car.carIndex).updateLap(car);
      }
      if (!packet.cars.some((car) => car.carIndex === packet.header.playerCarIndex)) this.strategyFor(packet.header.playerCarIndex).updateLap(packet.player);
      this.lap = { value: packet.player, updatedAt: receivedAt }; this.lapCars = { value: packet.cars, updatedAt: receivedAt };
      for (const car of packet.cars) if (car.resultStatus === 5 && !this.disqualifiedCars.has(car.carIndex)) {
        this.disqualifiedCars.add(car.carIndex);
        this.addReport({ category: "disqualification", severity: "critical", title: "Bandeira preta / desclassificação", detail: this.driverName(car.carIndex), involvedCars: [car.carIndex], sessionTime: packet.header.sessionTime });
      }
    }
    if (packet.kind === "participants") this.participants = { value: packet.participants, updatedAt: receivedAt };
    if (packet.kind === "carStatus") {
      if (this.lastFiaFlag !== null && packet.player.fiaFlag !== this.lastFiaFlag) this.recordFlag(packet.player.fiaFlag, packet.header.sessionTime);
      else if (this.lastFiaFlag === null && packet.player.fiaFlag > 0) this.recordFlag(packet.player.fiaFlag, packet.header.sessionTime);
      this.lastFiaFlag = packet.player.fiaFlag; this.carStatus = { value: packet.player, updatedAt: receivedAt }; if (packet.cars) this.statusCars = { value: packet.cars, updatedAt: receivedAt };
      for (const car of packet.cars ?? []) this.strategyFor(car.carIndex).updateStatus(car.fuelInTankKg, car.tyreAgeLaps);
      this.strategyFor(packet.header.playerCarIndex).updateStatus(packet.player.fuelInTankKg, packet.player.tyreAgeLaps);
    }
    if (packet.kind === "carDamage") { this.carDamage = { value: packet.player, updatedAt: receivedAt }; if (packet.cars) this.damageCars = { value: packet.cars, updatedAt: receivedAt };
      for (const car of packet.cars ?? []) this.strategyFor(car.carIndex).updateWear(car.tyreWear);
      this.strategyFor(packet.header.playerCarIndex).updateWear(packet.player.tyreWear);
    }
    if (packet.kind === "carTelemetry2") { this.telemetry2 = { value: packet.player, updatedAt: receivedAt }; if (packet.cars) this.telemetry2Cars = { value: packet.cars, updatedAt: receivedAt }; }
    if (packet.kind === "session") {
      if (this.lastSafetyCarStatus !== null && packet.session.safetyCarStatus !== this.lastSafetyCarStatus) this.recordSafetyCar(packet.session.safetyCarStatus, packet.header.sessionTime);
      else if (this.lastSafetyCarStatus === null && packet.session.safetyCarStatus > 0) this.recordSafetyCar(packet.session.safetyCarStatus, packet.header.sessionTime);
      if (this.lastWeather !== null && packet.session.weather !== this.lastWeather) {
        const raining = packet.session.weather >= 3;
        this.addReport({ category: "weather", severity: raining ? "warning" : "info", title: raining ? "Chuva na pista" : "Condição climática alterada", detail: raining ? "A aderência está diminuindo." : "A pista deixou a condição de chuva.", sessionTime: packet.header.sessionTime });
      }
      this.lastWeather = packet.session.weather;
      this.lastSafetyCarStatus = packet.session.safetyCarStatus; this.session = { value: packet.session, updatedAt: receivedAt };
    }
    if (packet.kind === "event") {
      this.lastEvent = { value: packet.code, updatedAt: receivedAt };
      if (packet.safetyCarStatus !== undefined && this.session) this.session.value.safetyCarStatus = packet.safetyCarStatus;
      this.recordEvent(packet);
    }
    if (packet.kind === "motion") { this.motion = { value: packet.cars, updatedAt: receivedAt }; this.proximity.update(packet.cars, this.playerCarIndex, receivedAt); }
    if (packet.kind === "sessionHistory" && packet.carIndex === packet.header.playerCarIndex && packet.bestLapTimeMs) {
      this.bestLap = { value: packet.bestLapTimeMs, updatedAt: receivedAt };
    }
    if (packet.kind === "sessionHistory") this.histories.set(packet.carIndex, { carIndex: packet.carIndex, bestLapTimeMs: packet.bestLapTimeMs, bestSectorsMs: packet.bestSectorsMs, laps: packet.laps });
    if (packet.kind === "tyreSets") this.tyreSets.set(packet.carIndex, { carIndex: packet.carIndex, fittedIndex: packet.fittedIndex, sets: packet.sets });
    if (packet.kind === "lapPositions") for (const lapPosition of packet.laps) this.lapPositions.set(lapPosition.lapNumber, lapPosition.positions);
    if (packet.kind === "carSetups") this.setup = { value: packet.player, updatedAt: receivedAt };
    if (packet.kind === "motionEx") this.motionEx = { value: packet.motionEx, updatedAt: receivedAt };
    this.connection.markValidPacket(receivedAt);
    this.diagnostics.metrics.accepted++;
    return true;
  }

  snapshot(at = this.now()): TelemetrySnapshot {
    const connected = this.connection.status(at) === "connected";
    const telemetry = connected ? this.telemetry?.value : undefined;
    const status = connected ? this.carStatus?.value : undefined;
    const damage = connected ? this.carDamage?.value : undefined;
    const telemetry2 = connected ? this.telemetry2?.value : undefined;
    const session = connected ? this.session?.value : undefined;
    const rain = session?.forecast.find((sample) => sample.weather >= 3 || sample.rainPercentage > 0);
    const participantsByCar = new Map((this.participants?.value ?? []).map((participant) => [participant.carIndex, participant]));
    const classification = connected ? (this.lapCars?.value ?? []).filter((entry) => entry.position > 0).sort((a, b) => a.position - b.position).map((entry) => ({
      carIndex: entry.carIndex, position: entry.position, name: participantsByCar.get(entry.carIndex)?.name ?? `Carro ${entry.carIndex + 1}`,
      teamId: participantsByCar.get(entry.carIndex)?.teamId ?? null, colour: this.participantColour(participantsByCar.get(entry.carIndex)),
      currentLap: entry.currentLap, gapToLeaderMs: entry.gapToLeaderMs, gapToFrontMs: entry.gapToFrontMs, pitStatus: entry.pitStatus, lapDistanceM: entry.lapDistanceM, player: entry.carIndex === this.playerCarIndex
    })) : [];
    const playerEntry = classification.find((entry) => entry.player);
    const ahead = playerEntry ? classification.find((entry) => entry.position === playerEntry.position - 1) : undefined;
    const behind = playerEntry ? classification.find((entry) => entry.position === playerEntry.position + 1) : undefined;
    const drivers: DriverSnapshot[] = classification.map((entry) => {
      const participant = this.participants?.value.find((item) => item.carIndex === entry.carIndex), direct = entry.player || participant?.telemetryPublic === true;
      const lap = this.lapCars?.value.find((item) => item.carIndex === entry.carIndex), telemetryCar = this.telemetryCars?.value.find((item) => item.carIndex === entry.carIndex);
      const statusCar = this.statusCars?.value.find((item) => item.carIndex === entry.carIndex), damageCar = this.damageCars?.value.find((item) => item.carIndex === entry.carIndex);
      const history = this.histories.get(entry.carIndex), fittedTyre = this.tyreSets.get(entry.carIndex)?.sets.find((set) => set.fitted);
      const sector1 = !lap ? null : lap.sector === 0 ? lap.currentLapTimeMs || null : lap.sector1TimeMs || null;
      const sector2 = !lap || lap.sector === 0 ? null : lap.sector === 1
        ? Math.max(0, lap.currentLapTimeMs - lap.sector1TimeMs) || null
        : lap.sector2TimeMs || null;
      const sector3 = lap?.sector === 2 ? Math.max(0, lap.currentLapTimeMs - lap.sector1TimeMs - lap.sector2TimeMs) || null : null;
      return { carIndex: entry.carIndex, name: entry.name, position: entry.position, player: entry.player, telemetryPublic: direct,
        dataSource: direct ? "direct" : statusCar ? "estimated" : "unavailable", confidence: direct ? "high" : statusCar ? "medium" : "low",
        currentLap: entry.currentLap, lastLapTimeMs: lap?.lastLapTimeMs || null, bestLapTimeMs: history?.bestLapTimeMs ?? null,
        currentLapTimeMs: lap?.currentLapTimeMs ?? null, sector: lap?.sector ?? null, deltaMs: this.driverDeltaValues.get(entry.carIndex) ?? null, sectorsMs: [sector1, sector2, sector3],
        bestSectorsMs: history?.bestSectorsMs ?? [null, null, null], laps: history?.laps ?? [],
        positionHistory: [...this.lapPositions.entries()].sort(([a], [b]) => a - b).flatMap(([lapNumber, positions]) => positions[entry.carIndex] > 0 ? [{ lapNumber, position: positions[entry.carIndex] }] : []),
        gapToLeaderMs: entry.gapToLeaderMs, gapToFrontMs: entry.gapToFrontMs,
        pitStatus: entry.pitStatus, lapDistanceM: entry.lapDistanceM, speed: direct ? telemetryCar?.speed ?? null : null, gear: direct ? telemetryCar?.gear ?? null : null,
        rpm: direct ? telemetryCar?.engineRpm ?? null : null, revLightsPercent: direct ? telemetryCar?.revLightsPercent ?? null : null, drs: direct ? telemetryCar?.drs ?? null : null,
        fuelKg: direct ? statusCar?.fuelInTankKg ?? null : null, fuelRemainingLaps: direct ? statusCar?.fuelRemainingLaps ?? null : null,
        ersPercent: direct && statusCar ? Math.max(0, Math.min(100, statusCar.ersStoreEnergyJ / 4_000_000 * 100)) : null,
        tyreCompound: statusCar?.visualTyreCompound ?? fittedTyre?.visualCompound ?? null, tyreAgeLaps: statusCar?.tyreAgeLaps ?? null,
        tyreLifeRemainingLaps: fittedTyre ? Math.max(0, fittedTyre.usableLifeLaps - (statusCar?.tyreAgeLaps ?? 0)) : null,
        tyres: { surfaceTemperaturesC: direct ? telemetryCar?.tyreSurfaceTemperatures ?? null : null, innerTemperaturesC: direct ? telemetryCar?.tyreInnerTemperatures ?? null : null,
          pressuresPsi: direct ? telemetryCar?.tyrePressures ?? null : null, wearPercent: direct ? damageCar?.tyreWear ?? null : null, damagePercent: direct ? damageCar?.tyreDamage ?? null : null },
        damage: { frontWingPercent: direct && damageCar ? Math.max(damageCar.frontLeftWingDamage, damageCar.frontRightWingDamage) : null,
          rearWingPercent: direct ? damageCar?.rearWingDamage ?? null : null, floorPercent: direct ? damageCar?.floorDamage ?? null : null,
          enginePercent: direct ? damageCar?.engineDamage ?? null : null, gearboxPercent: direct ? damageCar?.gearboxDamage ?? null : null,
          drsFault: direct ? damageCar?.drsFault ?? null : null, ersFault: direct ? damageCar?.ersFault ?? null : null },
        strategy: direct ? this.strategies.get(entry.carIndex)?.snapshot(session?.totalLaps ?? null, entry.currentLap, rain?.rainPercentage ?? null) ?? null : null };
    });
    return {
      type: "telemetrySnapshot",
      schemaVersion: 1,
      sequence: ++this.sequence,
      generatedAt: at,
      session: { uid: this.sessionUid?.toString() ?? null, timeSeconds: connected ? this.sessionTime : null },
      connection: { status: this.connection.status(at), lastSeenAt: this.connection.lastSeenAt(), packetsPerSecond: this.diagnostics.packetsPerSecond(at) },
      car: {
        speed: connected ? this.telemetry?.value.speed ?? null : null,
        gear: connected ? this.telemetry?.value.gear ?? null : null,
        rpm: connected ? this.telemetry?.value.engineRpm ?? null : null,
        position: connected ? this.lap?.value.position ?? null : null,
        currentLap: connected ? this.lap?.value.currentLap ?? null : null,
        lastLapTimeMs: connected ? this.lap?.value.lastLapTimeMs || null : null,
        bestLapTimeMs: connected ? this.bestLap?.value ?? null : null,
        throttle: telemetry?.throttle ?? null, brake: telemetry?.brake ?? null, maxRpm: status?.maxRpm ?? null, revLightsPercent: telemetry?.revLightsPercent ?? null,
        drs: telemetry?.drs ?? null, drsAllowed: status?.drsAllowed ?? null, drsActivationDistanceM: status?.drsActivationDistanceM ?? null, pitLimiter: status?.pitLimiter ?? null, fuelKg: status?.fuelInTankKg ?? null,
        fuelRemainingLaps: status?.fuelRemainingLaps ?? null, ersEnergyMj: status ? status.ersStoreEnergyJ / 1_000_000 : null,
        ersDeployMode: status?.ersDeployMode ?? null, overtakeActive: telemetry2?.overtakeActive ?? null,
        activeAeroMode: telemetry2?.activeAeroMode ?? null, activeAeroAvailable: telemetry2?.activeAeroAvailable ?? null,
        activeAeroActivationDistanceM: telemetry2?.activeAeroActivationDistanceM ?? null, tyreCompound: status?.visualTyreCompound ?? null, tyreAgeLaps: status?.tyreAgeLaps ?? null
      },
      tyres: { surfaceTemperaturesC: telemetry?.tyreSurfaceTemperatures ?? null, innerTemperaturesC: telemetry?.tyreInnerTemperatures ?? null,
        pressuresPsi: telemetry?.tyrePressures ?? null, wearPercent: damage?.tyreWear ?? null },
      damage: { frontWingPercent: damage ? Math.max(damage.frontLeftWingDamage, damage.frontRightWingDamage) : null,
        rearWingPercent: damage?.rearWingDamage ?? null, floorPercent: damage?.floorDamage ?? null, enginePercent: damage?.engineDamage ?? null,
        gearboxPercent: damage?.gearboxDamage ?? null, drsFault: damage?.drsFault ?? null, ersFault: damage?.ersFault ?? null },
      setup: connected ? this.setup?.value ?? null : null,
      dynamics: connected ? this.motionEx?.value ?? null : null,
      race: { totalLaps: session?.totalLaps ?? null, sessionType: session?.sessionType ?? null, trackId: session?.trackId ?? null, trackLengthM: session?.trackLengthM ?? null,
        timeLeftS: session?.sessionTimeLeftS ?? null, pitSpeedLimitKph: session?.pitSpeedLimitKph ?? null, flag: status?.fiaFlag ?? null,
        safetyCarStatus: session?.safetyCarStatus ?? null, weather: session?.weather ?? null, airTemperatureC: session?.airTemperatureC ?? null,
        trackTemperatureC: session?.trackTemperatureC ?? null, rainForecast: rain ? { minutes: rain.timeOffsetMinutes, percentage: rain.rainPercentage } : null,
        lastEvent: connected ? this.lastEvent?.value ?? null : null },
      map: { cars: connected ? (this.motion?.value ?? []).filter((car) => car.carIndex === this.playerCarIndex || car.x !== 0 || car.z !== 0 || car.velocityX !== 0 || car.velocityZ !== 0)
        .map((car) => ({ index: car.carIndex, x: car.x, z: car.z, player: car.carIndex === this.playerCarIndex })) : [] },
      classification,
      drivers,
      nearby: { ahead: ahead ? { name: ahead.name, gapMs: playerEntry?.gapToFrontMs ?? 0 } : null,
        behind: behind ? { name: behind.name, gapMs: behind.gapToFrontMs } : null },
      proximity: connected ? this.proximity.snapshot(at) : { valid: false, left: "clear", right: "clear", rapidApproach: null, contacts: [], updatedAt: null },
      timing: { currentLapTimeMs: connected ? this.lap?.value.currentLapTimeMs ?? null : null, sector: connected ? this.lap?.value.sector ?? null : null,
        sector1TimeMs: connected && this.lap ? (this.lap.value.sector === 0 ? this.lap.value.currentLapTimeMs || null : this.lap.value.sector1TimeMs || null) : null,
        sector2TimeMs: connected && this.lap && this.lap.value.sector > 0 ? (this.lap.value.sector === 1
          ? Math.max(0, this.lap.value.currentLapTimeMs - this.lap.value.sector1TimeMs) || null
          : this.lap.value.sector2TimeMs || null) : null,
        sector3TimeMs: connected && this.lap?.value.sector === 2 ? Math.max(0, this.lap.value.currentLapTimeMs - this.lap.value.sector1TimeMs - this.lap.value.sector2TimeMs) : null,
        bestSectorsMs: connected ? this.bestSectorsMs : [null, null, null], deltaMs: connected ? this.currentDeltaMs : null,
        safetyCarDeltaMs: connected ? this.lap?.value.safetyCarDeltaMs ?? null : null,
        referenceLapTimeMs: connected ? this.delta.referenceLapTimeMs() : null, lapValid: connected ? !(this.lap?.value.currentLapInvalid ?? true) : null },
      report: [...this.report].reverse(),
      updatedAt: {
        telemetry: connected ? this.telemetry?.updatedAt ?? null : null,
        lap: connected ? this.lap?.updatedAt ?? null : null,
        history: connected ? this.bestLap?.updatedAt ?? null : null,
        status: connected ? this.carStatus?.updatedAt ?? null : null,
        damage: connected ? this.carDamage?.updatedAt ?? null : null,
        session: connected ? this.session?.updatedAt ?? null : null
      }
    };
  }

  private resetForSession(uid: bigint) {
    this.sessionUid = uid;
    this.sessionTime = null;
    this.frames.clear();
    this.telemetry = null;
    this.lap = null;
    this.bestLap = null;
    this.carStatus = null;
    this.carDamage = null;
    this.telemetry2 = null;
    this.session = null;
    this.lastEvent = null;
    this.motion = null;
    this.lapCars = null;
    this.participants = null;
    this.telemetryCars = null; this.statusCars = null; this.damageCars = null; this.telemetry2Cars = null; this.histories.clear(); this.tyreSets.clear(); this.lapPositions.clear(); this.setup = null; this.motionEx = null;
    this.currentDeltaMs = null;
    this.driverDeltas.clear();
    this.driverDeltaValues.clear();
    this.strategies.clear();
    this.bestSectorsMs = [null, null, null];
    this.delta.reset();
    this.proximity.reset();
    this.report = [];
    this.reportSequence = 0;
    this.lastFiaFlag = null;
    this.lastSafetyCarStatus = null;
    this.lastWeather = null;
    this.disqualifiedCars.clear();
  }

  private updateBestSector(index: 0 | 1 | 2, value: number) {
    if (value <= 0) return;
    const previous = this.bestSectorsMs[index];
    if (previous === null || value < previous) this.bestSectorsMs[index] = value;
  }

  private strategyFor(carIndex: number) {
    let strategy = this.strategies.get(carIndex);
    if (!strategy) { strategy = new RaceStrategyCalculator(); this.strategies.set(carIndex, strategy); }
    return strategy;
  }

  private addReport(entry: Omit<TelemetrySnapshot["report"][number], "id" | "lap">) {
    const previous = this.report.at(-1);
    if (previous && previous.title === entry.title && entry.sessionTime - previous.sessionTime < 2) return;
    this.report.push({ ...entry, id: ++this.reportSequence, lap: this.lap?.value.currentLap ?? null });
    if (this.report.length > 200) this.report.shift();
  }

  private recordFlag(flag: number, sessionTime: number) {
    const flags: Record<number, [string, "info" | "warning" | "critical"]> = { 0: ["Pista liberada", "info"], 1: ["Bandeira verde", "info"], 2: ["Bandeira azul", "warning"], 3: ["Bandeira amarela", "warning"], 4: ["Bandeira vermelha", "critical"] };
    const [title, severity] = flags[flag] ?? ["Estado de bandeira desconhecido", "warning"];
    this.addReport({ category: "flag", severity, title, detail: flag === 2 ? "Ceda passagem ao carro mais rápido." : flag === 3 ? "Reduza a velocidade e não ultrapasse." : "Estado da pista atualizado.", sessionTime });
  }

  private recordSafetyCar(status: number, sessionTime: number) {
    const titles = ["Safety Car encerrado", "Safety Car na pista", "Virtual Safety Car", "Volta de formação"];
    this.addReport({ category: "safetyCar", severity: status === 0 ? "info" : "critical", title: titles[status] ?? "Safety Car", detail: status === 2 ? "Mantenha o delta positivo." : status === 1 ? "Reduza a velocidade e alcance a fila." : "Estado do Safety Car atualizado.", sessionTime });
  }

  private recordEvent(packet: Extract<ParsedPacket, { kind: "event" }>) {
    const name = (index?: number) => index === undefined || index === 255 ? "Piloto desconhecido" : this.driverName(index);
    if (packet.code === "RDFL") this.addReport({ category: "flag", severity: "critical", title: "Bandeira vermelha", detail: "Sessão interrompida.", sessionTime: packet.header.sessionTime });
    if (packet.code === "DRSD") this.addReport({ category: "drs", severity: "warning", title: "DRS desativado", detail: "Direção de prova desativou o DRS.", sessionTime: packet.header.sessionTime });
    if (packet.code === "DRSE") this.addReport({ category: "drs", severity: "info", title: "DRS habilitado", detail: "Direção de prova liberou o DRS.", sessionTime: packet.header.sessionTime });
    if (packet.code === "COLL") this.addReport({ category: "collision", severity: packet.severity === 2 ? "critical" : "warning", title: "Acidente", detail: `${name(packet.vehicleIndex)} e ${name(packet.otherVehicleIndex)} · severidade ${["baixa", "média", "alta"][packet.severity ?? 0]}.`, involvedCars: [packet.vehicleIndex, packet.otherVehicleIndex].filter((value): value is number => value !== undefined && value !== 255), sessionTime: packet.header.sessionTime });
    if (packet.code === "SCAR" && packet.safetyCarStatus !== undefined) this.recordSafetyCar(packet.safetyCarStatus, packet.header.sessionTime);
    if (packet.code === "DTSV") this.addReport({ category: "driveThrough", severity: "info", title: "Drive-through cumprido", detail: name(packet.vehicleIndex), involvedCars: packet.vehicleIndex === undefined ? [] : [packet.vehicleIndex], sessionTime: packet.header.sessionTime });
    if (packet.code === "PENA") {
      const warning = packet.penaltyType === 5;
      const driveThrough = packet.penaltyType === 0;
      this.addReport({ category: warning ? "warning" : driveThrough ? "driveThrough" : "penalty", severity: warning ? "warning" : "critical",
        title: warning ? "Aviso" : driveThrough ? "Drive-through aplicado" : "Punição aplicada",
        detail: `${name(packet.vehicleIndex)}${packet.timeSeconds ? ` · ${packet.timeSeconds}s` : ""} · infração ${packet.infringementType ?? 0}`, involvedCars: [packet.vehicleIndex, packet.otherVehicleIndex].filter((value): value is number => value !== undefined && value !== 255), sessionTime: packet.header.sessionTime });
    }
  }

  private driverName(index: number) {
    return this.participants?.value.find((participant) => participant.carIndex === index)?.name ?? `Carro ${index + 1}`;
  }

  private participantColour(participant?: Participant) {
    const colour = participant?.liveryColours.find(({ red, green, blue }) => red + green + blue >= 45);
    return colour ? `#${[colour.red, colour.green, colour.blue].map((channel) => channel.toString(16).padStart(2, "0")).join("")}` : null;
  }
}
