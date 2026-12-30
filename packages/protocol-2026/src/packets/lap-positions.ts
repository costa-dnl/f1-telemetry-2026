import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, MAX_CARS, type PacketHeader } from "../types.js";

export const MAX_LAP_POSITIONS_PER_PACKET = 50;
export const LAP_POSITIONS_PACKET_SIZE = HEADER_SIZE + 2 + MAX_LAP_POSITIONS_PER_PACKET * MAX_CARS;

export function parseLapPositions(buffer: Buffer, header: PacketHeader) {
  if (buffer.length !== LAP_POSITIONS_PACKET_SIZE) {
    throw new PacketParseError("INVALID_SIZE", `Lap Positions packet must be ${LAP_POSITIONS_PACKET_SIZE} bytes, received ${buffer.length}`);
  }

  const numLaps = buffer.readUInt8(HEADER_SIZE);
  const lapStart = buffer.readUInt8(HEADER_SIZE + 1);
  if (numLaps > MAX_LAP_POSITIONS_PER_PACKET) {
    throw new PacketParseError("INVALID_SIZE", `Lap Positions contains ${numLaps} laps, maximum is ${MAX_LAP_POSITIONS_PER_PACKET}`);
  }

  const positionsOffset = HEADER_SIZE + 2;
  const laps = Array.from({ length: numLaps }, (_, lapIndex) => ({
    lapNumber: lapStart + lapIndex + 1,
    positions: Array.from({ length: MAX_CARS }, (_, carIndex) => buffer.readUInt8(positionsOffset + lapIndex * MAX_CARS + carIndex))
  }));

  return { kind: "lapPositions" as const, header, numLaps, lapStart, laps };
}
