const fields = {
  speed: document.querySelector("#speed"), gear: document.querySelector("#gear"),
  rpm: document.querySelector("#rpm"), rpmBar: document.querySelector("#rpm-bar"),
  position: document.querySelector("#position"), lap: document.querySelector("#lap"),
  lastLap: document.querySelector("#last-lap"), bestLap: document.querySelector("#best-lap"),
  connection: document.querySelector("#connection"), wsStatus: document.querySelector("#ws-status"),
  session: document.querySelector("#session"), fuel: document.querySelector("#fuel"), fuelLaps: document.querySelector("#fuel-laps"),
  ers: document.querySelector("#ers"), ersMode: document.querySelector("#ers-mode"), tyres: document.querySelector("#tyres"), tyreAge: document.querySelector("#tyre-age"),
  wear: document.querySelector("#wear"), aero: document.querySelector("#aero"), overtake: document.querySelector("#overtake"), damage: document.querySelector("#damage"),
  faults: document.querySelector("#faults"), sessionType: document.querySelector("#session-type"), weather: document.querySelector("#weather"),
  temperatures: document.querySelector("#temperatures"), forecast: document.querySelector("#forecast"), flag: document.querySelector("#flag"), safetyCar: document.querySelector("#safety-car"),
  minimap: document.querySelector("#minimap"), knownTrack: document.querySelector("#known-track"), mapHint: document.querySelector("#map-hint"),
  driverMinimap: document.querySelector("#driver-minimap"), driverKnownTrack: document.querySelector("#driver-known-track"),
  speedUnit: document.querySelector("#speed-unit"), speedLabel: document.querySelector(".speed-card small"),
  wheelGrid: document.querySelector("#wheel-grid"), damageGrid: document.querySelector("#damage-grid"), diagnosticGrid: document.querySelector("#diagnostic-grid"),
  classificationRows: document.querySelector("#classification-rows"), reportSummary: document.querySelector("#report-summary"), raceReport: document.querySelector("#race-report")
};

const labels = { waiting: "Aguardando telemetria", connected: "Conectado", interrupted: "Conexão interrompida" };
const weatherLabels = ["Limpo", "Pouco nublado", "Nublado", "Chuva leve", "Chuva forte", "Tempestade"];
const flagLabels = { "-1": "Desconhecida", 0: "Sem bandeira", 1: "Verde", 2: "Azul", 3: "Amarela", 4: "Vermelha" };
const safetyLabels = ["Pista livre", "Safety Car", "Virtual SC", "Volta de formação"];
const sessionLabels = { 1: "Treino 1", 2: "Treino 2", 3: "Treino 3", 5: "Classificação 1", 6: "Classificação 2", 7: "Classificação 3", 10: "Corrida", 12: "Contrarrelógio" };
const compoundLabels = { 7: "Inter", 8: "Chuva", 16: "Macio", 17: "Médio", 18: "Duro" };
let retry = 0;
let currentSnapshot = null;
let diagnosticsTimer = null;
let captureTimer = null;
let speedUnit = localStorage.getItem("speedUnit") || "kph";
let selectedCarIndex = localStorage.getItem("selectedCarIndex") === null ? -1 : Number(localStorage.getItem("selectedCarIndex"));
let mapMode = localStorage.getItem("driverMapMode") || "whole";
let voiceEnabled = localStorage.getItem("engineerVoiceEnabled") === "true";
let voiceVolume = Number(localStorage.getItem("engineerVoiceVolume") ?? 0.85);
let preferVoiceFiles = localStorage.getItem("engineerPreferFiles") !== "false";
let engineerSession = null, lastEngineerReportId = null, lastEngineerState = "", engineerSpeaking = false;
const engineerQueue = [], engineerHistory = [], engineerCooldowns = new Map();
const voiceFileKeys = { flag:"flag", safetyCar:"safety-car", collision:"collision", warning:"warning", penalty:"penalty", driveThrough:"drive-through", weather:"weather", drs:"drs", disqualification:"disqualification", blue:"blue-flag", yellow:"yellow-flag", red:"red-flag", fuel:"low-fuel", left:"car-left", right:"car-right", both:"three-wide", clear:"clear" };
const trackNames = { 0:"Melbourne",3:"Bahrain",4:"Barcelona",5:"Mônaco",6:"Montreal",7:"Silverstone",9:"Hungaroring",10:"Spa",11:"Monza",12:"Singapura",13:"Suzuka",14:"Abu Dhabi",15:"Austin",16:"Interlagos",17:"Áustria",18:"Sóchi",19:"México",20:"Baku",26:"Zandvoort",27:"Ímola",29:"Miami",30:"Las Vegas",31:"Losail",32:"Jeddah" };
const navigation = { global: [["overview","Visão geral"],["timing","Tempos"],["tyres","Pneus"],["classification","Classificação"],["report","Relatório"],["diagnostics","Diagnóstico"],["settings","Configurações"]], driver: [["hud","Piloto"],["timing","Tempos"],["tyres","Pneus"],["strategy","Estratégia"],["classification","Classificação"],["report","Relatório"],["damage","Danos"],["engineer","Engenheiro"]] };
const trackPoints = [];
let learnedSessionUid = null;
const trackCatalog = { 16: { name: "Interlagos", url: "/tracks/interlagos.svg", offset: 0, reverse: false } };
let loadedTrackId = null;
let knownTrackPath = null;
let trackLoadPromise = null;
const wheels = ["Traseiro esquerdo", "Traseiro direito", "Dianteiro esquerdo", "Dianteiro direito"];
for (const id of ["#driver-shift-lights", "#global-shift-lights"]) document.querySelector(id)?.replaceChildren(...Array.from({ length: 15 }, (_, index) => { const light = document.createElement("i"); light.className = `shift-light ${index < 5 ? "green" : index < 10 ? "red" : "blue"}`; return light; }));

function setText(field, value) { const element = document.querySelector(`[data-field="${field}"]`); if (element) element.textContent = value; }

function route() {
  const legacy = { general:"global/overview", driver:"driver/hud", timing:"driver/timing", tyres:"driver/tyres", strategy:"driver/strategy", classification:"global/classification", report:"global/report", damage:"driver/damage", engineer:"driver/engineer" };
  let selected = location.hash.slice(1) || "global/overview"; if (legacy[selected]) { location.replace(`#${legacy[selected]}`); return; }
  const [modeRaw,pageRaw] = selected.split("/"), mode = modeRaw === "driver" ? "driver" : "global";
  const page = navigation[mode].some(([key]) => key === pageRaw) ? pageRaw : navigation[mode][0][0];
  const valid = mode === "global" ? ({ overview:"general", timing:"global-timing", tyres:"global-tyres", classification:"classification", report:"report", diagnostics:"diagnostics", settings:"settings" }[page]) : ({ hud:"driver", timing:"timing", tyres:"tyres", strategy:"strategy", classification:"classification", report:"report", damage:"damage", engineer:"engineer" }[page]);
  document.querySelectorAll("[data-view]").forEach((view) => { view.hidden = view.dataset.view !== valid; });
  document.body.classList.toggle("global-mode", mode === "global"); document.body.classList.toggle("driver-mode", mode === "driver");
  document.querySelectorAll("[data-mode]").forEach((link) => link.classList.toggle("active", link.dataset.mode === mode));
  document.querySelector("#driver-picker-wrap").hidden = mode !== "driver";
  document.querySelector("#sub-nav").innerHTML = navigation[mode].map(([key,label]) => `<a href="#${mode}/${key}" class="${key === page ? "active" : ""}">${label}</a>`).join("");
  if (valid === "diagnostics") { refreshDiagnostics(); diagnosticsTimer ||= setInterval(refreshDiagnostics, 2000); }
  else if (diagnosticsTimer) { clearInterval(diagnosticsTimer); diagnosticsTimer = null; }
  if (valid === "settings") { refreshCapture(); captureTimer ||= setInterval(refreshCapture, 1000); }
  else if (captureTimer) { clearInterval(captureTimer); captureTimer = null; }
  if (currentSnapshot) renderSpecialized(currentSnapshot);
}

