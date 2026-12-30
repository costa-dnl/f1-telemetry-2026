import { PacketParseError } from "../errors.js";
import { parseHeader } from "../header/parse-header.js";
import { parsePlayerCarTelemetry } from "../packets/car-telemetry.js";
import { parseAllLapData, parsePlayerLapData } from "../packets/lap-data.js";
import { parseSessionHistory } from "../packets/session-history.js";
import { parsePlayerCarStatus } from "../packets/car-status.js";
import { parsePlayerCarDamage } from "../packets/car-damage.js";
import { parsePlayerCarTelemetry2 } from "../packets/car-telemetry-2.js";
import { parseSession } from "../packets/session.js";
import { parseEvent } from "../packets/event.js";
import { parseMotion } from "../packets/motion.js";
import { parseParticipants } from "../packets/participants.js";
import { parseTyreSets } from "../packets/tyre-sets.js";
import { parseLapPositions } from "../packets/lap-positions.js";
import { parseCarSetups } from "../packets/car-setups.js";
import { parseMotionEx } from "../packets/motion-ex.js";
import { MAX_CARS, PacketId, type ParsedPacket } from "../types.js";

export function parsePacket(buffer: Buffer): ParsedPacket {
  const header = parseHeader(buffer);
  if (header.packetVersion !== 1) {
    throw new PacketParseError("UNSUPPORTED_VERSION", `Unsupported version ${header.packetVersion} for packet ${header.packetId}`);
  }
  switch (header.packetId) {
    case PacketId.Motion:
      return { kind: "motion", header, cars: parseMotion(buffer, header) };
    case PacketId.Session:
      return { kind: "session", header, session: parseSession(buffer, header) };
    case PacketId.Event:
      return parseEvent(buffer, header);
    case PacketId.CarTelemetry:
      return { kind: "carTelemetry", header, player: parsePlayerCarTelemetry(buffer, header), cars: Array.from({ length: MAX_CARS }, (_, playerCarIndex) => ({ carIndex: playerCarIndex, ...parsePlayerCarTelemetry(buffer, { ...header, playerCarIndex }) })) };
    case PacketId.LapData:
      return { kind: "lapData", header, player: parsePlayerLapData(buffer, header), cars: parseAllLapData(buffer) };
    case PacketId.Participants:
      return { kind: "participants", header, participants: parseParticipants(buffer, header) };
    case PacketId.CarSetups:
      return parseCarSetups(buffer, header);
    case PacketId.SessionHistory:
      return parseSessionHistory(buffer, header);
    case PacketId.TyreSets:
      return { kind: "tyreSets", header, ...parseTyreSets(buffer, header) };
    case PacketId.LapPositions:
      return parseLapPositions(buffer, header);
    case PacketId.MotionEx:
      return parseMotionEx(buffer, header);
    case PacketId.CarStatus:
      return { kind: "carStatus", header, player: parsePlayerCarStatus(buffer, header), cars: Array.from({ length: MAX_CARS }, (_, playerCarIndex) => ({ carIndex: playerCarIndex, ...parsePlayerCarStatus(buffer, { ...header, playerCarIndex }) })) };
    case PacketId.CarDamage:
      return { kind: "carDamage", header, player: parsePlayerCarDamage(buffer, header), cars: Array.from({ length: MAX_CARS }, (_, playerCarIndex) => ({ carIndex: playerCarIndex, ...parsePlayerCarDamage(buffer, { ...header, playerCarIndex }) })) };
    case PacketId.CarTelemetry2:
      return { kind: "carTelemetry2", header, player: parsePlayerCarTelemetry2(buffer, header), cars: Array.from({ length: MAX_CARS }, (_, playerCarIndex) => ({ carIndex: playerCarIndex, ...parsePlayerCarTelemetry2(buffer, { ...header, playerCarIndex }) })) };
    default:
      throw new PacketParseError("UNSUPPORTED_PACKET", `Packet ${header.packetId} is not part of the MVP`);
  }
}
