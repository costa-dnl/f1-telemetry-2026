const HEADER_SIZE = 29;
const PLAYER_INDEX = 0;
const SESSION_UID = BigInt(Date.now());

function header(buffer: Buffer, packetId: number, frame: number, sessionTime: number) {
  buffer.writeUInt16LE(2026, 0);
  buffer.writeUInt8(26, 2);
  buffer.writeUInt8(1, 3);
  buffer.writeUInt8(0, 4);
  buffer.writeUInt8(1, 5);
  buffer.writeUInt8(packetId, 6);
  buffer.writeBigUInt64LE(SESSION_UID, 7);
  buffer.writeFloatLE(sessionTime, 15);
  buffer.writeUInt32LE(frame, 19);
  buffer.writeUInt32LE(frame, 23);
  buffer.writeUInt8(PLAYER_INDEX, 27);
  buffer.writeUInt8(255, 28);
  return buffer;
}

export function carTelemetryPacket(frame: number, sessionTime: number) {
  const buffer = header(Buffer.alloc(1448), 6, frame, sessionTime);
  const phase = sessionTime % 8;
  const speed = Math.round(70 + Math.abs(Math.sin(sessionTime / 3)) * 260);
  const gear = Math.max(1, Math.min(8, Math.ceil(speed / 42)));
  const rpm = Math.round(4500 + (speed % 42) / 42 * 7500);
  buffer.writeUInt16LE(speed, HEADER_SIZE);
  buffer.writeFloatLE(Math.min(1, phase / 2), HEADER_SIZE + 2);
  buffer.writeFloatLE(Math.sin(sessionTime) * 0.18, HEADER_SIZE + 6);
  buffer.writeFloatLE(phase > 6.5 ? 0.7 : 0, HEADER_SIZE + 10);
  buffer.writeUInt8(0, HEADER_SIZE + 14);
  buffer.writeInt8(gear, HEADER_SIZE + 15);
  buffer.writeUInt16LE(rpm, HEADER_SIZE + 16);
  buffer.writeUInt8(speed > 250 ? 1 : 0, HEADER_SIZE + 18);
  buffer.writeUInt8(Math.min(100, Math.round(rpm / 120)), HEADER_SIZE + 19);
  for (let i = 0; i < 4; i++) {
    buffer.writeUInt16LE(520 + i * 12, HEADER_SIZE + 22 + i * 2);
    buffer.writeUInt8(88 + i, HEADER_SIZE + 30 + i);
    buffer.writeUInt8(84 + i, HEADER_SIZE + 34 + i);
    buffer.writeFloatLE(i < 2 ? 21.5 : 23.2, HEADER_SIZE + 39 + i * 4);
  }
  return buffer;
}

export function motionPacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(1325), 0, frame, sessionTime);
  for (let index = 0; index < 20; index++) {
    const angle = sessionTime * 0.055 - index * 0.075;
    const o = HEADER_SIZE + index * 54;
    const x = Math.cos(angle) * 320 + Math.sin(angle * 2) * 45;
    const z = Math.sin(angle) * 190;
    b.writeFloatLE(x, o); b.writeFloatLE(0, o + 4); b.writeFloatLE(z, o + 8);
    b.writeFloatLE(-Math.sin(angle) * 18, o + 12); b.writeFloatLE(0, o + 16); b.writeFloatLE(Math.cos(angle) * 11, o + 20);
  }
  return b;
}

export function motionExPacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(273), 13, frame, sessionTime);
  for (let wheel = 0; wheel < 4; wheel++) {
    b.writeFloatLE(Math.sin(sessionTime * 2 + wheel) * 0.025, HEADER_SIZE + wheel * 4);
    b.writeFloatLE(55 + wheel, HEADER_SIZE + (12 + wheel) * 4);
    b.writeFloatLE(3200 + wheel * 80, HEADER_SIZE + (43 + wheel) * 4);
  }
  b.writeFloatLE(Math.sin(sessionTime) * 0.08, HEADER_SIZE + 51 * 4);
  b.writeFloatLE(Math.sin(sessionTime * 0.7) * 0.03, HEADER_SIZE + 52 * 4);
  return b;
}

