export const PACKET_FORMAT = 2026;
export const HEADER_SIZE = 29;
export const MAX_CARS = 24;

export enum PacketId {
  Motion = 0,
  Session = 1,
  LapData = 2,
  Event = 3,
  Participants = 4,
  CarSetups = 5,
  CarTelemetry = 6,
  CarStatus = 7,
  FinalClassification = 8,
  LobbyInfo = 9,
  CarDamage = 10,
  SessionHistory = 11,
  TyreSets = 12,
  MotionEx = 13,
  TimeTrial = 14,
  LapPositions = 15,
  CarTelemetry2 = 16
}

export interface PacketHeader {
  packetFormat: number;
  gameYear: number;
  gameMajorVersion: number;
  gameMinorVersion: number;
  packetVersion: number;
  packetId: PacketId;
  sessionUid: bigint;
  sessionTime: number;
  frameIdentifier: number;
  overallFrameIdentifier: number;
  playerCarIndex: number;
  secondaryPlayerCarIndex: number;
}

export interface PlayerCarTelemetry {
  speed: number;
  throttle: number;
  steer: number;
  brake: number;
  clutch: number;
  gear: number;
  engineRpm: number;
  drs: boolean;
  revLightsPercent: number;
  brakeTemperatures: [number, number, number, number];
  tyreSurfaceTemperatures: [number, number, number, number];
  tyreInnerTemperatures: [number, number, number, number];
  tyrePressures: [number, number, number, number];
}
export type CarTelemetry = PlayerCarTelemetry & { carIndex: number };

export interface PlayerLapData {
  lastLapTimeMs: number;
  currentLapTimeMs: number;
  position: number;
  currentLap: number;
  sector1TimeMs: number;
  sector2TimeMs: number;
  sector: number;
  currentLapInvalid: boolean;
  lapDistanceM: number;
  totalDistanceM: number;
  safetyCarDeltaMs: number;
}
export interface CarLapSummary { carIndex: number; position: number; currentLap: number; lastLapTimeMs: number; currentLapTimeMs: number; sector1TimeMs: number; sector2TimeMs: number; sector: number; currentLapInvalid: boolean; gapToFrontMs: number; gapToLeaderMs: number; pitStatus: number; resultStatus: number; lapDistanceM: number; safetyCarDeltaMs: number; }
export interface LiveryColour { red: number; green: number; blue: number }
export interface Participant { carIndex: number; name: string; aiControlled: boolean; driverId: number; teamId: number; raceNumber: number; telemetryPublic: boolean; liveryColours: LiveryColour[]; }

export interface PlayerCarStatus {
  pitLimiter: boolean; fuelInTankKg: number; fuelCapacityKg: number; fuelRemainingLaps: number;
  maxRpm: number; drsAllowed: boolean; drsActivationDistanceM: number;
  actualTyreCompound: number; visualTyreCompound: number; tyreAgeLaps: number; fiaFlag: number;
  ersStoreEnergyJ: number; ersDeployMode: number;
}
export type CarStatus = PlayerCarStatus & { carIndex: number };

export interface PlayerCarDamage {
  tyreWear: [number, number, number, number]; tyreDamage: [number, number, number, number];
  frontLeftWingDamage: number; frontRightWingDamage: number; rearWingDamage: number;
  floorDamage: number; diffuserDamage: number; sidepodDamage: number;
  drsFault: boolean; ersFault: boolean; gearboxDamage: number; engineDamage: number;
}
export type CarDamage = PlayerCarDamage & { carIndex: number };

