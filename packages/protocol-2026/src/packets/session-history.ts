import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader } from "../types.js";

export const SESSION_HISTORY_PACKET_SIZE = 1460;
const LAP_HISTORY_OFFSET = HEADER_SIZE + 7;
const LAP_HISTORY_RECORD_SIZE = 14;

export function parseSessionHistory(buffer: Buffer, header: PacketHeader) {
  if (buffer.length !== SESSION_HISTORY_PACKET_SIZE) {
    throw new PacketParseError("INVALID_SIZE", `Session History packet must be ${SESSION_HISTORY_PACKET_SIZE} bytes, received ${buffer.length}`);
  }
  const carIndex = buffer.readUInt8(HEADER_SIZE);
  const numLaps = Math.min(buffer.readUInt8(HEADER_SIZE + 1), 100);
  const bestLapNumber = buffer.readUInt8(HEADER_SIZE + 3);
  const bestOffset = LAP_HISTORY_OFFSET + (bestLapNumber - 1) * LAP_HISTORY_RECORD_SIZE;
  const bestLapTimeMs = bestLapNumber > 0 && bestLapNumber <= numLaps ? buffer.readUInt32LE(bestOffset) : null;
  const sectorTime = (offset: number, millisecondsAt: number, minutesAt: number) => buffer.readUInt16LE(offset + millisecondsAt) + buffer.readUInt8(offset + minutesAt) * 60_000;
  const laps = Array.from({ length: numLaps }, (_, index) => { const offset = LAP_HISTORY_OFFSET + index * LAP_HISTORY_RECORD_SIZE;
    return { lapNumber: index + 1, lapTimeMs: buffer.readUInt32LE(offset), sector1TimeMs: sectorTime(offset, 4, 6), sector2TimeMs: sectorTime(offset, 7, 9), sector3TimeMs: sectorTime(offset, 10, 12), valid: (buffer.readUInt8(offset + 13) & 1) === 1 }; });
  const bestSectorLapNumbers = [buffer.readUInt8(HEADER_SIZE + 4), buffer.readUInt8(HEADER_SIZE + 5), buffer.readUInt8(HEADER_SIZE + 6)];
  const bestSectorsMs = bestSectorLapNumbers.map((lapNumber, sector) => lapNumber > 0 && lapNumber <= laps.length ? [laps[lapNumber - 1].sector1TimeMs, laps[lapNumber - 1].sector2TimeMs, laps[lapNumber - 1].sector3TimeMs][sector] : null) as [number | null, number | null, number | null];
  return { kind: "sessionHistory" as const, header, carIndex, bestLapTimeMs, bestSectorsMs, laps };
}