export function carSetupsPacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(1233), 5, frame, sessionTime);
  for (let carIndex = 0; carIndex < 24; carIndex++) {
    const o = HEADER_SIZE + carIndex * 50;
    b.writeUInt8(18, o); b.writeUInt8(16, o + 1); b.writeUInt8(55, o + 2); b.writeUInt8(50, o + 3);
    b.writeFloatLE(-2.8, o + 4); b.writeFloatLE(-1.3, o + 8); b.writeFloatLE(0.05, o + 12); b.writeFloatLE(0.2, o + 16);
    b.writeUInt8(20, o + 20); b.writeUInt8(12, o + 21); b.writeUInt8(14, o + 22); b.writeUInt8(10, o + 23);
    b.writeUInt8(22, o + 24); b.writeUInt8(48, o + 25); b.writeUInt8(100, o + 26); b.writeUInt8(55, o + 27); b.writeUInt8(80, o + 28);
    [21.5, 21.5, 23.0, 23.0].forEach((pressure, wheel) => b.writeFloatLE(pressure, o + 29 + wheel * 4));
    b.writeUInt8(6, o + 45); b.writeFloatLE(Math.max(5, 35 - sessionTime * 0.03), o + 46);
  }
  b.writeFloatLE(20, HEADER_SIZE + 24 * 50);
  return b;
}

export function carStatusPacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(1445), 7, frame, sessionTime); const o = HEADER_SIZE;
  b.writeFloatLE(Math.max(0, 52 - sessionTime * 0.035), o + 5); b.writeFloatLE(52, o + 9);
  b.writeFloatLE(Math.max(0, 32 - sessionTime / 90), o + 13); b.writeUInt16LE(12000, o + 17);
  b.writeUInt8(1, o + 22); b.writeUInt8(18, o + 25); b.writeUInt8(16, o + 26);
  b.writeUInt8(Math.floor(sessionTime / 90) + 1, o + 27);
  const phase = sessionTime % 12; b.writeInt8(phase >= 2 && phase < 4 ? 3 : phase >= 4 && phase < 6 ? 2 : 0, o + 28);
  b.writeFloatLE(3_200_000 + Math.sin(sessionTime / 4) * 600_000, o + 37); b.writeUInt8(3, o + 41); return b;
}

export function carDamagePacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(1133), 10, frame, sessionTime); const o = HEADER_SIZE;
  for (let i = 0; i < 4; i++) b.writeFloatLE(Math.min(100, sessionTime / 12 + i), o + i * 4);
  const damage = sessionTime > 45 ? 12 : 0; b.writeUInt8(damage, o + 28); b.writeUInt8(damage, o + 29);
  b.writeUInt8(sessionTime > 75 ? 8 : 0, o + 37); return b;
}

export function carTelemetry2Packet(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(269), 16, frame, sessionTime); const o = HEADER_SIZE;
  b.writeUInt8(sessionTime % 10 < 6 ? 1 : 0, o); b.writeUInt8(1, o + 1); b.writeUInt8(1, o + 4);
  b.writeUInt8(sessionTime % 12 < 3 ? 1 : 0, o + 5); b.writeUInt8(1, o + 8); return b;
}

export function sessionPacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(926), 1, frame, sessionTime); const o = HEADER_SIZE;
  b.writeUInt8(sessionTime > 60 ? 3 : 1, o); b.writeInt8(31, o + 1); b.writeInt8(24, o + 2); b.writeUInt8(57, o + 3);
  b.writeUInt16LE(4309, o + 4); b.writeUInt8(10, o + 6); b.writeInt8(16, o + 7); b.writeUInt16LE(Math.max(0, 5400 - Math.floor(sessionTime)), o + 9);
  b.writeUInt8(80, o + 13); b.writeUInt8(sessionTime > 95 ? 2 : 0, o + 124); b.writeUInt8(2, o + 126);
  b.writeUInt8(10, o + 127 + 8 + 1); b.writeUInt8(3, o + 127 + 8 + 2); b.writeUInt8(70, o + 127 + 8 + 7); return b;
}

