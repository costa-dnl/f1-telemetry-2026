import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, MAX_CARS, type CarLapSummary, type PacketHeader, type PlayerLapData } from "../types.js";

export const LAP_DATA_PACKET_SIZE = 1399;
export const LAP_DATA_RECORD_SIZE = 57;

export function parsePlayerLapData(buffer: Buffer, header: PacketHeader): PlayerLapData {
  if (buffer.length !== LAP_DATA_PACKET_SIZE) {
    throw new PacketParseError("INVALID_SIZE", `Lap Data packet must be ${LAP_DATA_PACKET_SIZE} bytes, received ${buffer.length}`);
  }
  const offset = HEADER_SIZE + header.playerCarIndex * LAP_DATA_RECORD_SIZE;
  return {
    lastLapTimeMs: buffer.readUInt32LE(offset),
    currentLapTimeMs: buffer.readUInt32LE(offset + 4),
    position: buffer.readUInt8(offset + 32), currentLap: buffer.readUInt8(offset + 33),
    sector1TimeMs: buffer.readUInt16LE(offset + 8) + buffer.readUInt8(offset + 10) * 60_000,
    sector2TimeMs: buffer.readUInt16LE(offset + 11) + buffer.readUInt8(offset + 13) * 60_000,
    sector: buffer.readUInt8(offset + 36), currentLapInvalid: buffer.readUInt8(offset + 37) === 1,
    lapDistanceM: buffer.readFloatLE(offset + 20), totalDistanceM: buffer.readFloatLE(offset + 24),
    safetyCarDeltaMs: Math.round(buffer.readFloatLE(offset + 28) * 1000)
  };
}

export function parseAllLapData(buffer: Buffer): CarLapSummary[] {
  if (buffer.length !== LAP_DATA_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Lap Data packet must be ${LAP_DATA_PACKET_SIZE} bytes, received ${buffer.length}`);
  return Array.from({ length: MAX_CARS }, (_, carIndex) => {
    const o = HEADER_SIZE + carIndex * LAP_DATA_RECORD_SIZE;
    return { carIndex, lastLapTimeMs: buffer.readUInt32LE(o), currentLapTimeMs: buffer.readUInt32LE(o + 4),
      sector1TimeMs: buffer.readUInt16LE(o + 8) + buffer.readUInt8(o + 10) * 60_000, sector2TimeMs: buffer.readUInt16LE(o + 11) + buffer.readUInt8(o + 13) * 60_000,
      sector: buffer.readUInt8(o + 36), currentLapInvalid: buffer.readUInt8(o + 37) === 1, gapToFrontMs: buffer.readUInt16LE(o + 14) + buffer.readUInt8(o + 16) * 60_000,
      gapToLeaderMs: buffer.readUInt16LE(o + 17) + buffer.readUInt8(o + 19) * 60_000, position: buffer.readUInt8(o + 32),
      currentLap: buffer.readUInt8(o + 33), pitStatus: buffer.readUInt8(o + 34), resultStatus: buffer.readUInt8(o + 45), lapDistanceM: buffer.readFloatLE(o + 20),
      safetyCarDeltaMs: Math.round(buffer.readFloatLE(o + 28) * 1000) };
  });
}
