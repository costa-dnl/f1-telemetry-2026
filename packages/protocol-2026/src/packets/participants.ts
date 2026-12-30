import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type Participant } from "../types.js";
export const PARTICIPANTS_PACKET_SIZE = 1470;
export const PARTICIPANT_RECORD_SIZE = 60;
export function parseParticipants(buffer: Buffer, _header: PacketHeader): Participant[] {
  if (buffer.length !== PARTICIPANTS_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Participants packet must be ${PARTICIPANTS_PACKET_SIZE} bytes, received ${buffer.length}`);
  const count = Math.min(buffer.readUInt8(HEADER_SIZE), 24);
  return Array.from({ length: count }, (_, carIndex) => {
    const o = HEADER_SIZE + 1 + carIndex * PARTICIPANT_RECORD_SIZE;
    const rawName = buffer.subarray(o + 10, o + 42); const end = rawName.indexOf(0);
    const colourCount = Math.min(buffer.readUInt8(o + 47), 4);
    const liveryColours = Array.from({ length: colourCount }, (_, index) => ({ red: buffer.readUInt8(o + 48 + index * 3), green: buffer.readUInt8(o + 49 + index * 3), blue: buffer.readUInt8(o + 50 + index * 3) }));
    return { carIndex, aiControlled: buffer.readUInt8(o) === 1, driverId: buffer.readUInt16LE(o + 1), teamId: buffer.readUInt16LE(o + 5),
      raceNumber: buffer.readUInt8(o + 8), name: rawName.subarray(0, end < 0 ? rawName.length : end).toString("utf8") || `Carro ${carIndex + 1}`,
      telemetryPublic: buffer.readUInt8(o + 42) === 1, liveryColours };
  });
}