export function lapDataPacket(frame: number, sessionTime: number) {
  const buffer = header(Buffer.alloc(1399), 2, frame, sessionTime);
  const lapDurationMs = 90_000;
  const completedLaps = Math.floor(sessionTime * 1000 / lapDurationMs);
  const currentLapMs = Math.floor(sessionTime * 1000) % lapDurationMs;
  for (let index = 0; index < 20; index++) {
    const o = HEADER_SIZE + index * 57; const position = index === 0 ? 4 : index <= 3 ? index : index + 1;
    buffer.writeUInt32LE(completedLaps ? 82_000 - Math.min(completedLaps, 10) * 120 + index * 75 : 0, o);
    buffer.writeUInt32LE(currentLapMs + index * 120, o + 4);
    const sector = Math.min(2, Math.floor(currentLapMs / 30_000));
    if (sector >= 1) buffer.writeUInt16LE(27_000 + index * 15, o + 8);
    if (sector >= 2) buffer.writeUInt16LE(28_000 + index * 15, o + 11);
    buffer.writeUInt16LE(position === 1 ? 0 : 850, o + 14);
    buffer.writeUInt16LE((position - 1) * 850, o + 17); buffer.writeFloatLE((currentLapMs / lapDurationMs) * 5400 - index * 12, o + 20);
    buffer.writeFloatLE(sessionTime * 60 - index * 12, o + 24); buffer.writeUInt8(position, o + 32);
    buffer.writeUInt8(completedLaps + 1, o + 33); buffer.writeUInt8(0, o + 34); buffer.writeUInt8(sector, o + 36);
    buffer.writeUInt8(4, o + 44); buffer.writeUInt8(2, o + 45);
  }
  return buffer;
}

export function participantsPacket(frame: number, sessionTime: number) {
  const b = header(Buffer.alloc(1470), 4, frame, sessionTime); b.writeUInt8(20, HEADER_SIZE);
  const names = ["Você", "Antonelli", "Leclerc", "Norris", "Verstappen", "Russell", "Piastri", "Hamilton", "Alonso", "Sainz", "Albon", "Gasly", "Ocon", "Stroll", "Tsunoda", "Bearman", "Hülkenberg", "Lawson", "Hadjar", "Bortoleto"];
  for (let index = 0; index < 20; index++) { const o = HEADER_SIZE + 1 + index * 60; b.writeUInt8(index ? 1 : 0, o); b.writeUInt16LE(index, o + 1); b.writeUInt16LE(index % 11, o + 5); b.writeUInt8(index + 1, o + 8); b.write(names[index], o + 10, 32, "utf8"); b.writeUInt8(1, o + 42); b.writeUInt8(1, o + 47); const hue=index*47%360,channel=(shift)=>Math.round(128+127*Math.cos((hue+shift)*Math.PI/180)); b.writeUInt8(channel(0),o+48);b.writeUInt8(channel(120),o+49);b.writeUInt8(channel(240),o+50); }
  return b;
}

export function eventPacket(frame: number, sessionTime: number, code: string, details: number[]) {
  const b = header(Buffer.alloc(45), 3, frame, sessionTime); b.write(code, HEADER_SIZE, 4, "ascii");
  details.forEach((value, index) => b.writeUInt8(value, HEADER_SIZE + 4 + index)); return b;
}

export function sessionHistoryPacket(frame: number, sessionTime: number) {
  const buffer = header(Buffer.alloc(1460), 11, frame, sessionTime);
  const completedLaps = Math.floor(sessionTime / 90);
  const numLaps = Math.min(100, completedLaps + 1);
  const bestLap = completedLaps > 0 ? completedLaps : 0;
  buffer.writeUInt8(PLAYER_INDEX, HEADER_SIZE);
  buffer.writeUInt8(numLaps, HEADER_SIZE + 1);
  buffer.writeUInt8(1, HEADER_SIZE + 2);
  buffer.writeUInt8(bestLap, HEADER_SIZE + 3);
  for (let lap = 1; lap <= completedLaps && lap <= 100; lap++) {
    buffer.writeUInt32LE(82_000 - Math.min(lap, 10) * 120, HEADER_SIZE + 7 + (lap - 1) * 14);
  }
  return buffer;
}
