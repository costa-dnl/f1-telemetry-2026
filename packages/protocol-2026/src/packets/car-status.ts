import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type PlayerCarStatus } from "../types.js";

export const CAR_STATUS_PACKET_SIZE = 1445;
export const CAR_STATUS_RECORD_SIZE = 59;

export function parsePlayerCarStatus(buffer: Buffer, header: PacketHeader): PlayerCarStatus {
  if (buffer.length !== CAR_STATUS_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Car Status packet must be ${CAR_STATUS_PACKET_SIZE} bytes, received ${buffer.length}`);
  const offset = HEADER_SIZE + header.playerCarIndex * CAR_STATUS_RECORD_SIZE;
  return {
    pitLimiter: buffer.readUInt8(offset + 4) === 1,
    fuelInTankKg: buffer.readFloatLE(offset + 5), fuelCapacityKg: buffer.readFloatLE(offset + 9),
    fuelRemainingLaps: buffer.readFloatLE(offset + 13), maxRpm: buffer.readUInt16LE(offset + 17),
    drsAllowed: buffer.readUInt8(offset + 22) === 1, drsActivationDistanceM: buffer.readUInt16LE(offset + 23),
    actualTyreCompound: buffer.readUInt8(offset + 25), visualTyreCompound: buffer.readUInt8(offset + 26),
    tyreAgeLaps: buffer.readUInt8(offset + 27), fiaFlag: buffer.readInt8(offset + 28),
    ersStoreEnergyJ: buffer.readFloatLE(offset + 37), ersDeployMode: buffer.readUInt8(offset + 41)
  };
}
