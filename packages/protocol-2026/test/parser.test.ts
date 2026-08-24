import { describe, expect, it } from "vitest";
import {
  CAR_TELEMETRY_PACKET_SIZE, CAR_TELEMETRY_RECORD_SIZE, HEADER_SIZE,
  LAP_DATA_PACKET_SIZE, LAP_DATA_RECORD_SIZE, PacketId, PacketParseError,
  SESSION_HISTORY_PACKET_SIZE, parseHeader, parsePacket
} from "../src/index.js";
import { writeHeader } from "./builders.js";

describe("F1 2026 packet parser", () => {
  it("parses the 29-byte little-endian header", () => {
    const header = parseHeader(writeHeader(Buffer.alloc(HEADER_SIZE), PacketId.CarTelemetry));
    expect(header).toMatchObject({ packetFormat: 2026, gameYear: 26, packetId: 6, sessionUid: 42n, playerCarIndex: 2 });
  });

  it("parses the selected player's car telemetry record", () => {
    const buffer = writeHeader(Buffer.alloc(CAR_TELEMETRY_PACKET_SIZE), PacketId.CarTelemetry);
    const offset = HEADER_SIZE + 2 * CAR_TELEMETRY_RECORD_SIZE;
    buffer.writeUInt16LE(312, offset);
    buffer.writeFloatLE(0.86, offset + 2);
    buffer.writeFloatLE(0.14, offset + 10);
    buffer.writeUInt8(23, offset + 14);
    buffer.writeInt8(8, offset + 15);
    buffer.writeUInt16LE(11450, offset + 16);
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("carTelemetry");
    if (packet.kind === "carTelemetry") { expect(packet.player).toMatchObject({ speed: 312, gear: 8, engineRpm: 11450, clutch: 23 }); expect(packet.cars).toHaveLength(24); expect(packet.cars?.[2]).toMatchObject({ carIndex: 2, speed: 312 }); }
  });

  it("parses world positions for the minimap from Motion", () => {
    const buffer = writeHeader(Buffer.alloc(1325), PacketId.Motion);
    const offset = HEADER_SIZE + 2 * 54;
    buffer.writeFloatLE(123.5, offset); buffer.writeFloatLE(-42.25, offset + 8);
    buffer.writeFloatLE(18, offset + 12); buffer.writeFloatLE(-7, offset + 20);
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("motion");
    if (packet.kind === "motion") expect(packet.cars[2]).toEqual({ carIndex: 2, x: 123.5, z: -42.25, velocityX: 18, velocityZ: -7 });
  });

  it("parses active participant names", () => {
    const buffer = writeHeader(Buffer.alloc(1470), PacketId.Participants);
    buffer.writeUInt8(2, HEADER_SIZE);
    const first = HEADER_SIZE + 1; buffer.writeUInt8(0, first); buffer.writeUInt16LE(44, first + 1); buffer.writeUInt16LE(7, first + 5); buffer.writeUInt8(81, first + 8); buffer.write("Piloto Teste", first + 10, "utf8"); buffer.writeUInt8(1, first + 42);
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("participants");
    if (packet.kind === "participants") expect(packet.participants[0]).toMatchObject({ name: "Piloto Teste", driverId: 44, teamId: 7, raceNumber: 81, telemetryPublic: true });
  });

  it("parses lap position, number and times at documented offsets", () => {
    const buffer = writeHeader(Buffer.alloc(LAP_DATA_PACKET_SIZE), PacketId.LapData);
    const offset = HEADER_SIZE + 2 * LAP_DATA_RECORD_SIZE;
    buffer.writeUInt32LE(81_234, offset);
    buffer.writeUInt32LE(34_500, offset + 4);
    // Adjacent, distinct sentinels ensure one field cannot accidentally read the other.
    buffer.writeUInt8(3, offset + 32);
    buffer.writeUInt8(18, offset + 33);
    buffer.writeUInt8(2, offset + 34); // pit status
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("lapData");
    if (packet.kind === "lapData") expect(packet.player).toMatchObject({ lastLapTimeMs: 81_234, currentLapTimeMs: 34_500, position: 3, currentLap: 18 });
  });

  it("finds the best lap from session history", () => {
    const buffer = writeHeader(Buffer.alloc(SESSION_HISTORY_PACKET_SIZE), PacketId.SessionHistory);
    buffer.writeUInt8(2, HEADER_SIZE);
    buffer.writeUInt8(4, HEADER_SIZE + 1);
    buffer.writeUInt8(3, HEADER_SIZE + 3);
    const lap = HEADER_SIZE + 7 + 2 * 14; buffer.writeUInt32LE(80_876, lap); buffer.writeUInt16LE(25_100, lap + 4); buffer.writeUInt16LE(27_200, lap + 7); buffer.writeUInt16LE(28_576, lap + 10); buffer.writeUInt8(1, lap + 13);
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("sessionHistory");
    if (packet.kind === "sessionHistory") { expect(packet.bestLapTimeMs).toBe(80_876); expect(packet.laps[2]).toMatchObject({ lapTimeMs: 80_876, sector1TimeMs: 25_100, valid: true }); }
  });

  it("parses the fitted tyre set and its usable life", () => {
    const buffer=writeHeader(Buffer.alloc(231),PacketId.TyreSets);buffer.writeUInt8(2,HEADER_SIZE);const set=HEADER_SIZE+1+3*10;buffer.writeUInt8(18,set);buffer.writeUInt8(17,set+1);buffer.writeUInt8(12,set+2);buffer.writeUInt8(1,set+3);buffer.writeUInt8(18,set+5);buffer.writeUInt8(15,set+6);buffer.writeUInt8(3,HEADER_SIZE+201);
    const packet=parsePacket(buffer);expect(packet.kind).toBe("tyreSets");if(packet.kind==="tyreSets")expect(packet.sets[3]).toMatchObject({fitted:true,visualCompound:17,wearPercent:12,usableLifeLaps:15});
  });

  it("parses car status fields from the player's 59-byte record", () => {
    const buffer = writeHeader(Buffer.alloc(1445), PacketId.CarStatus);
    const offset = HEADER_SIZE + 2 * 59;
    buffer.writeUInt8(1, offset + 4); buffer.writeFloatLE(41.5, offset + 5); buffer.writeFloatLE(18.4, offset + 13);
    buffer.writeUInt16LE(12000, offset + 17); buffer.writeUInt8(16, offset + 26); buffer.writeUInt8(7, offset + 27);
    buffer.writeInt8(3, offset + 28); buffer.writeFloatLE(3_250_000, offset + 37); buffer.writeUInt8(3, offset + 41);
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("carStatus");
    if (packet.kind === "carStatus") {
      expect(packet.player).toMatchObject({ pitLimiter: true, fuelInTankKg: 41.5, maxRpm: 12000, visualTyreCompound: 16, tyreAgeLaps: 7, fiaFlag: 3, ersDeployMode: 3 });
      expect(packet.player.fuelRemainingLaps).toBeCloseTo(18.4);
    }
  });

  it("parses damage and 2026 active systems", () => {
    const damage = writeHeader(Buffer.alloc(1133), PacketId.CarDamage); const d = HEADER_SIZE + 2 * 46;
    damage.writeFloatLE(22.5, d); damage.writeUInt8(14, d + 28); damage.writeUInt8(9, d + 37);
    const damagePacket = parsePacket(damage);
    expect(damagePacket.kind).toBe("carDamage");
    if (damagePacket.kind === "carDamage") expect(damagePacket.player).toMatchObject({ frontLeftWingDamage: 14, engineDamage: 9 });
    const aero = writeHeader(Buffer.alloc(269), PacketId.CarTelemetry2); const a = HEADER_SIZE + 2 * 10;
    aero.writeUInt8(1, a); aero.writeUInt8(1, a + 5); aero.writeUInt8(1, a + 8);
    const aeroPacket = parsePacket(aero);
    expect(aeroPacket.kind).toBe("carTelemetry2");
    if (aeroPacket.kind === "carTelemetry2") expect(aeroPacket.player).toMatchObject({ activeAeroMode: 1, overtakeActive: true, uses2026Regulations: true });
  });

  it("parses session weather, safety car and forecast", () => {
    const buffer = writeHeader(Buffer.alloc(926), PacketId.Session); const o = HEADER_SIZE;
    buffer.writeUInt8(2, o); buffer.writeInt8(34, o + 1); buffer.writeInt8(25, o + 2); buffer.writeUInt8(57, o + 3);
    buffer.writeUInt16LE(5412, o + 4); buffer.writeUInt8(10, o + 6); buffer.writeInt8(7, o + 7); buffer.writeUInt8(2, o + 124);
    buffer.writeUInt8(1, o + 126); buffer.writeUInt8(5, o + 128); buffer.writeUInt8(3, o + 129); buffer.writeUInt8(80, o + 134);
    const packet = parsePacket(buffer);
    expect(packet.kind).toBe("session");
    if (packet.kind === "session") expect(packet.session).toMatchObject({ weather: 2, trackTemperatureC: 34, totalLaps: 57, trackLengthM: 5412, sessionType: 10, trackId: 7, safetyCarStatus: 2, forecast: [{ timeOffsetMinutes: 5, weather: 3, rainPercentage: 80 }] });
  });

  it("parses collision and penalty event details", () => {
    const collision = writeHeader(Buffer.alloc(45), PacketId.Event); collision.write("COLL", HEADER_SIZE, "ascii");
    collision.writeUInt8(2, HEADER_SIZE + 4); collision.writeUInt8(7, HEADER_SIZE + 5); collision.writeUInt8(2, HEADER_SIZE + 6);
    const collisionPacket = parsePacket(collision);
    expect(collisionPacket.kind).toBe("event");
    if (collisionPacket.kind === "event") expect(collisionPacket).toMatchObject({ code: "COLL", vehicleIndex: 2, otherVehicleIndex: 7, severity: 2 });
    const penalty = writeHeader(Buffer.alloc(45), PacketId.Event); penalty.write("PENA", HEADER_SIZE, "ascii");
    penalty.writeUInt8(0, HEADER_SIZE + 4); penalty.writeUInt8(21, HEADER_SIZE + 5); penalty.writeUInt8(4, HEADER_SIZE + 6); penalty.writeUInt8(5, HEADER_SIZE + 8);
    const penaltyPacket = parsePacket(penalty);
    expect(penaltyPacket.kind).toBe("event");
    if (penaltyPacket.kind === "event") expect(penaltyPacket).toMatchObject({ code: "PENA", penaltyType: 0, infringementType: 21, vehicleIndex: 4, timeSeconds: 5 });
  });

  it.each([
    ["short buffer", Buffer.alloc(5), "BUFFER_TOO_SHORT"],
    ["wrong format", writeHeader(Buffer.alloc(HEADER_SIZE), PacketId.CarTelemetry).fill(0, 0, 2), "UNSUPPORTED_FORMAT"],
    ["wrong packet size", writeHeader(Buffer.alloc(100), PacketId.CarTelemetry), "INVALID_SIZE"]
  ])("rejects %s", (_name, buffer, code) => {
    expect(() => parsePacket(buffer)).toThrowError(PacketParseError);
    try { parsePacket(buffer); } catch (error) { expect((error as PacketParseError).code).toBe(code); }
  });
});
