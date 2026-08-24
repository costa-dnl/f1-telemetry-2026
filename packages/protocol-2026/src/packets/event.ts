import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader } from "../types.js";
export const EVENT_PACKET_SIZE = 45;
export function parseEvent(buffer: Buffer, header: PacketHeader) {
  if (buffer.length !== EVENT_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Event packet must be ${EVENT_PACKET_SIZE} bytes, received ${buffer.length}`);
  const code = buffer.toString("ascii", HEADER_SIZE, HEADER_SIZE + 4);
  const o = HEADER_SIZE + 4;
  const details = code === "SCAR" ? { safetyCarStatus: buffer.readUInt8(o), eventType: buffer.readUInt8(o + 1) }
    : code === "COLL" ? { vehicleIndex: buffer.readUInt8(o), otherVehicleIndex: buffer.readUInt8(o + 1), severity: buffer.readUInt8(o + 2) }
    : code === "PENA" ? { penaltyType: buffer.readUInt8(o), infringementType: buffer.readUInt8(o + 1), vehicleIndex: buffer.readUInt8(o + 2), otherVehicleIndex: buffer.readUInt8(o + 3), timeSeconds: buffer.readUInt8(o + 4), lapNumber: buffer.readUInt8(o + 5), placesGained: buffer.readUInt8(o + 6) }
    : code === "DTSV" ? { vehicleIndex: buffer.readUInt8(o) }
    : code === "SGSV" ? { vehicleIndex: buffer.readUInt8(o), stopTimeSeconds: buffer.readFloatLE(o + 1) }
    : {};
  return { kind: "event" as const, header, code, ...details };
}