async function refreshCapture() {
  try { renderCapture(await fetch("/api/capture").then((response) => response.json())); }
  catch { document.querySelector("#capture-status").textContent = "Gravador indisponível"; }
}

function renderCapture(status) {
  const card = document.querySelector(".capture-card"), start = document.querySelector("#capture-start"), stop = document.querySelector("#capture-stop");
  card?.classList.toggle("recording", Boolean(status.recording)); if (start) start.disabled = Boolean(status.recording); if (stop) stop.disabled = !status.recording;
  const size = status.bytes == null ? "0 B" : status.bytes >= 1_048_576 ? `${(status.bytes / 1_048_576).toFixed(1)} MB` : `${Math.round(status.bytes / 1024)} KB`;
  document.querySelector("#capture-status").textContent = status.recording ? `GRAVANDO · ${status.packets.toLocaleString("pt-BR")} pacotes · ${size}` : "Pronto para iniciar uma nova gravação protegida";
  document.querySelector("#capture-details").textContent = status.recording ? `ID: ${status.id}` : "Arquivo principal + cópia espelhada · criação exclusiva · sem função de exclusão";
}

async function captureAction(action) {
  const label = document.querySelector("#capture-label")?.value || "teste-jogo-real";
  const response = await fetch(`/api/capture/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: action === "start" ? JSON.stringify({ label }) : "{}" });
  const result = await response.json(); if (!response.ok) throw new Error(result.error || "Falha na gravação");
  renderCapture(result);
  if (action === "stop") document.querySelector("#capture-details").textContent = `Protegida · ${result.packets.toLocaleString("pt-BR")} pacotes · SHA-256 ${result.sha256.slice(0, 12)}…`;
}

async function refreshDiagnostics() {
  try {
    const data = await fetch("/api/diagnostics").then((response) => response.json());
    fields.diagnosticGrid.innerHTML = Object.entries({ "Pacotes/s": data.packetsPerSecond, "Recebidos": data.received, "Aplicados ao painel": data.accepted, "Inválidos": data.invalid, "Ignorados (sem parser)": data.unsupported, "Fora de ordem no painel": data.outOfOrder, "Origem": data.lastSource ?? "—" })
      .map(([label, value]) => `<article><span>${label}</span><strong>${value}</strong></article>`).join("");
  } catch { fields.diagnosticGrid.innerHTML = '<div class="empty-state">Não foi possível consultar o diagnóstico.</div>'; }
}

function renderMap(cars, canvas = fields.minimap, learnTrack = true) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(rect.width * ratio) || canvas.height !== Math.round(rect.height * ratio)) {
    canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
  }
  const context = canvas.getContext("2d"); context.setTransform(ratio, 0, 0, ratio, 0, 0); context.clearRect(0, 0, rect.width, rect.height);
  const player = cars.find((car) => car.player);
  const previous = trackPoints.at(-1);
  if (learnTrack && player && (!previous || Math.hypot(player.x - previous.x, player.z - previous.z) > 4)) trackPoints.push({ x: player.x, z: player.z });
  if (trackPoints.length > 1800) trackPoints.shift();
  const points = [...trackPoints, ...cars];
  if (points.length < 2) { fields.mapHint.hidden = false; return; }
  fields.mapHint.hidden = trackPoints.length > 10;
  const xs = points.map((point) => point.x), zs = points.map((point) => point.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const padding = 28, scale = Math.min((rect.width - padding * 2) / Math.max(1, maxX - minX), (rect.height - padding * 2) / Math.max(1, maxZ - minZ));
  const project = ({ x, z }) => ({ x: (x - (minX + maxX) / 2) * scale + rect.width / 2, y: (z - (minZ + maxZ) / 2) * -scale + rect.height / 2 });
  if (trackPoints.length > 1) {
    context.beginPath(); trackPoints.forEach((point, index) => { const p = project(point); index ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y); });
    context.strokeStyle = "#39404a"; context.lineWidth = 7; context.lineCap = "round"; context.lineJoin = "round"; context.stroke();
    context.strokeStyle = "#ffb000"; context.lineWidth = 2; context.stroke();
  }
  for (const car of cars) { const p = project(car); context.beginPath(); context.arc(p.x, p.y, car.player ? 7 : 4, 0, Math.PI * 2); context.fillStyle = car.player ? "#ffb000" : "#f3f4f6"; context.fill(); if (car.player) { context.strokeStyle = "#fff0b8"; context.lineWidth = 2; context.stroke(); } }
}

async function ensureKnownTrack(trackId) {
  if (loadedTrackId === trackId && knownTrackPath) return true;
  if (loadedTrackId === trackId && trackLoadPromise) return trackLoadPromise;
  loadedTrackId = trackId; knownTrackPath = null; fields.knownTrack.replaceChildren();
  const track = trackCatalog[trackId];
  if (!track) return false;
  trackLoadPromise = (async () => { try {
    const source = new DOMParser().parseFromString(await fetch(track.url).then((response) => { if (!response.ok) throw new Error("Track not found"); return response.text(); }), "image/svg+xml");
    const sourceSvg = source.documentElement, sourcePath = source.querySelector("path"); if (!sourcePath) return false;
    fields.knownTrack.setAttribute("viewBox", sourceSvg.getAttribute("viewBox") || "0 0 500 500");
    const base = sourcePath.cloneNode(true), trace = sourcePath.cloneNode(true);
    base.setAttribute("stroke", "#343b45"); base.setAttribute("stroke-width", "16"); trace.setAttribute("stroke", "#ffb000"); trace.setAttribute("stroke-width", "4");
    fields.knownTrack.append(base, trace); knownTrackPath = trace; fields.mapHint.textContent = `Mapa conhecido · ${track.name}`; return true;
  } catch { return false; } })();
  try { return await trackLoadPromise; } finally { trackLoadPromise = null; }
}

function renderKnownPositions(snapshot) {
  if (!knownTrackPath) return;
  fields.knownTrack.querySelectorAll("circle").forEach((circle) => circle.remove());
  const config = trackCatalog[snapshot.race.trackId], length = knownTrackPath.getTotalLength(), transform = knownTrackPath.transform.baseVal.consolidate()?.matrix;
  for (const car of snapshot.classification ?? []) {
    if (car.lapDistanceM < 0 || !snapshot.race.trackLengthM) continue;
    let progress = (car.lapDistanceM / snapshot.race.trackLengthM + config.offset) % 1; if (config.reverse) progress = 1 - progress;
    let point = knownTrackPath.getPointAtLength(progress * length); if (transform) point = new DOMPoint(point.x, point.y).matrixTransform(transform);
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle"); circle.setAttribute("cx", String(point.x)); circle.setAttribute("cy", String(point.y));
    const selected = car.carIndex === selectedCarIndex; circle.setAttribute("r", selected ? "7" : "4"); circle.setAttribute("class", selected ? "map-player" : "map-rival"); fields.knownTrack.append(circle);
  }
}

function syncDriverKnownMap() {
  if (!knownTrackPath) return;
  fields.driverKnownTrack.setAttribute("viewBox", fields.knownTrack.getAttribute("viewBox") || "0 0 500 500");
  fields.driverKnownTrack.dataset.fullViewBox = fields.driverKnownTrack.getAttribute("viewBox");
  fields.driverKnownTrack.replaceChildren(...[...fields.knownTrack.children].map((child) => child.cloneNode(true)));
  fields.driverKnownTrack.removeAttribute("hidden"); fields.driverMinimap.hidden = true;
  applyDriverMapMode();
}

function applyDriverMapMode() { const svg=fields.driverKnownTrack,canvas=fields.driverMinimap;if(mapMode==="follow"){const marker=svg.querySelector(".map-player");if(marker){const x=Number(marker.getAttribute("cx")),y=Number(marker.getAttribute("cy"));svg.setAttribute("viewBox",`${x-75} ${y-75} 150 150`);}canvas.style.transform="scale(1.8)";}else{if(svg.dataset.fullViewBox)svg.setAttribute("viewBox",svg.dataset.fullViewBox);canvas.style.transform="none";} }

function renderTrackMap(snapshot) {
  if (snapshot.session.uid !== learnedSessionUid) { trackPoints.length = 0; learnedSessionUid = snapshot.session.uid; }
  const known = trackCatalog[snapshot.race.trackId];
  if (known) {
    fields.minimap.hidden = true; fields.knownTrack.removeAttribute("hidden"); fields.mapHint.hidden = false;
    ensureKnownTrack(snapshot.race.trackId).then((loaded) => { if (currentSnapshot?.race.trackId !== snapshot.race.trackId) return; if (loaded) { renderKnownPositions(snapshot); syncDriverKnownMap(); } else { fields.knownTrack.setAttribute("hidden", ""); fields.driverKnownTrack.setAttribute("hidden", ""); fields.minimap.hidden = false; fields.driverMinimap.hidden = false; renderMap(snapshot.map?.cars ?? []); renderMap((snapshot.map?.cars ?? []).map((car)=>({...car,player:car.index===selectedCarIndex})), fields.driverMinimap, false); applyDriverMapMode(); } });
  } else {
    fields.knownTrack.setAttribute("hidden", ""); fields.driverKnownTrack.setAttribute("hidden", ""); fields.minimap.hidden = false; fields.driverMinimap.hidden = false; fields.mapHint.textContent = "Traçado aprendido pela telemetria"; renderMap(snapshot.map?.cars ?? []); renderMap((snapshot.map?.cars ?? []).map((car)=>({...car,player:car.index===selectedCarIndex})), fields.driverMinimap, false); applyDriverMapMode();
  }
}

function formatTime(ms) {
  if (ms == null) return "—:—.---";
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}

function display(value) { return value == null ? "—" : value; }

function render(snapshot) {
  currentSnapshot = snapshot;
  const { car, connection, session, tyres, damage, race } = snapshot;
  const shownSpeed = car.speed == null ? null : speedUnit === "mph" ? Math.round(car.speed * 0.621371) : car.speed;
  fields.speed.textContent = display(shownSpeed); fields.speedLabel.textContent = speedUnit === "mph" ? "mph" : "km/h";
  fields.gear.textContent = car.gear === 0 ? "N" : car.gear === -1 ? "R" : display(car.gear);
  fields.rpm.textContent = car.rpm == null ? "—" : car.rpm.toLocaleString("pt-BR");
  const globalRev=car.revLightsPercent??Math.min(100,((car.rpm??0)/(car.maxRpm||15000))*100);document.querySelectorAll("#global-shift-lights .shift-light").forEach((light,index)=>light.classList.toggle("on",globalRev>=((index+1)/15)*100));
  fields.position.textContent = car.position == null ? "—" : `P${car.position}`;
  fields.lap.textContent = display(car.currentLap);
  fields.lastLap.textContent = formatTime(car.lastLapTimeMs);
  fields.bestLap.textContent = formatTime(car.bestLapTimeMs);
  fields.connection.className = `connection ${connection.status}`;
  fields.connection.innerHTML = `<span></span>${labels[connection.status]}${connection.status === "connected" ? ` · ${connection.packetsPerSecond ?? 0} pacotes/s` : ""}`;
  fields.session.textContent = session.uid ? `Sessão ${session.uid.slice(-8)}` : "Sessão —";
  fields.fuel.textContent = car.fuelKg == null ? "—" : `${car.fuelKg.toFixed(1)} kg`;
  fields.fuelLaps.textContent = car.fuelRemainingLaps == null ? "— voltas" : `${car.fuelRemainingLaps.toFixed(1)} voltas`;
  fields.ers.textContent = car.ersEnergyMj == null ? "—" : `${car.ersEnergyMj.toFixed(2)} MJ`;
  fields.ersMode.textContent = `Modo ${display(car.ersDeployMode)}`;
  fields.tyres.textContent = compoundLabels[car.tyreCompound] ?? display(car.tyreCompound);
  fields.tyreAge.textContent = `${display(car.tyreAgeLaps)} voltas`;
  const averageWear = tyres.wearPercent?.reduce((sum, value) => sum + value, 0) / 4;
  fields.wear.textContent = Number.isFinite(averageWear) ? averageWear.toFixed(1) : "—";
  fields.aero.textContent = car.activeAeroMode == null ? "—" : car.activeAeroMode ? "Reta" : "Curva";
  fields.overtake.textContent = `Overtake ${car.overtakeActive == null ? "—" : car.overtakeActive ? "ATIVO" : "inativo"}`;
  const maxDamage = Math.max(...[damage.frontWingPercent, damage.rearWingPercent, damage.floorPercent, damage.enginePercent, damage.gearboxPercent].filter(Number.isFinite));
  fields.damage.textContent = Number.isFinite(maxDamage) ? `${maxDamage}%` : "—";
  fields.faults.textContent = damage.drsFault || damage.ersFault ? `${damage.drsFault ? "Falha DRS " : ""}${damage.ersFault ? "Falha ERS" : ""}` : "Sistema normal";
  fields.sessionType.textContent = sessionLabels[race.sessionType] ?? (race.sessionType == null ? "—" : `Tipo ${race.sessionType}`);
  fields.weather.textContent = weatherLabels[race.weather] ?? "—";
  fields.temperatures.textContent = race.airTemperatureC == null ? "—" : `${race.airTemperatureC}° ar · ${race.trackTemperatureC}° pista`;
  fields.forecast.textContent = race.rainForecast ? `${race.rainForecast.percentage}% em ${race.rainForecast.minutes} min` : "Sem chuva prevista";
  fields.flag.textContent = flagLabels[race.flag] ?? "—";
  fields.safetyCar.textContent = safetyLabels[race.safetyCarStatus] ?? "—";
  renderTrackMap(snapshot);
  renderSpecialized(snapshot);
  renderModeViews(snapshot);
  processEngineer(snapshot);
}

function updateVoiceUi() {
  const toggle = document.querySelector("#voice-toggle"); if (toggle) { toggle.textContent = voiceEnabled ? "Desativar áudio" : "Ativar áudio"; toggle.classList.toggle("enabled", voiceEnabled); }
  setText("voice-status", voiceEnabled ? "Engenheiro ativo" : "Engenheiro silenciado");
  setText("voice-detail", voiceEnabled ? "Avisos priorizados e com repetição controlada." : "Ative o áudio para receber avisos durante a corrida.");
}

function loadVoices() {
  const select = document.querySelector("#voice-select"); if (!select || !window.speechSynthesis) return;
  const saved = localStorage.getItem("engineerVoice") || "", voices = speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("pt"));
  select.innerHTML = '<option value="">Automática em português</option>' + voices.map((voice) => `<option value="${voice.voiceURI}">${voice.name} · ${voice.lang}</option>`).join(""); select.value = saved;
}

function enqueueEngineer(message) {
  const now = Date.now(), cooldown = message.cooldownMs ?? 15000, previous = engineerCooldowns.get(message.key) ?? 0;
  if (!message.force && now - previous < cooldown) return;
  engineerCooldowns.set(message.key, now); engineerQueue.push({ priority: 1, ...message, createdAt: now }); engineerQueue.sort((a,b)=>b.priority-a.priority || a.createdAt-b.createdAt);
  if (engineerQueue.length > 8) engineerQueue.length = 8;
  engineerHistory.unshift({ ...message, createdAt: now }); if (engineerHistory.length > 30) engineerHistory.length = 30; renderEngineerHistory();
  if (message.priority >= 3 && engineerSpeaking) { window.speechSynthesis?.cancel(); engineerSpeaking = false; }
  playEngineerQueue();
}

function speakFallback(message, done) {
  if (!("speechSynthesis" in window)) { done(); return; }
  const utterance = new SpeechSynthesisUtterance(message.text); const selectedVoice = document.querySelector("#voice-select")?.value;
  utterance.lang = "pt-BR"; utterance.volume = voiceVolume; utterance.rate = 1.05;
  utterance.voice = speechSynthesis.getVoices().find((voice)=>voice.voiceURI===selectedVoice) ?? speechSynthesis.getVoices().find((voice)=>voice.lang.toLowerCase().startsWith("pt")) ?? null;
  utterance.onend = done; utterance.onerror = done; speechSynthesis.speak(utterance);
}

function playEngineerQueue() {
  if (!voiceEnabled || engineerSpeaking || !engineerQueue.length) return;
  const message = engineerQueue.shift(); engineerSpeaking = true; setText("engineer-current", message.text);
  const done = () => { engineerSpeaking = false; setTimeout(playEngineerQueue, 120); };
  const fileKey = voiceFileKeys[message.audioKey || message.key];
  if (!preferVoiceFiles || !fileKey) { speakFallback(message, done); return; }
  const audio = new Audio(`/voice/pt-BR/${fileKey}.mp3`); audio.volume = voiceVolume; let failed = false;
  audio.addEventListener("ended", done, { once:true }); audio.addEventListener("error", ()=>{ if (failed) return; failed = true; speakFallback(message, done); }, { once:true });
  audio.play().catch(()=>{ if (failed) return; failed = true; speakFallback(message, done); });
}

function renderEngineerHistory() {
  const target = document.querySelector("#engineer-history"); if (!target) return;
  if (!engineerHistory.length) { target.innerHTML = '<div class="empty-state"><strong>Histórico vazio</strong><p>As mensagens autorizadas aparecerão aqui.</p></div>'; return; }
  target.innerHTML = engineerHistory.map((message)=>`<article class="report-entry ${message.priority>=3?"critical":message.priority===2?"warning":"info"}"><time>${new Date(message.createdAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit"})}</time><div><strong>${message.title}</strong><p>${message.text}</p></div></article>`).join("");
}

function processEngineer(snapshot) {
  if (engineerSession !== snapshot.session.uid) { engineerSession = snapshot.session.uid; lastEngineerReportId = snapshot.report?.[0]?.id ?? 0; lastEngineerState = ""; engineerQueue.length = 0; engineerCooldowns.clear(); }
  const selected = selectedDriver(snapshot); if (!selected) return;
  const newReports = (snapshot.report ?? []).filter((entry)=>entry.id > (lastEngineerReportId ?? entry.id) && (!entry.involvedCars?.length || entry.involvedCars.includes(selected.carIndex) || ["flag","safetyCar","weather","drs"].includes(entry.category))).sort((a,b)=>a.id-b.id);
  for (const entry of newReports) enqueueEngineer({ key:`report-${entry.id}`, audioKey:entry.category, title:entry.title, text:`${entry.title}. ${entry.detail}`, priority:entry.severity==="critical"?3:entry.severity==="warning"?2:1, cooldownMs:0, force:true });
  if (snapshot.report?.length) lastEngineerReportId = Math.max(lastEngineerReportId ?? 0, ...snapshot.report.map((entry)=>entry.id));
  let state = "clear", message = null; const proximity = snapshot.proximity;
  if (snapshot.race.flag === 4) { state="red"; message={key:"red",title:"Bandeira vermelha",text:"Bandeira vermelha. Reduza e siga as instruções.",priority:3,cooldownMs:30000}; }
  else if (snapshot.race.safetyCarStatus === 1) { state="safetyCar"; message={key:"safetyCar",title:"Safety Car",text:"Safety Car na pista. Reduza e respeite o delta.",priority:3,cooldownMs:30000}; }
  else if (snapshot.race.safetyCarStatus === 2) { state="vsc"; message={key:"safetyCar",title:"Virtual Safety Car",text:"Virtual Safety Car. Respeite o delta.",priority:3,cooldownMs:30000}; }
  else if (snapshot.race.flag === 2) { state="blue"; message={key:"blue",title:"Bandeira azul",text:"Bandeira azul. Deixe o carro mais rápido passar.",priority:3,cooldownMs:20000}; }
  else if (selected.player && proximity?.valid && proximity.left === "alongside" && proximity.right === "alongside") { state="both"; message={key:"both",title:"Três carros",text:"Três carros. Mantenha sua linha.",priority:4,cooldownMs:3000}; }
  else if (selected.player && proximity?.valid && proximity.left === "alongside") { state="left"; message={key:"left",title:"Carro à esquerda",text:"Carro à esquerda.",priority:4,cooldownMs:3000}; }
  else if (selected.player && proximity?.valid && proximity.right === "alongside") { state="right"; message={key:"right",title:"Carro à direita",text:"Carro à direita.",priority:4,cooldownMs:3000}; }
  else if (selected.fuelRemainingLaps != null && selected.fuelRemainingLaps < 2) { state="fuel"; message={key:"fuel",title:"Combustível baixo",text:`Combustível baixo. ${selected.fuelRemainingLaps.toFixed(1)} voltas restantes.`,priority:2,cooldownMs:45000}; }
  if (message && state !== lastEngineerState) enqueueEngineer(message);
  if (state === "clear" && ["left","right","both"].includes(lastEngineerState)) enqueueEngineer({key:"clear",title:"Pista livre",text:"Livre.",priority:3,cooldownMs:1000,force:true});
  lastEngineerState = state;
}

function selectedDriver(snapshot) { const selected=snapshot.drivers?.find((driver)=>driver.carIndex===selectedCarIndex)??snapshot.drivers?.find((driver)=>driver.player)??null;if(selected&&selectedCarIndex<0)selectedCarIndex=selected.carIndex;return selected; }
function sourceClass(driver) { return `source-${driver?.dataSource ?? "unavailable"}`; }
function carDiagram(driver, mode) {
  const tyre = (index) => mode === "temperature" ? driver?.tyres.innerTemperaturesC?.[index] : driver?.tyres.wearPercent?.[index];
  const color = (value, hot = false) => value == null ? "#343b45" : hot ? value > 110 ? "#ff4655" : value > 85 ? "#42e67d" : "#3492ff" : value > 60 ? "#ff4655" : value > 30 ? "#ffb000" : "#42e67d";
  return `<svg class="car-schematic" viewBox="0 0 260 440" role="img" aria-label="Monoposto visto de cima"><path d="M105 35h50l13 78 35 38-18 157-35 58h-40l-35-58-18-157 35-38z" fill="#20262e" stroke="#707985" stroke-width="4"/><path d="M55 44h150v26H55zM48 350h164v30H48z" fill="#343c46"/><rect x="43" y="105" width="38" height="92" rx="12" fill="${color(tyre(2),mode === "temperature")}"/><rect x="179" y="105" width="38" height="92" rx="12" fill="${color(tyre(3),mode === "temperature")}"/><rect x="43" y="264" width="38" height="104" rx="12" fill="${color(tyre(0),mode === "temperature")}"/><rect x="179" y="264" width="38" height="104" rx="12" fill="${color(tyre(1),mode === "temperature")}"/><text x="130" y="28" text-anchor="middle">ASA ${driver?.damage.frontWingPercent ?? "—"}%</text><text x="130" y="225" text-anchor="middle">MOTOR ${driver?.damage.enginePercent ?? "—"}%</text><text x="130" y="415" text-anchor="middle">CÂMBIO ${driver?.damage.gearboxPercent ?? "—"}%</text></svg>`;
}

function renderModeViews(snapshot) {
  const drivers = snapshot.drivers ?? [], selected = selectedDriver(snapshot), picker = document.querySelector("#driver-picker");
  if (picker) { const signature = drivers.map((d) => `${d.carIndex}:${d.name}`).join("|"); if (picker.dataset.signature !== signature) { picker.dataset.signature = signature; picker.innerHTML = drivers.map((d) => `<option value="${d.carIndex}">${d.position}. ${d.name}${d.player ? " (Você)" : ""}</option>`).join(""); } picker.value = String(selected?.carIndex ?? selectedCarIndex); }
  setText("track-name", trackNames[snapshot.race.trackId] ?? (snapshot.race.trackId == null ? "—" : `Pista ${snapshot.race.trackId}`));
  setText("strip-session", sessionLabels[snapshot.race.sessionType] ?? (snapshot.race.sessionType==null?"—":`Tipo ${snapshot.race.sessionType}`)); setText("strip-lap", `${snapshot.car.currentLap ?? "—"}/${snapshot.race.totalLaps ?? "—"}`);
  setText("strip-weather", weatherLabels[snapshot.race.weather] ?? "—"); setText("strip-flag", flagLabels[snapshot.race.flag] ?? "—"); setText("strip-sc", safetyLabels[snapshot.race.safetyCarStatus] ?? "—");
  const leader = drivers.find((d) => d.position === 1), best = [...drivers].filter((d) => d.bestLapTimeMs).sort((a,b) => a.bestLapTimeMs-b.bestLapTimeMs)[0];
  setText("global-leader", leader?.name ?? "—"); setText("global-best-lap", formatTime(best?.bestLapTimeMs)); setText("global-best-driver", best?.name ?? "—"); setText("global-active", drivers.length); setText("global-events", snapshot.report?.length ?? 0);
  document.querySelector("#global-best").innerHTML = best ? `<div><span>Melhor volta da sessão</span><strong>${formatTime(best.bestLapTimeMs)}</strong></div><small>${best.name} · S1 ${formatTime(best.bestSectorsMs[0])} · S2 ${formatTime(best.bestSectorsMs[1])} · S3 ${formatTime(best.bestSectorsMs[2])}</small>` : `<div><strong>Aguardando voltas válidas</strong></div>`;
  document.querySelector("#global-timing-rows").innerHTML = `<div class="data-row header"><span>POS</span><span>PILOTO</span><span>MELHOR</span><span>S1</span><span>S2</span><span>S3</span><span>FONTE</span></div>` + [...drivers].sort((a,b)=>(a.bestLapTimeMs??Infinity)-(b.bestLapTimeMs??Infinity)).map((d,i)=>`<div class="data-row ${sourceClass(d)}" data-driver="${d.carIndex}"><strong>${i+1}</strong><span>${d.name}</span><span>${formatTime(d.bestLapTimeMs)}</span><span>${formatTime(d.bestSectorsMs[0])}</span><span>${formatTime(d.bestSectorsMs[1])}</span><span>${formatTime(d.bestSectorsMs[2])}</span><small>${d.dataSource}</small></div>`).join("");
  document.querySelector("#global-tyre-rows").innerHTML = `<div class="data-row header"><span>POS</span><span>PILOTO</span><span>PNEU</span><span>IDADE</span><span>DESGASTE</span><span>VIDA EST.</span><span>FONTE</span></div>` + drivers.map((d)=>{const wear=d.tyres.wearPercent?.reduce((a,b)=>a+b,0)/4;const estimated=Number.isFinite(wear)&&wear>0?Math.max(0,Math.round((100-wear)/(wear/Math.max(1,d.tyreAgeLaps||1)))):null;const life=d.tyreLifeRemainingLaps??estimated;return `<div class="data-row ${sourceClass(d)}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${d.name}</span><span>${compoundLabels[d.tyreCompound]??"—"}</span><span>${d.tyreAgeLaps??"—"}v</span><span>${Number.isFinite(wear)?wear.toFixed(1)+"%":"—"}</span><span>${life==null?"—":life+"v"}</span><small>${d.dataSource}</small></div>`}).join("");
  if (!selected) return;
  const selectedAhead = drivers.find((d)=>d.position===selected.position-1), selectedBehind=drivers.find((d)=>d.position===selected.position+1);
  setText("driver-ahead-full", selectedAhead ? `${selectedAhead.name} · ${((selected.gapToFrontMs||0)/1000).toFixed(3)}s` : "—"); setText("driver-behind-full", selectedBehind ? `${selectedBehind.name} · ${((selectedBehind.gapToFrontMs||0)/1000).toFixed(3)}s` : "—");
  const legacyCar = { ...snapshot.car, speed:selected.speed, gear:selected.gear, rpm:selected.rpm, position:selected.position, currentLap:selected.currentLap, lastLapTimeMs:selected.lastLapTimeMs, bestLapTimeMs:selected.bestLapTimeMs, revLightsPercent:selected.revLightsPercent, fuelKg:selected.fuelKg, fuelRemainingLaps:selected.fuelRemainingLaps, ersEnergyMj:selected.ersPercent==null?null:selected.ersPercent*0.04, tyreCompound:selected.tyreCompound, tyreAgeLaps:selected.tyreAgeLaps, drs:selected.drs };
  renderDriverView({ car:legacyCar, tyres:{...selected.tyres}, damage:selected.damage, race:snapshot.race, nearby:{ahead:selectedAhead?{name:selectedAhead.name,gapMs:selected.gapToFrontMs}:null,behind:selectedBehind?{name:selectedBehind.name,gapMs:selectedBehind.gapToFrontMs}:null}, proximity:selected.player?snapshot.proximity:null, timing:{...snapshot.timing,currentLapTimeMs:selected.currentLapTimeMs,bestSectorsMs:selected.bestSectorsMs}, connection:snapshot.connection });
  setText("current-lap", selected.currentLap); setText("race-position", `P${selected.position}`); setText("last-time", formatTime(selected.lastLapTimeMs)); setText("best-time", formatTime(selected.bestLapTimeMs));
  setText("sector-1", formatTime(selected.sectorsMs[0])); setText("sector-2", formatTime(selected.sectorsMs[1])); setText("sector-3", formatTime(selected.sectorsMs[2])); selected.bestSectorsMs.forEach((value,index)=>setText(`best-sector-${index+1}`,`Melhor ${formatTime(value)}`)); setText("current-time",formatTime(selected.currentLapTimeMs));
  document.querySelector("#driver-lap-history").innerHTML = `<div class="data-row header"><span>VOLTA</span><span>STATUS</span><span>TEMPO</span><span>S1</span><span>S2</span><span>S3</span><span></span></div>` + selected.laps.map((lap)=>`<div class="data-row"><strong>${lap.lapNumber}</strong><span>${lap.valid?"Válida":"Inválida"}</span><span>${formatTime(lap.lapTimeMs)}</span><span>${formatTime(lap.sector1TimeMs)}</span><span>${formatTime(lap.sector2TimeMs)}</span><span>${formatTime(lap.sector3TimeMs)}</span><span></span></div>`).join("");
  setText("strategy-fuel",selected.fuelKg==null?"—":`${selected.fuelKg.toFixed(1)} kg`); setText("strategy-laps",selected.fuelRemainingLaps==null?"—":`${selected.fuelRemainingLaps.toFixed(1)} voltas`); setText("strategy-tyre-age",selected.tyreAgeLaps==null?"—":`${selected.tyreAgeLaps} voltas`);
  const remainingLaps = snapshot.race.totalLaps == null ? null : Math.max(0, snapshot.race.totalLaps - selected.currentLap);
  let recommendation = "Dados insuficientes para recomendar"; let confidence = "Confiança indisponível · nenhum valor privado é estimado";
  if (snapshot.race.rainForecast?.percentage >= 50) { recommendation = "Prepare a troca para pneus de chuva"; confidence = `Confiança média · ${snapshot.race.rainForecast.percentage}% em ${snapshot.race.rainForecast.minutes} min`; }
  else if (selected.tyreLifeRemainingLaps != null && remainingLaps != null && selected.tyreLifeRemainingLaps < remainingLaps) { recommendation = "Planeje uma parada: vida útil abaixo das voltas restantes"; confidence = `Confiança ${selected.dataSource === "direct" ? "alta" : "média"} · vida útil ${selected.tyreLifeRemainingLaps} voltas`; }
  else if (selected.fuelRemainingLaps != null && remainingLaps != null && selected.fuelRemainingLaps < remainingLaps) { recommendation = "Economize combustível"; confidence = `Confiança alta · déficit de ${(remainingLaps-selected.fuelRemainingLaps).toFixed(1)} voltas`; }
  else if (selected.dataSource === "direct" && remainingLaps != null) { recommendation = "Mantenha o plano atual"; confidence = "Confiança alta · combustível e pneus dentro da janela atual"; }
  setText("strategy-recommendation", recommendation); setText("strategy-confidence", confidence); setText("strategy-rain", snapshot.race.rainForecast ? `${snapshot.race.rainForecast.percentage}% em ${snapshot.race.rainForecast.minutes} min` : "Sem chuva prevista");
  fields.wheelGrid.innerHTML = `<div class="vehicle-visual">${carDiagram(selected,"temperature")}</div>` + wheels.map((name,index)=>`<article><span>${name}</span><strong>${selected.tyres.innerTemperaturesC?.[index]??"—"}°C</strong><dl><div><dt>Pressão</dt><dd>${selected.tyres.pressuresPsi?.[index]?.toFixed(1)??"—"} PSI</dd></div><div><dt>Desgaste</dt><dd>${selected.tyres.wearPercent?.[index]?.toFixed(1)??"—"}%</dd></div><div><dt>Dano</dt><dd>${selected.tyres.damagePercent?.[index]??"—"}%</dd></div></dl></article>`).join("");
  fields.damageGrid.innerHTML = `<div class="vehicle-visual">${carDiagram(selected,"damage")}</div>` + Object.entries({"Asa dianteira":selected.damage.frontWingPercent,"Asa traseira":selected.damage.rearWingPercent,"Assoalho":selected.damage.floorPercent,"Motor":selected.damage.enginePercent,"Câmbio":selected.damage.gearboxPercent}).map(([label,value])=>`<article><span>${label}</span><strong>${value==null?"—":value+"%"}</strong></article>`).join("");
  if (location.hash === "#global/classification") document.querySelector(".classification-table").innerHTML = `<div class="data-row header"><span>POS</span><span>PILOTO</span><span>VOLTA</span><span>SETORES</span><span>MELHOR</span><span>PNEU</span><span>LÍDER / INT.</span></div>` + drivers.map((d)=>`<div class="data-row ${d.carIndex===selectedCarIndex?"selected":""}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${d.name}</span><span>${d.currentLap}</span><span>S1 ${formatTime(d.sectorsMs[0])}<br>S2 ${formatTime(d.sectorsMs[1])}</span><span>${formatTime(d.bestLapTimeMs)}</span><span>${compoundLabels[d.tyreCompound]??"—"} · ${d.tyreAgeLaps??"—"}v</span><span>+${(d.gapToLeaderMs/1000).toFixed(3)} / +${(d.gapToFrontMs/1000).toFixed(3)}</span></div>`).join("");
  if (location.hash === "#driver/classification") { const nearbyDrivers=drivers.filter((d)=>Math.abs(d.position-selected.position)<=2).sort((a,b)=>a.position-b.position); document.querySelector(".classification-table").innerHTML=`<div class="data-row header"><span>POS</span><span>PILOTO</span><span>VOLTA</span><span>INTERVALO</span><span>PNEU</span><span>ERS</span><span>FONTE</span></div>`+nearbyDrivers.map((d)=>`<div class="data-row ${d.carIndex===selected.carIndex?"selected":""}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${d.name}</span><span>${d.currentLap}</span><span>${d.position===1?"LÍDER":"+"+(d.gapToFrontMs/1000).toFixed(3)}</span><span>${compoundLabels[d.tyreCompound]??"—"}</span><span>${d.ersPercent==null?"—":Math.round(d.ersPercent)+"%"}</span><small>${d.dataSource}</small></div>`).join(""); }
  if (location.hash === "#driver/report") renderReport((snapshot.report??[]).filter((entry)=>entry.involvedCars?.includes(selected.carIndex) || (["flag","safetyCar","weather","drs"].includes(entry.category))));
}

function renderSpecialized({ car, tyres, damage, race, classification, nearby, proximity, timing, report, connection }) {
  setText("current-lap", display(car.currentLap)); setText("race-position", car.position == null ? "—" : `P${car.position}`);
  setText("last-time", formatTime(car.lastLapTimeMs)); setText("best-time", formatTime(car.bestLapTimeMs));
  const delta = timing?.deltaMs;
  const deltaElement = document.querySelector('[data-field="live-delta"]');
  setText("live-delta", delta == null ? "Aguardando referência" : `${delta > 0 ? "+" : "−"}${(Math.abs(delta) / 1000).toFixed(3)}s`);
  deltaElement?.classList.toggle("positive", delta != null && delta > 0); deltaElement?.classList.toggle("negative", delta != null && delta <= 0);
  setText("reference-time", timing?.referenceLapTimeMs ? `Referência ${formatTime(timing.referenceLapTimeMs)}` : "Complete uma volta válida");
  setText("sector-1", formatTime(timing?.sector1TimeMs)); setText("sector-2", formatTime(timing?.sector2TimeMs)); setText("sector-3", formatTime(timing?.sector3TimeMs));
  setText("current-time", formatTime(timing?.currentLapTimeMs)); setText("lap-validity", timing?.lapValid === false ? "Volta inválida" : "Volta válida");
  (timing?.bestSectorsMs ?? []).forEach((value, index) => setText(`best-sector-${index + 1}`, `Melhor ${formatTime(value)}`));
  setText("strategy-fuel", car.fuelKg == null ? "—" : `${car.fuelKg.toFixed(1)} kg`);
  setText("strategy-laps", car.fuelRemainingLaps == null ? "—" : `${car.fuelRemainingLaps.toFixed(1)} voltas`);
  setText("strategy-tyre-age", car.tyreAgeLaps == null ? "—" : `${car.tyreAgeLaps} voltas`);
  setText("strategy-rain", race.rainForecast ? `${race.rainForecast.percentage}% em ${race.rainForecast.minutes} min` : "Sem chuva prevista");
  setText("class-position", car.position == null ? "—" : `P${car.position}`); setText("class-lap", display(car.currentLap));
  setText("ahead-driver", nearby?.ahead ? `${nearby.ahead.name} · +${(nearby.ahead.gapMs / 1000).toFixed(3)}s` : "—");
  setText("behind-driver", nearby?.behind ? `${nearby.behind.name} · +${(nearby.behind.gapMs / 1000).toFixed(3)}s` : "—");
  renderDriverView({ car, tyres, damage, race, nearby, proximity, timing, connection });
  const rows = (classification ?? []).map((entry) => {
    const row = document.createElement("div"); row.className = `player-row${entry.player ? " is-player" : ""}`;
    const values = [`P${entry.position}`, entry.name, entry.currentLap || "—", entry.position === 1 ? "LÍDER" : `+${(entry.gapToLeaderMs / 1000).toFixed(3)}`];
    values.forEach((value, index) => { const cell = document.createElement(index === 0 ? "strong" : "span"); cell.textContent = String(value); row.append(cell); });
    return row;
  });
  fields.classificationRows.replaceChildren(...rows);
  renderReport(report ?? []);
  fields.wheelGrid.innerHTML = wheels.map((name, index) => `<article><span>${name}</span><strong>${tyres.innerTemperaturesC?.[index] ?? "—"}°C</strong><dl><div><dt>Superfície</dt><dd>${tyres.surfaceTemperaturesC?.[index] ?? "—"}°C</dd></div><div><dt>Pressão</dt><dd>${tyres.pressuresPsi?.[index]?.toFixed(1) ?? "—"} PSI</dd></div><div><dt>Desgaste</dt><dd>${tyres.wearPercent?.[index]?.toFixed(1) ?? "—"}%</dd></div></dl></article>`).join("");
  const damages = { "Asa dianteira": damage.frontWingPercent, "Asa traseira": damage.rearWingPercent, "Assoalho": damage.floorPercent, "Motor": damage.enginePercent, "Câmbio": damage.gearboxPercent, "Falha DRS": damage.drsFault ? "SIM" : "Não", "Falha ERS": damage.ersFault ? "SIM" : "Não" };
  fields.damageGrid.innerHTML = Object.entries(damages).map(([label, value]) => `<article><span>${label}</span><strong>${typeof value === "number" ? `${value}%` : value ?? "—"}</strong></article>`).join("");
}

function renderDriverView({ car, tyres, damage, race, nearby, proximity, timing, connection }) {
  const shownSpeed = car.speed == null ? null : speedUnit === "mph" ? Math.round(car.speed * 0.621371) : car.speed;
  setText("driver-speed", display(shownSpeed)); setText("driver-speed-unit", speedUnit === "mph" ? "mph" : "km/h");
  setText("driver-gear", car.gear === 0 ? "N" : car.gear === -1 ? "R" : display(car.gear));
  setText("driver-rpm", car.rpm == null ? "—" : car.rpm.toLocaleString("pt-BR"));
  const revPercent = car.revLightsPercent ?? Math.min(100, ((car.rpm ?? 0) / (car.maxRpm || 15000)) * 100);
  document.querySelectorAll("#driver-shift-lights .shift-light").forEach((light, index) => light.classList.toggle("on", revPercent >= ((index + 1) / 15) * 100));
  setText("driver-position", car.position == null ? "—" : `P${car.position}`);
  setText("driver-nearby", nearby?.ahead ? `${nearby.ahead.name} à frente · ${(nearby.ahead.gapMs / 1000).toFixed(1)}s` : nearby?.behind ? `${nearby.behind.name} atrás · ${(nearby.behind.gapMs / 1000).toFixed(1)}s` : "Sem intervalos");
  setText("driver-lap", display(car.currentLap)); setText("driver-total-laps", `de ${display(race.totalLaps)}`);
  const delta = timing?.deltaMs; setText("driver-delta", delta == null ? "—" : `${delta > 0 ? "+" : "−"}${(Math.abs(delta) / 1000).toFixed(3)}`);
  setText("driver-lap-valid", timing?.lapValid === false ? "Volta inválida" : timing?.referenceLapTimeMs ? "vs. melhor volta" : "Sem referência");
  const deltaCard = document.querySelector(".driver-delta"); deltaCard?.classList.toggle("positive", delta != null && delta > 0); deltaCard?.classList.toggle("negative", delta != null && delta <= 0);
  setText("driver-fuel", car.fuelKg == null ? "—" : `${car.fuelKg.toFixed(1)} kg`); setText("driver-fuel-laps", car.fuelRemainingLaps == null ? "— voltas" : `${car.fuelRemainingLaps.toFixed(1)} voltas`);
  const ersPercent = car.ersEnergyMj == null ? null : Math.min(100, Math.max(0, car.ersEnergyMj / 4 * 100));
  setText("driver-ers-percent", ersPercent == null ? "—%" : `${Math.round(ersPercent)}%`); setText("driver-ers", car.ersEnergyMj == null ? "— MJ" : `${car.ersEnergyMj.toFixed(2)} MJ`);
  const ersBar = document.querySelector('[data-field="driver-ers-bar"]'); if (ersBar) ersBar.style.width = `${ersPercent ?? 0}%`;
  const averageWear = tyres.wearPercent?.reduce((sum, value) => sum + value, 0) / 4;
  setText("driver-tyres", compoundLabels[car.tyreCompound] ?? display(car.tyreCompound)); setText("driver-wear", Number.isFinite(averageWear) ? `Desgaste ${averageWear.toFixed(1)}% · ${display(car.tyreAgeLaps)} voltas` : "Desgaste —");

  let alert = { level: "clear", label: "PISTA LIVRE", text: "Tudo normal" };
  if (connection?.status !== "connected") alert = { level: "critical", label: "SEM TELEMETRIA", text: "Conexão interrompida" };
  else if (race.flag === 4) alert = { level: "critical", label: "BANDEIRA VERMELHA", text: "Reduza e siga as instruções do jogo" };
  else if (race.safetyCarStatus === 1) alert = { level: "warning", label: "SAFETY CAR", text: "Reduza e respeite o delta" };
  else if (race.safetyCarStatus === 2) alert = { level: "warning", label: "VIRTUAL SAFETY CAR", text: "Respeite o delta do VSC" };
  else if (race.flag === 3) alert = { level: "warning", label: "BANDEIRA AMARELA", text: "Perigo à frente · não ultrapasse" };
  else if (race.flag === 2) alert = { level: "blue", label: "BANDEIRA AZUL", text: "Deixe o carro mais rápido passar" };
  else if (proximity?.valid && proximity.left === "alongside" && proximity.right === "alongside") alert = { level: "critical", label: "TRÊS CARROS", text: "Carro nos dois lados" };
  else if (proximity?.valid && proximity.left === "alongside") alert = { level: "critical", label: "CARRO À ESQUERDA", text: "Mantenha sua linha" };
  else if (proximity?.valid && proximity.right === "alongside") alert = { level: "critical", label: "CARRO À DIREITA", text: "Mantenha sua linha" };
  else if (proximity?.valid && proximity.rapidApproach) alert = { level: "warning", label: "APROXIMAÇÃO RÁPIDA", text: `Carro ${proximity.rapidApproach.direction === "behind" ? "atrás" : "à frente"} · ${proximity.rapidApproach.distanceM.toFixed(1)} m` };
  else if (car.fuelRemainingLaps != null && car.fuelRemainingLaps < 2) alert = { level: "warning", label: "COMBUSTÍVEL BAIXO", text: `${car.fuelRemainingLaps.toFixed(1)} voltas restantes` };
  else if (timing?.lapValid === false) alert = { level: "warning", label: "VOLTA INVÁLIDA", text: "O tempo desta volta não será válido" };
  const banner = document.querySelector("#driver-alert"); if (banner) banner.className = `driver-alert ${alert.level}`;
  setText("driver-alert-label", alert.label); setText("driver-alert-text", alert.text);

  const aeroOpen = car.drs === true || car.activeAeroMode === 1;
  const aeroAvailable = car.drsAllowed === true || car.activeAeroAvailable === true;
  const distances = [car.drsActivationDistanceM, car.activeAeroActivationDistanceM].filter((value) => Number.isFinite(value) && value > 0);
  const aeroDistance = distances.length ? Math.min(...distances) : null;
  const aeroState = aeroOpen ? { name: "open", text: "ABERTO" } : aeroAvailable ? { name: "available", text: "PODE ABRIR" } : aeroDistance != null && aeroDistance <= 250 ? { name: "approaching", text: "ZONA PRÓXIMA" } : { name: "unavailable", text: "INDISPONÍVEL" };
  const aeroPanel = document.querySelector("#driver-aero"); if (aeroPanel) aeroPanel.className = `driver-aero ${aeroState.name}`;
  setText("driver-aero-label", car.activeAeroMode != null ? "ASA ATIVA" : "DRS"); setText("driver-aero-state", aeroState.text);
  setText("driver-aero-distance", aeroOpen ? "Sistema aerodinâmico aberto" : aeroAvailable ? "Acione quando for seguro" : aeroDistance != null ? `Ativação em ${aeroDistance} m` : "Fora da zona de ativação");

  const leftState = proximity?.valid ? proximity.left : "clear", rightState = proximity?.valid ? proximity.right : "clear";
  const leftRadar = document.querySelector('[data-field="radar-left"]'), rightRadar = document.querySelector('[data-field="radar-right"]');
  if (leftRadar) leftRadar.className = `radar-side left ${leftState}`; if (rightRadar) rightRadar.className = `radar-side right ${rightState}`;
  const radar = document.querySelector(".driver-radar"); radar?.classList.toggle("rapid", Boolean(proximity?.valid && proximity.rapidApproach));
  const occupied = leftState === "alongside" || rightState === "alongside" || leftState === "entering" || rightState === "entering";
  setText("radar-approach", !proximity?.valid ? "Sem dados" : proximity.rapidApproach ? `Rápido ${proximity.rapidApproach.direction === "behind" ? "atrás" : "à frente"}` : occupied ? "Carro ao lado" : leftState === "leaving" || rightState === "leaving" ? "Liberando" : "Livre");
}

function renderReport(entries) {
  const labels = { flag: "Bandeiras", safetyCar: "SC/VSC", collision: "Acidentes", warning: "Avisos", penalty: "Punições", driveThrough: "DVT", weather: "Clima", drs: "DRS", disqualification: "Bandeira preta" };
  fields.reportSummary.replaceChildren(...Object.entries(labels).map(([category, label]) => {
    const card = document.createElement("article"); const title = document.createElement("span"); const value = document.createElement("strong");
    title.textContent = label; value.textContent = String(entries.filter((entry) => entry.category === category).length); card.append(title, value); return card;
  }));
  if (!entries.length) { fields.raceReport.innerHTML = '<div class="empty-state"><strong>Nenhuma ocorrência registrada</strong><p>Eventos aparecerão aqui durante a sessão.</p></div>'; return; }
  fields.raceReport.replaceChildren(...entries.map((entry) => {
    const row = document.createElement("article"); row.className = `report-entry ${entry.severity}`;
    const time = document.createElement("time"); time.textContent = `${entry.lap ? `V${entry.lap}` : "Sessão"} · ${formatTime(Math.round(entry.sessionTime * 1000))}`;
    const content = document.createElement("div"), title = document.createElement("strong"), detail = document.createElement("p");
    title.textContent = entry.title; detail.textContent = entry.detail; content.append(title, detail); row.append(time, content); return row;
  }));
}

function connect() {
  const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  fields.wsStatus.textContent = "Conectando ao servidor…";
  socket.addEventListener("open", () => { retry = 0; fields.wsStatus.textContent = "WebSocket conectado"; });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === "telemetrySnapshot") render(message);
  });
  socket.addEventListener("close", () => {
    fields.wsStatus.textContent = "Servidor desconectado; reconectando…";
    fields.connection.className = "connection interrupted";
    fields.connection.innerHTML = "<span></span>Conexão interrompida";
    const delay = Math.min(10000, 500 * 2 ** retry++);
    setTimeout(connect, delay);
  });
}

