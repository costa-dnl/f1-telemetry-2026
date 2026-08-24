import { HEADER_SIZE, MAX_CARS, PACKET_FORMAT, type PacketHeader, PacketId } from "../types.js";
import { PacketParseError } from "../errors.js";

export function parseHeader(buffer: Buffer): PacketHeader {
  if (buffer.length < HEADER_SIZE) {
    throw new PacketParseError("BUFFER_TOO_SHORT", `Expected at least ${HEADER_SIZE} bytes, received ${buffer.length}`);
  }
  const packetFormat = buffer.readUInt16LE(0);
  if (packetFormat !== PACKET_FORMAT) {
    throw new PacketParseError("UNSUPPORTED_FORMAT", `Unsupported UDP format ${packetFormat}`);
  }
  const playerCarIndex = buffer.readUInt8(27);
  if (playerCarIndex >= MAX_CARS) {
    throw new PacketParseError("INVALID_PLAYER_INDEX", `Player car index ${playerCarIndex} is outside 0-${MAX_CARS - 1}`);
  }
  return {
    packetFormat,
    gameYear: buffer.readUInt8(2),
    gameMajorVersion: buffer.readUInt8(3),
    gameMinorVersion: buffer.readUInt8(4),
    packetVersion: buffer.readUInt8(5),
    packetId: buffer.readUInt8(6) as PacketId,
    sessionUid: buffer.readBigUInt64LE(7),
    sessionTime: buffer.readFloatLE(15),
    frameIdentifier: buffer.readUInt32LE(19),
    overallFrameIdentifier: buffer.readUInt32LE(23),
    playerCarIndex,
    secondaryPlayerCarIndex: buffer.readUInt8(28)
  };
}