export interface PlayerCarTelemetry2 {
  activeAeroMode: number; activeAeroAvailable: boolean; activeAeroActivationDistanceM: number;
  overtakeAvailable: boolean; overtakeActive: boolean; overtakeActivationDistanceM: number;
  uses2026Regulations: boolean; drivingWrongWay: boolean;
}
export type CarTelemetry2 = PlayerCarTelemetry2 & { carIndex: number };
export interface LapHistoryEntry { lapNumber: number; lapTimeMs: number; sector1TimeMs: number; sector2TimeMs: number; sector3TimeMs: number; valid: boolean }
export interface SessionHistoryData { carIndex: number; bestLapTimeMs: number | null; bestSectorsMs: [number | null, number | null, number | null]; laps: LapHistoryEntry[] }
export interface TyreSet { index:number; actualCompound:number; visualCompound:number; wearPercent:number; available:boolean; recommendedSession:number; lifeSpanLaps:number; usableLifeLaps:number; lapDeltaMs:number; fitted:boolean }
export interface TyreSetsData { carIndex:number; fittedIndex:number; sets:TyreSet[] }
export interface LapPositionEntry { lapNumber: number; positions: number[] }
export interface LapPositionsData { numLaps: number; lapStart: number; laps: LapPositionEntry[] }
export interface CarSetup {
  carIndex: number; frontWing: number; rearWing: number; onThrottleDifferentialPercent: number; offThrottleDifferentialPercent: number;
  frontCamber: number; rearCamber: number; frontToe: number; rearToe: number; frontSuspension: number; rearSuspension: number;
  frontAntiRollBar: number; rearAntiRollBar: number; frontRideHeight: number; rearRideHeight: number; brakePressurePercent: number;
  brakeBiasPercent: number; engineBrakingPercent: number; tyrePressuresPsi: [number, number, number, number]; ballast: number; fuelLoadKg: number;
}
export interface MotionExData {
  suspensionPosition: [number, number, number, number]; suspensionVelocity: [number, number, number, number]; suspensionAcceleration: [number, number, number, number];
  wheelSpeed: [number, number, number, number]; wheelSlipRatio: [number, number, number, number]; wheelSlipAngle: [number, number, number, number];
  wheelLateralForce: [number, number, number, number]; wheelLongitudinalForce: [number, number, number, number]; centreOfGravityHeightM: number;
  localVelocity: [number, number, number]; angularVelocity: [number, number, number]; angularAcceleration: [number, number, number]; frontWheelsAngleRad: number;
  wheelVerticalForce: [number, number, number, number]; frontAeroHeightM: number; rearAeroHeightM: number; frontRollAngleRad: number; rearRollAngleRad: number;
  chassisYawRad: number; chassisPitchRad: number; wheelCamberRad: [number, number, number, number]; wheelCamberGainRad: [number, number, number, number];
}

export interface SessionData {
  weather: number; trackTemperatureC: number; airTemperatureC: number; totalLaps: number;
  trackLengthM: number; sessionType: number; trackId: number; sessionTimeLeftS: number;
  pitSpeedLimitKph: number; safetyCarStatus: number;
  forecast: Array<{ timeOffsetMinutes: number; weather: number; rainPercentage: number }>;
}
export interface CarMotionPosition { carIndex: number; x: number; z: number; velocityX: number; velocityZ: number; }

export type ParsedPacket =
  | { kind: "motion"; header: PacketHeader; cars: CarMotionPosition[] }
  | { kind: "carTelemetry"; header: PacketHeader; player: PlayerCarTelemetry; cars?: CarTelemetry[] }
  | { kind: "lapData"; header: PacketHeader; player: PlayerLapData; cars: CarLapSummary[] }
  | ({ kind: "sessionHistory"; header: PacketHeader } & SessionHistoryData)
  | ({ kind: "tyreSets"; header: PacketHeader } & TyreSetsData)
  | ({ kind: "lapPositions"; header: PacketHeader } & LapPositionsData)
  | { kind: "carSetups"; header: PacketHeader; player: CarSetup; cars: CarSetup[]; nextFrontWingValue: number }
  | { kind: "motionEx"; header: PacketHeader; motionEx: MotionExData }
  | { kind: "carStatus"; header: PacketHeader; player: PlayerCarStatus; cars?: CarStatus[] }
  | { kind: "carDamage"; header: PacketHeader; player: PlayerCarDamage; cars?: CarDamage[] }
  | { kind: "carTelemetry2"; header: PacketHeader; player: PlayerCarTelemetry2; cars?: CarTelemetry2[] }
  | { kind: "session"; header: PacketHeader; session: SessionData }
  | { kind: "participants"; header: PacketHeader; participants: Participant[] }
  | { kind: "event"; header: PacketHeader; code: string; safetyCarStatus?: number; eventType?: number; vehicleIndex?: number; otherVehicleIndex?: number; severity?: number; penaltyType?: number; infringementType?: number; timeSeconds?: number; lapNumber?: number; placesGained?: number; stopTimeSeconds?: number };