connect();
fields.speedUnit.value = speedUnit;
fields.speedUnit.addEventListener("change", () => { speedUnit = fields.speedUnit.value; localStorage.setItem("speedUnit", speedUnit); if (currentSnapshot) render(currentSnapshot); });
document.querySelector("#driver-fullscreen")?.addEventListener("click", () => { const view = document.querySelector('[data-view="driver"]'); if (!document.fullscreenElement) view?.requestFullscreen?.(); else document.exitFullscreen?.(); });
document.querySelector("#capture-start")?.addEventListener("click", () => captureAction("start").catch((error) => alert(error.message)));
document.querySelector("#capture-stop")?.addEventListener("click", () => captureAction("stop").catch((error) => alert(error.message)));
document.querySelector("#driver-picker")?.addEventListener("change",(event)=>{selectedCarIndex=Number(event.target.value);localStorage.setItem("selectedCarIndex",String(selectedCarIndex));if(currentSnapshot)render(currentSnapshot);});
document.addEventListener("click",(event)=>{const row=event.target.closest?.("[data-driver]");if(!row)return;selectedCarIndex=Number(row.dataset.driver);localStorage.setItem("selectedCarIndex",String(selectedCarIndex));location.hash="#driver/hud";});
document.querySelector("#map-whole")?.addEventListener("click",()=>{mapMode="whole";localStorage.setItem("driverMapMode",mapMode);applyDriverMapMode();});
document.querySelector("#map-follow")?.addEventListener("click",()=>{mapMode="follow";localStorage.setItem("driverMapMode",mapMode);applyDriverMapMode();});
document.querySelector("#voice-toggle")?.addEventListener("click",()=>{ voiceEnabled=!voiceEnabled; localStorage.setItem("engineerVoiceEnabled",String(voiceEnabled)); updateVoiceUi(); if (voiceEnabled) enqueueEngineer({key:"voice-test",title:"Engenheiro ativado",text:"Rádio funcionando. Engenheiro ativado.",priority:2,cooldownMs:0,force:true}); else { window.speechSynthesis?.cancel(); engineerQueue.length=0; engineerSpeaking=false; } });
document.querySelector("#voice-test")?.addEventListener("click",()=>{ if (!voiceEnabled) { voiceEnabled=true; localStorage.setItem("engineerVoiceEnabled","true"); updateVoiceUi(); } enqueueEngineer({key:`test-${Date.now()}`,title:"Teste de rádio",text:"Teste de rádio. A comunicação está funcionando.",priority:3,cooldownMs:0,force:true}); });
document.querySelector("#voice-volume")?.addEventListener("input",(event)=>{voiceVolume=Number(event.target.value);localStorage.setItem("engineerVoiceVolume",String(voiceVolume));});
document.querySelector("#voice-files")?.addEventListener("change",(event)=>{preferVoiceFiles=event.target.checked;localStorage.setItem("engineerPreferFiles",String(preferVoiceFiles));});
document.querySelector("#voice-select")?.addEventListener("change",(event)=>localStorage.setItem("engineerVoice",event.target.value));
if (window.speechSynthesis) { speechSynthesis.addEventListener("voiceschanged",loadVoices); loadVoices(); }
document.querySelector("#voice-volume").value=String(voiceVolume); document.querySelector("#voice-files").checked=preferVoiceFiles; updateVoiceUi();
window.addEventListener("hashchange", route);
route();
