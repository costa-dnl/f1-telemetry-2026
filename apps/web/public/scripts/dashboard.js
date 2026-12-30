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
  mobileMinimap: document.querySelector("#mobile-minimap"), mobileKnownTrack: document.querySelector("#mobile-known-track"),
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
let preferVoiceFiles = localStorage.getItem("engineerPreferFiles") === "true";
const storedEngineerClientId = localStorage.getItem("engineerClientId") ?? "";
const engineerClientId = storedEngineerClientId.length >= 8 && storedEngineerClientId.length <= 100 ? storedEngineerClientId : `reader-${[...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
localStorage.setItem("engineerClientId", engineerClientId);
let engineerSocket = null, engineerState = null, engineerSpeaking = false, engineerCurrentId = null, engineerEpoch = null;
const engineerLocalDone = new Set();
const voiceFileKeys = { flag:"flag", safetyCar:"safety-car", collision:"collision", warning:"warning", penalty:"penalty", driveThrough:"drive-through", weather:"weather", drs:"drs", disqualification:"disqualification", blue:"blue-flag", yellow:"yellow-flag", red:"red-flag", fuel:"low-fuel", left:"car-left", right:"car-right", both:"three-wide", clear:"clear" };
const trackNames = { 0:"Melbourne",2:"Shanghai",3:"Bahrain",4:"Barcelona",5:"Mônaco",6:"Montreal",7:"Silverstone",9:"Hungaroring",10:"Spa-Francorchamps",11:"Monza",12:"Singapura",13:"Suzuka",14:"Abu Dhabi",15:"Austin",16:"Interlagos",17:"Áustria",18:"Sóchi",19:"México",20:"Baku",26:"Zandvoort",27:"Ímola",29:"Miami",30:"Las Vegas",31:"Losail",32:"Jeddah" };
const navigation = { global: [["overview","Visão geral"],["timing","Tempos"],["tyres","Pneus"],["classification","Classificação"],["report","Relatório"],["diagnostics","Diagnóstico"],["settings","Configurações"]], driver: [["hud","Piloto"],["timing","Tempos"],["tyres","Pneus"],["strategy","Estratégia"],["classification","Classificação"],["report","Relatório"],["damage","Danos"],["engineer","Engenheiro"]] };
const trackPoints = [];
let learnedSessionUid = null;
const trackCatalog = {
  0:{name:"Melbourne",url:"/tracks/melbourne.svg"},2:{name:"Shanghai",url:"/tracks/shanghai.svg"},3:{name:"Bahrain",url:"/tracks/bahrain.svg"},
  4:{name:"Barcelona",url:"/tracks/barcelona.svg"},5:{name:"Mônaco",url:"/tracks/monaco.svg"},6:{name:"Montreal",url:"/tracks/montreal.svg"},
  7:{name:"Silverstone",url:"/tracks/silverstone.svg",offset:0.93,reverse:false},9:{name:"Hungaroring",url:"/tracks/hungaroring.svg"},10:{name:"Spa-Francorchamps",url:"/tracks/spa.svg"},
  11:{name:"Monza",url:"/tracks/monza.svg"},12:{name:"Singapura",url:"/tracks/singapore.svg"},13:{name:"Suzuka",url:"/tracks/suzuka.svg"},
  14:{name:"Abu Dhabi",url:"/tracks/abu-dhabi.svg"},15:{name:"Austin",url:"/tracks/austin.svg"},16:{name:"Interlagos",url:"/tracks/interlagos.svg"},
  17:{name:"Áustria",url:"/tracks/austria.svg"},19:{name:"México",url:"/tracks/mexico.svg"},20:{name:"Baku",url:"/tracks/baku.svg"},
  26:{name:"Zandvoort",url:"/tracks/zandvoort.svg"},29:{name:"Miami",url:"/tracks/miami.svg"},30:{name:"Las Vegas",url:"/tracks/las-vegas.svg"},
  31:{name:"Losail",url:"/tracks/losail.svg"},32:{name:"Jeddah",url:"/tracks/jeddah.svg"}
};
for (const track of Object.values(trackCatalog)) { track.offset ??= 0; track.reverse ??= false; }
let loadedTrackId = null;
let knownTrackPath = null;
let trackLoadPromise = null;
const timingRowsState = new Map();
let timingRowsSession = null;
let mobilePage = "race";
let mobileSessionUid = null;
let mobilePreviousFlag = null;
let mobilePreviousSafetyCar = null;
let mobilePreviousDamage = null;
let mobileEventTimer = null;
let mobileDamageTimer = null;
let mobileDamageNotice = null;
let mobileEventActive = false;
let mobileLastSlowDownAt = 0;
const mobileEventQueue = [];
const wheels = ["Traseiro esquerdo", "Traseiro direito", "Dianteiro esquerdo", "Dianteiro direito"];
for (const id of ["#driver-shift-lights", "#global-shift-lights", "#mobile-shift-lights"]) document.querySelector(id)?.replaceChildren(...Array.from({ length: 15 }, (_, index) => { const light = document.createElement("i"); light.className = `shift-light ${index < 5 ? "green" : index < 10 ? "red" : "blue"}`; return light; }));

function setText(field, value) { const element = document.querySelector(`[data-field="${field}"]`); if (element) element.textContent = value; }
function escapeHtml(value) { return String(value??"").replace(/[&<>"']/g,(character)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"})[character]); }
function safeColour(value) { return /^#[0-9a-f]{6}$/i.test(value??"")?value:"#7c8490"; }
const teamColours = ["#27f4d2","#e80020","#3671c6","#64c4ff","#229971","#ff87bc","#6692ff","#b6babd","#ff8000","#52e252","#9c7cff","#f4b942"];
function carColour(car) { return car.colour || teamColours[Math.abs(car.teamId ?? car.carIndex ?? car.index ?? 0) % teamColours.length]; }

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
    fields.diagnosticGrid.innerHTML = Object.entries({ "Pacotes/s": data.packetsPerSecond, "Recebidos e graváveis": data.received, "Aplicados ao painel": data.accepted, "Válidos aguardando parser": data.unsupported, "Inválidos": data.invalid, "Fora de ordem no painel": data.outOfOrder, "Último tipo futuro": data.lastUnsupported ?? "—", "Último erro real": data.lastError ?? "Nenhum", "Origem": data.lastSource ?? "—" })
      .map(([label, value]) => `<article><span>${label}</span><strong>${escapeHtml(value)}</strong></article>`).join("");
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
  for (const car of cars) { const p = project(car); context.beginPath(); context.arc(p.x, p.y, car.player ? 9 : 6, 0, Math.PI * 2); context.fillStyle = car.player ? "#ffb000" : carColour(car); context.fill(); if (car.player) { context.strokeStyle = "#fff0b8"; context.lineWidth = 2; context.stroke(); } }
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
    for (const path of [base, trace]) { path.removeAttribute("style"); path.setAttribute("fill", "none"); path.setAttribute("stroke-linecap", "round"); path.setAttribute("stroke-linejoin", "round"); }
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
    const selected = car.carIndex === selectedCarIndex; circle.dataset.carIndex = String(car.carIndex); circle.dataset.player = String(Boolean(car.player)); circle.setAttribute("r", selected ? "9" : "6"); circle.setAttribute("class", selected ? "map-player" : "map-rival"); if (!selected) circle.style.fill = carColour(car); fields.knownTrack.append(circle);
  }
}

function syncDriverKnownMap() {
  if (!knownTrackPath) return;
  fields.driverKnownTrack.setAttribute("viewBox", fields.knownTrack.getAttribute("viewBox") || "0 0 500 500");
  fields.driverKnownTrack.dataset.fullViewBox = fields.driverKnownTrack.getAttribute("viewBox");
  fields.driverKnownTrack.replaceChildren(...[...fields.knownTrack.children].map((child) => child.cloneNode(true)));
  fields.driverKnownTrack.removeAttribute("hidden"); fields.driverMinimap.hidden = true;
  applyDriverMapMode();
  syncMobileKnownMap();
}

function syncMobileKnownMap() {
  if (!knownTrackPath || !fields.mobileKnownTrack) return;
  fields.mobileKnownTrack.setAttribute("viewBox", fields.knownTrack.getAttribute("viewBox") || "0 0 500 500");
  fields.mobileKnownTrack.replaceChildren(...[...fields.knownTrack.children].map((child) => child.cloneNode(true)));
  for (const marker of fields.mobileKnownTrack.querySelectorAll("circle")) {
    const player = marker.dataset.player === "true";
    marker.setAttribute("r", player ? "10" : "6"); marker.setAttribute("class", player ? "map-player" : "map-rival");
  }
  fields.mobileKnownTrack.removeAttribute("hidden"); fields.mobileMinimap.hidden = true;
}

function applyDriverMapMode() { const svg=fields.driverKnownTrack,canvas=fields.driverMinimap;if(mapMode==="follow"){const marker=svg.querySelector(".map-player");if(marker){const x=Number(marker.getAttribute("cx")),y=Number(marker.getAttribute("cy"));svg.setAttribute("viewBox",`${x-75} ${y-75} 150 150`);}canvas.style.transform="scale(1.8)";}else{if(svg.dataset.fullViewBox)svg.setAttribute("viewBox",svg.dataset.fullViewBox);canvas.style.transform="none";} }

function renderTrackMap(snapshot) {
  if (snapshot.session.uid !== learnedSessionUid) { trackPoints.length = 0; learnedSessionUid = snapshot.session.uid; }
  const known = trackCatalog[snapshot.race.trackId], colours = new Map((snapshot.classification ?? []).map((car) => [car.carIndex, car]));
  if (known) {
    fields.minimap.hidden = true; fields.knownTrack.removeAttribute("hidden"); fields.mapHint.hidden = false;
    ensureKnownTrack(snapshot.race.trackId).then((loaded) => { if (currentSnapshot?.race.trackId !== snapshot.race.trackId) return; if (loaded) { renderKnownPositions(snapshot); syncDriverKnownMap(); } else { fields.knownTrack.setAttribute("hidden", ""); fields.driverKnownTrack.setAttribute("hidden", ""); fields.minimap.hidden = false; fields.driverMinimap.hidden = false; renderMap((snapshot.map?.cars ?? []).map((car)=>({...car,...colours.get(car.index)}))); renderMap((snapshot.map?.cars ?? []).map((car)=>({...car,...colours.get(car.index),player:car.index===selectedCarIndex})), fields.driverMinimap, false); applyDriverMapMode(); } });
  } else {
    fields.knownTrack.setAttribute("hidden", ""); fields.driverKnownTrack.setAttribute("hidden", ""); fields.minimap.hidden = false; fields.driverMinimap.hidden = false; fields.mapHint.textContent = "Traçado aprendido pela telemetria"; renderMap((snapshot.map?.cars ?? []).map((car)=>({...car,...colours.get(car.index)}))); renderMap((snapshot.map?.cars ?? []).map((car)=>({...car,...colours.get(car.index),player:car.index===selectedCarIndex})), fields.driverMinimap, false); applyDriverMapMode();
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
  renderMobileCockpit(snapshot);
}

function updateVoiceUi() {
  const toggle = document.querySelector("#voice-toggle"); if (toggle) { toggle.textContent = voiceEnabled ? "Desativar áudio" : "Ativar áudio"; toggle.classList.toggle("enabled", voiceEnabled); }
  setText("voice-status", voiceEnabled ? "Engenheiro ativo" : "Engenheiro silenciado");
  setText("voice-detail", voiceEnabled ? "Avisos priorizados e com repetição controlada." : "Ative o áudio para receber avisos durante a corrida.");
}

function loadVoices() {
  const select = document.querySelector("#voice-select"); if (!select || !window.speechSynthesis) return;
  const saved = localStorage.getItem("engineerVoice") || "", voices = speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("pt"));
  select.innerHTML = '<option value="">Automática em português</option>' + voices.map((voice) => `<option value="${escapeHtml(voice.voiceURI)}">${escapeHtml(voice.name)} · ${escapeHtml(voice.lang)}</option>`).join(""); select.value = saved;
}

function speakFallback(message, done) {
  if (!("speechSynthesis" in window)) { done(false); return; }
  const utterance = new SpeechSynthesisUtterance(message.spokenText); const selectedVoice = document.querySelector("#voice-select")?.value;
  utterance.lang = "pt-BR"; utterance.volume = voiceVolume; utterance.rate = 1.05;
  utterance.voice = speechSynthesis.getVoices().find((voice)=>voice.voiceURI===selectedVoice) ?? speechSynthesis.getVoices().find((voice)=>voice.lang.toLowerCase().startsWith("pt")) ?? null;
  utterance.onend = ()=>done(true); utterance.onerror = ()=>done(false); speechSynthesis.speak(utterance);
}

function playEngineerQueue() {
  if (!voiceEnabled || engineerSpeaking || !engineerState?.pending?.length) return;
  const message = engineerState.pending.find((item)=>!engineerLocalDone.has(item.id)); if (!message) return;
  const epoch = engineerEpoch;
  engineerSpeaking = true; engineerCurrentId = message.id; setText("engineer-current", message.spokenText); sendEngineer({type:"engineerAck",messageId:message.id,outcome:"speaking"});
  const done = (success) => { engineerSpeaking = false; engineerCurrentId = null; if (epoch !== engineerEpoch) { playEngineerQueue(); return; } engineerLocalDone.add(message.id);sendEngineer({type:"engineerAck",messageId:message.id,outcome:success?"read":"playbackError"}); };
  const proximityKey=message.key?.startsWith("proximity-")?message.key.slice(10):null,flagKey=message.key?.startsWith("flag-")?message.key.slice(5):null;
  const fileKey = voiceFileKeys[proximityKey] || voiceFileKeys[flagKey] || voiceFileKeys[message.category] || voiceFileKeys[message.key];
  if (!preferVoiceFiles || !fileKey) { speakFallback(message, done); return; }
  const audio = new Audio(`/voice/pt-BR/${fileKey}.mp3`); audio.volume = voiceVolume; let failed = false;
  audio.addEventListener("ended", ()=>done(true), { once:true }); audio.addEventListener("error", ()=>{ if (failed) return; failed = true; speakFallback(message, done); }, { once:true });
  audio.play().catch(()=>{ if (failed) return; failed = true; speakFallback(message, done); });
}

function sendEngineer(command) { if (engineerSocket?.readyState===WebSocket.OPEN) engineerSocket.send(JSON.stringify({...command,clientId:engineerClientId})); }
function renderEngineerState(state) {
  if (engineerEpoch!==state.epoch) { engineerEpoch=state.epoch;engineerLocalDone.clear(); }
  engineerState=state;for(const message of state.messages??[])if(message.deliveries?.some((delivery)=>delivery.clientId===engineerClientId&&["read","error"].includes(delivery.status)))engineerLocalDone.add(message.id);
  const summary=state.summary??{};setText("engineer-count-pending",summary.pending??0);setText("engineer-count-read",summary.read??0);setText("engineer-count-discarded",summary.discarded??0);setText("engineer-count-expired",summary.expired??0);
  const queue=document.querySelector("#engineer-queue");if(queue)queue.innerHTML=state.pending?.length?state.pending.map((message,index)=>`<article class="engineer-message queue-item" style="--message-colour:${safeColour(message.colour)};--priority-colour:${safeColour(message.priorityColour)}"><strong class="queue-order">${index+1}</strong><div><span>P${message.priority} · ${escapeHtml(message.category)}</span><strong>${escapeHtml(message.spokenText)}</strong><small>${message.expiresAt?`expira em ${Math.max(0,Math.ceil((message.expiresAt-Date.now())/1000))}s`:"sem expiração"}</small></div><button type="button" data-engineer-remove="${message.id}">Remover</button></article>`).join(""):'<div class="empty-state"><strong>Fila vazia</strong><p>Nenhuma mensagem aguardando leitura neste dispositivo.</p></div>';
  const history=document.querySelector("#engineer-history"),statusLabels={pending:"Pendente",speaking:"Falando",read:"Lida",expired:"Expirada",superseded:"Substituída",deduplicated:"Deduplicada",removed:"Removida",error:"Erro"};if(history)history.innerHTML=state.messages?.length?state.messages.map((message)=>`<article class="engineer-message audit-item status-${message.status}" style="--message-colour:${safeColour(message.colour)};--priority-colour:${safeColour(message.priorityColour)}"><time>${new Date(message.createdAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit"})}</time><div><span>P${message.priority} · ${escapeHtml(message.category)} · ${escapeHtml(statusLabels[message.status]??message.status)}</span><strong>${escapeHtml(message.title)}</strong><p>Voz: “${escapeHtml(message.spokenText)}”${message.detail?` · ${escapeHtml(message.detail)}`:""}</p><small>${escapeHtml(message.reason??`${message.deliveries?.length??0} confirmação(ões)`)}</small></div></article>`).join(""):'<div class="empty-state"><strong>Histórico vazio</strong><p>Todas as decisões de leitura aparecerão aqui.</p></div>';
  if(!engineerSpeaking)setText("engineer-current",state.current?.spokenText??"Nenhuma mensagem");playEngineerQueue();
}

function selectedDriver(snapshot) { const selected=snapshot.drivers?.find((driver)=>driver.carIndex===selectedCarIndex)??snapshot.drivers?.find((driver)=>driver.player)??null;if(selected&&selectedCarIndex<0)selectedCarIndex=selected.carIndex;return selected; }
function sourceClass(driver) { return `source-${driver?.dataSource ?? "unavailable"}`; }
function sourceBadge(driver) { const sources={direct:["📡","Dado direto da telemetria"],estimated:["🧮","Valor estimado pelo painel"],unavailable:["🚫","Dado indisponível"]},[emoji,label]=sources[driver?.dataSource]??sources.unavailable;return `<span class="source-badge" role="img" aria-label="${label}" title="${label}">${emoji}</span>`; }
function tyreBadge(compound) { const tyres={7:["inter","Pneu intermediário"],8:["wet","Pneu de chuva"],16:["soft","Pneu macio"],17:["medium","Pneu médio"],18:["hard","Pneu duro"]},[kind,label]=tyres[compound]??["unknown","Composto indisponível"];return `<span class="tyre-badge ${kind}" role="img" aria-label="${label}" title="${label}"><i></i></span>`; }
function validTime(value) { return Number.isFinite(value) && value > 0; }
function formatSector(ms) { if (!validTime(ms)) return "--.---"; return `${Math.floor(ms/1000)}.${String(Math.round(ms%1000)).padStart(3,"0")}`; }
function deltaCell(value) { if (!Number.isFinite(value)) return `<strong class="delta-cell time-missing">—</strong>`;const sign=value>0?"+":value<0?"−":"±";return `<strong class="delta-cell ${value>0?"delta-loss":"delta-gain"}">${sign}${(Math.abs(value)/1000).toFixed(3)}</strong>`; }
function currentTimingColour(value, personalBest, sessionBest) { if (!validTime(value)) return "time-missing";if(validTime(sessionBest)&&value===sessionBest)return "time-session-best";if(validTime(personalBest)&&value===personalBest)return "time-personal-best";if(!validTime(personalBest)||value<personalBest||validTime(sessionBest)&&value<sessionBest)return "time-pending";return "time-slower"; }
function bestTimingColour(value, sessionBest) { return validTime(value)&&validTime(sessionBest)&&value===sessionBest?"time-session-best":"time-missing"; }
function timingCell(value, personalBest, sessionBest, sector=false, running=false) { const formatter=sector?formatSector:formatTime,bestClass=bestTimingColour(personalBest,sessionBest),currentClass=running?"time-running":currentTimingColour(value,personalBest,sessionBest);return `<span class="timing-cell"><strong class="${currentClass}">${validTime(value)?formatter(value):sector?"--.---":"—:—.---"}</strong><small class="${bestClass}">${validTime(personalBest)?formatter(personalBest):sector?"--.---":"—:—.---"}</small></span>`; }
function displayedTiming(driver, now) { const live={lapTimeMs:driver.currentLapTimeMs,sectors:[...driver.sectorsMs]},previous=timingRowsState.get(driver.carIndex);let hold=previous?.hold??null;if(previous&&driver.currentLap>previous.lapNumber){const completedLapNumber=driver.currentLap-1,completed=(driver.laps??[]).find((lap)=>lap.lapNumber===completedLapNumber);hold={until:now+7000,lapNumber:completedLapNumber,confirmed:Boolean(completed),values:{lapTimeMs:completed?.lapTimeMs||driver.lastLapTimeMs||previous.live.lapTimeMs,sectors:[completed?.sector1TimeMs||previous.live.sectors[0],completed?.sector2TimeMs||previous.live.sectors[1],completed?.sector3TimeMs||previous.live.sectors[2]]}};}if(hold&&!hold.confirmed){const completed=(driver.laps??[]).find((lap)=>lap.lapNumber===hold.lapNumber);if(completed){hold={...hold,confirmed:true,values:{lapTimeMs:completed.lapTimeMs,sectors:[completed.sector1TimeMs,completed.sector2TimeMs,completed.sector3TimeMs]}};}}if(hold&&now>=hold.until)hold=null;timingRowsState.set(driver.carIndex,{lapNumber:driver.currentLap,live,hold});return {values:hold?.values??live,held:Boolean(hold),confirmed:hold?.confirmed??false}; }
function sessionBests(drivers) { const minimum=(values)=>{const valid=values.filter(validTime);return valid.length?Math.min(...valid):null;};return {lap:minimum(drivers.map((driver)=>driver.bestLapTimeMs)),sectors:[0,1,2].map((index)=>minimum(drivers.map((driver)=>driver.bestSectorsMs[index])))}; }
function timingColumns(driver,bests,now) { const shown=displayedTiming(driver,now),values=shown.values,pendingResult=shown.held&&!shown.confirmed;return `${timingCell(values.lapTimeMs,driver.bestLapTimeMs,bests.lap,false,!shown.held||pendingResult)}${values.sectors.map((value,index)=>timingCell(value,driver.bestSectorsMs[index],bests.sectors[index],true,pendingResult||!shown.held&&index===driver.sector)).join("")}`; }
function carDiagram(driver, mode) {
  const tyre = (index) => mode === "temperature" ? driver?.tyres.innerTemperaturesC?.[index] : driver?.tyres.wearPercent?.[index];
  const color = (value, hot = false) => value == null ? "#343b45" : hot ? value > 110 ? "#ff4655" : value > 85 ? "#42e67d" : "#3492ff" : value > 60 ? "#ff4655" : value > 30 ? "#ffb000" : "#42e67d";
  const damage=driver?.damage??{},component=(value)=>mode==="damage"?color(value):"#3b444f";
  return `<svg class="car-schematic" viewBox="0 0 280 500" role="img" aria-label="Monoposto visto de cima com pneus, asas, assoalho, motor e câmbio"><path d="M54 35h172v15l-34 13-30 4-5 44-17 26-17-26-5-44-30-4-34-13z" fill="${component(damage.frontWingPercent)}" stroke="#aab2bc" stroke-width="3"/><path d="M124 45h32l9 76 30 35-19 72 15 98-25 69-11 31h-30l-11-31-25-69 15-98-19-72 30-35z" fill="${component(damage.floorPercent)}" stroke="#7d8792" stroke-width="3"/><path d="M126 67h28l6 73-20 29-20-29z" fill="#171c22" stroke="#8e98a4" stroke-width="2"/><ellipse cx="140" cy="185" rx="25" ry="42" fill="#12161b" stroke="#69737e" stroke-width="3"/><path d="M108 238h64l10 83-20 56h-44l-20-56z" fill="${component(damage.enginePercent)}" stroke="#9aa3ad" stroke-width="2"/><path d="M119 377h42l10 56-31 27-31-27z" fill="${component(damage.gearboxPercent)}" stroke="#929ca7" stroke-width="2"/><path d="M48 424h184v35l-45 9h-94l-45-9z" fill="${component(damage.rearWingPercent)}" stroke="#aab2bc" stroke-width="3"/><rect x="35" y="112" width="43" height="105" rx="12" fill="${color(tyre(2),mode === "temperature")}" stroke="#111" stroke-width="5"/><rect x="202" y="112" width="43" height="105" rx="12" fill="${color(tyre(3),mode === "temperature")}" stroke="#111" stroke-width="5"/><rect x="31" y="302" width="48" height="119" rx="13" fill="${color(tyre(0),mode === "temperature")}" stroke="#111" stroke-width="5"/><rect x="201" y="302" width="48" height="119" rx="13" fill="${color(tyre(1),mode === "temperature")}" stroke="#111" stroke-width="5"/><path d="M79 150h35M166 150h36M79 360h31M170 360h31" stroke="#8a949f" stroke-width="8"/><path d="M140 222v151" stroke="#151a20" stroke-width="7" stroke-dasharray="5 7"/></svg>`;
}

function mobileIsOpen() { return !document.querySelector("#mobile-cockpit")?.hidden; }

function setMobilePage(page) {
  if (!document.querySelector(`[data-mobile-page="${page}"]`)) return;
  mobilePage = page;
  document.querySelectorAll("[data-mobile-page]").forEach((panel) => { panel.hidden = panel.dataset.mobilePage !== page; panel.classList.toggle("active", panel.dataset.mobilePage === page); });
  document.querySelectorAll("[data-mobile-page-button]").forEach((button) => button.classList.toggle("active", button.dataset.mobilePageButton === page));
  if (page === "track" && currentSnapshot) requestAnimationFrame(() => renderMobileMap(currentSnapshot));
}

function renderMobileMap(snapshot) {
  if (!mobileIsOpen() || mobilePage !== "track") return;
  if (knownTrackPath) { syncMobileKnownMap(); return; }
  fields.mobileKnownTrack?.setAttribute("hidden", ""); fields.mobileMinimap.hidden = false;
  const colours = new Map((snapshot.classification ?? []).map((car) => [car.carIndex, car]));
  renderMap((snapshot.map?.cars ?? []).map((car) => ({ ...car, ...colours.get(car.index), player: Boolean(colours.get(car.index)?.player) })), fields.mobileMinimap, false);
}

function showNextMobileEvent() {
  if (mobileEventActive || !mobileIsOpen()) return;
  const event = mobileEventQueue.shift(); if (!event) return;
  const overlay = document.querySelector("#mobile-event-overlay"); if (!overlay) return;
  mobileEventActive = true; overlay.className = `mobile-event-overlay ${event.kind}`; overlay.hidden = false;
  setText("mobile-event-title", event.title); setText("mobile-event-detail", event.detail ?? "");
  clearTimeout(mobileEventTimer); mobileEventTimer = setTimeout(() => { overlay.hidden = true; mobileEventActive = false; showNextMobileEvent(); }, 3000);
}

function enqueueMobileEvent(event) {
  if (!mobileIsOpen()) return;
  const duplicate = mobileEventQueue.some((queued) => queued.key === event.key);
  if (!duplicate) { mobileEventQueue.push(event); mobileEventQueue.sort((a, b) => b.priority - a.priority); }
  showNextMobileEvent();
}

function mobileFlagState(race) {
  if (race.safetyCarStatus === 1) return { key: "sc", label: "SAFETY CAR", kind: "yellow", title: "SAFETY CAR", detail: "", priority: 100 };
  if (race.safetyCarStatus === 2) return { key: "vsc", label: "VIRTUAL SC", kind: "yellow", title: "VIRTUAL SAFETY CAR", detail: "", priority: 100 };
  return ({ 1: { key:"green",label:"BANDEIRA VERDE",kind:"green",title:"BANDEIRA VERDE",priority:70 }, 2: { key:"blue",label:"BANDEIRA AZUL",kind:"blue",title:"BANDEIRA AZUL",priority:80 }, 3: { key:"yellow",label:"BANDEIRA AMARELA",kind:"yellow",title:"BANDEIRA AMARELA",priority:90 }, 4: { key:"red",label:"BANDEIRA VERMELHA",kind:"red",title:"BANDEIRA VERMELHA",priority:100 } })[race.flag] ?? { key:"clear",label:"PISTA LIVRE",kind:"green",title:"PISTA LIVRE",priority:60 };
}

function detectMobileTransitions(snapshot) {
  const { race, damage, session } = snapshot;
  const damageValues = { "Asa dianteira":damage.frontWingPercent, "Asa traseira":damage.rearWingPercent, Assoalho:damage.floorPercent, Motor:damage.enginePercent, "Câmbio":damage.gearboxPercent, DRS:damage.drsFault ? 100 : 0, ERS:damage.ersFault ? 100 : 0 };
  if (mobileSessionUid !== session.uid) {
    mobileSessionUid = session.uid; mobilePreviousFlag = race.flag; mobilePreviousSafetyCar = race.safetyCarStatus; mobilePreviousDamage = damageValues; mobileLastSlowDownAt = 0;
    mobileEventQueue.length = 0; return;
  }
  const flagChanged = race.flag !== mobilePreviousFlag;
  const safetyChanged = race.safetyCarStatus !== mobilePreviousSafetyCar;
  if (safetyChanged) {
    const state = mobileFlagState(race);
    enqueueMobileEvent(state);
  } else if (flagChanged) enqueueMobileEvent(mobileFlagState(race));
  if (mobilePreviousDamage) {
    const increases = Object.entries(damageValues).map(([name, value]) => ({ name, value, increase: Number.isFinite(value) && Number.isFinite(mobilePreviousDamage[name]) ? value - mobilePreviousDamage[name] : 0 })).filter((item) => item.increase > 0).sort((a,b) => b.increase-a.increase);
    if (increases.length && mobileIsOpen()) {
      const returnPage = mobilePage; mobileDamageNotice = `${increases[0].name.toUpperCase()} · ${increases[0].value}%`; setMobilePage("car");
      clearTimeout(mobileDamageTimer); mobileDamageTimer = setTimeout(() => { mobileDamageNotice=null;if(mobileIsOpen()&&mobilePage==="car")setMobilePage(returnPage); }, 4000);
    }
  }
  mobilePreviousFlag = race.flag; mobilePreviousSafetyCar = race.safetyCarStatus; mobilePreviousDamage = damageValues;
}

function renderMobileCockpit(snapshot) {
  const { car, tyres, damage, race, connection, nearby, proximity, timing } = snapshot;
  detectMobileTransitions(snapshot);
  const shownSpeed = car.speed == null ? null : speedUnit === "mph" ? Math.round(car.speed * .621371) : car.speed;
  setText("mobile-speed", display(shownSpeed)); setText("mobile-speed-unit", speedUnit === "mph" ? "mph" : "km/h");
  setText("mobile-gear", car.gear === 0 ? "N" : car.gear === -1 ? "R" : display(car.gear));
  setText("mobile-position", car.position == null ? "—" : `P${car.position}`); setText("mobile-lap", `${display(car.currentLap)}/${display(race.totalLaps)}`);
  const nearestCandidates=[nearby?.ahead&&{name:nearby.ahead.name,gapMs:nearby.ahead.gapMs,direction:"ahead"},nearby?.behind&&{name:nearby.behind.name,gapMs:nearby.behind.gapMs,direction:"behind"}].filter(Boolean).sort((a,b)=>Math.abs(a.gapMs)-Math.abs(b.gapMs));const nearest=nearestCandidates[0],nearestField=document.querySelector('[data-field="mobile-nearest"]');if(nearestField){nearestField.className=nearest?.direction??"";nearestField.textContent=nearest?`${nearest.direction==="ahead"?"+":"−"}${(Math.abs(nearest.gapMs)/1000).toFixed(3)} ${nearest.name}`:"SEM INTERVALO";}
  const delta = timing?.deltaMs; setText("mobile-delta", delta == null ? "—" : `${delta > 0 ? "+" : "−"}${(Math.abs(delta)/1000).toFixed(3)}`);
  document.querySelector(".mobile-delta")?.classList.toggle("positive", delta != null && delta > 0); document.querySelector(".mobile-delta")?.classList.toggle("negative", delta != null && delta <= 0);
  setText("mobile-fuel", car.fuelKg == null ? "—" : `${car.fuelKg.toFixed(1)} kg`); setText("mobile-fuel-laps", car.fuelRemainingLaps == null ? "— voltas" : `${car.fuelRemainingLaps.toFixed(1)} voltas`);
  const ersPercent = car.ersEnergyMj == null ? null : Math.min(100, Math.max(0, car.ersEnergyMj / 4 * 100)); setText("mobile-ers", ersPercent == null ? "—%" : `${Math.round(ersPercent)}%`);
  const ersBar = document.querySelector('[data-field="mobile-ers-bar"]'); if (ersBar) ersBar.style.width = `${ersPercent ?? 0}%`;
  const averageWear = tyres.wearPercent?.reduce((sum,value)=>sum+value,0)/4; setText("mobile-tyre", compoundLabels[car.tyreCompound] ?? display(car.tyreCompound)); setText("mobile-wear", Number.isFinite(averageWear) ? `${averageWear.toFixed(0)}% · ${display(car.tyreAgeLaps)}v` : "—");
  const revPercent = car.revLightsPercent ?? Math.min(100, ((car.rpm ?? 0)/(car.maxRpm || 15000))*100); document.querySelectorAll("#mobile-shift-lights .shift-light").forEach((light,index)=>light.classList.toggle("on",revPercent>=((index+1)/15)*100));
  const leftState = proximity?.valid ? proximity.left : "clear", rightState = proximity?.valid ? proximity.right : "clear";
  const classifications=new Map((snapshot.classification??[]).map((entry)=>[entry.carIndex,entry])),contacts=document.querySelector("#mobile-radar-contacts");if(contacts)contacts.innerHTML=(proximity?.valid?proximity.contacts??[]:[]).map((contact)=>{const driver=classifications.get(contact.carIndex),x=Math.max(-44,Math.min(44,contact.lateralM/14*44)),y=Math.max(-44,Math.min(44,-contact.longitudinalM/40*44)),approaching=contact.closingSpeedMps>=8;return `<i class="mobile-radar-contact ${approaching?"closing":""}" style="--radar-x:${x}%;--radar-y:${y}%;--car-colour:${safeColour(driver?.colour??carColour(driver??{carIndex:contact.carIndex}))}" role="img" aria-label="${escapeHtml(driver?.name??`Carro ${contact.carIndex+1}`)}, ${contact.distanceM.toFixed(1)} metros"></i>`;}).join("");
  setText("mobile-radar-state", !proximity?.valid ? "SEM DADOS" : leftState === "alongside" && rightState === "alongside" ? "3 CARROS" : leftState === "alongside" ? "ESQUERDA" : rightState === "alongside" ? "DIREITA" : proximity.rapidApproach ? "APROXIMAÇÃO" : "LIVRE");
  const aeroOpen=car.drs===true||car.activeAeroMode===1,aeroAvailable=car.drsAllowed===true||car.activeAeroAvailable===true,distances=[car.drsActivationDistanceM,car.activeAeroActivationDistanceM].filter((value)=>Number.isFinite(value)&&value>0),aeroDistance=distances.length?Math.min(...distances):null;
  const aeroState=aeroOpen?{name:"open",text:"ABERTA"}:aeroAvailable?{name:"available",text:"ABRA"}:aeroDistance!=null&&aeroDistance<=250?{name:"approaching",text:`${Math.round(aeroDistance)} M`}:{name:"unavailable",text:"---"}; const aero=document.querySelector(".mobile-aero");if(aero)aero.className=`mobile-stat mobile-aero ${aeroState.name}`;setText("mobile-aero-label",car.activeAeroMode!=null?"ASA ATIVA":"DRS");setText("mobile-aero",aeroState.text);
  const flagState=mobileFlagState(race);setText("mobile-flag",flagState.label);const flag=document.querySelector(".mobile-persistent-flag");if(flag)flag.className=`mobile-persistent-flag ${flagState.kind}`;
  const vscTooFast=race.safetyCarStatus===2&&Number.isFinite(timing?.safetyCarDeltaMs)&&timing.safetyCarDeltaMs<0,now=snapshot.generatedAt??Date.now();if(vscTooFast&&mobileIsOpen()&&now-mobileLastSlowDownAt>=5000){mobileLastSlowDownAt=now;enqueueMobileEvent({key:`vsc-slow-${Math.floor(now/5000)}`,kind:"safety",title:"SLOW DOWN",detail:`${(timing.safetyCarDeltaMs/1000).toFixed(3)}`,priority:110});}
  setText("mobile-connection",connection.status==="connected"?`${connection.packetsPerSecond??0} PKT/S`:labels[connection.status]?.toUpperCase()??"SEM CONEXÃO");
  const playerDriver=snapshot.drivers?.find((driver)=>driver.player),diagramDriver=playerDriver??{tyres,damage};const diagram=document.querySelector("#mobile-car-diagram");if(diagram)diagram.innerHTML=carDiagram(diagramDriver,"damage");
  const maxDamage=Math.max(...Object.values(damage).filter(Number.isFinite));setText("mobile-damage-title",mobileDamageNotice??(Number.isFinite(maxDamage)&&maxDamage>0?`DANO MÁXIMO · ${maxDamage}%`:"SISTEMAS NORMAIS"));
  const tyreNames=["TE","TD","DE","DD"];const tyreGrid=document.querySelector("#mobile-tyre-grid");if(tyreGrid)tyreGrid.innerHTML=tyreNames.map((name,index)=>`<article><span>${name}</span><strong>${tyres.innerTemperaturesC?.[index]??"—"}°</strong><small>${tyres.wearPercent?.[index]?.toFixed(0)??"—"}%</small></article>`).join("");
  const damageGrid=document.querySelector("#mobile-damage-grid");if(damageGrid)damageGrid.innerHTML=[["ASA",damage.frontWingPercent],["PISO",damage.floorPercent],["MOTOR",damage.enginePercent],["CÂMBIO",damage.gearboxPercent]].map(([name,value])=>`<article><span>${name}</span><strong>${value==null?"—":`${value}%`}</strong></article>`).join("");
  setText("mobile-track-name",trackNames[race.trackId]??"PISTA");setText("mobile-session",sessionLabels[race.sessionType]??"SESSÃO");setText("mobile-ahead",nearby?.ahead?`${nearby.ahead.name} · ${(nearby.ahead.gapMs/1000).toFixed(1)}s`:"—");setText("mobile-behind",nearby?.behind?`${nearby.behind.name} · ${(nearby.behind.gapMs/1000).toFixed(1)}s`:"—");setText("mobile-weather",weatherLabels[race.weather]??"—");setText("mobile-strategy",playerDriver?.strategy?.recommendation??(car.fuelRemainingLaps!=null&&car.fuelRemainingLaps<2?"Combustível crítico":"Sem recomendação"));
  renderMobileMap(snapshot);
}

function renderModeViews(snapshot) {
  const drivers = snapshot.drivers ?? [], selected = selectedDriver(snapshot), picker = document.querySelector("#driver-picker");
  if (timingRowsSession !== snapshot.session.uid) { timingRowsState.clear(); timingRowsSession = snapshot.session.uid; }
  if (picker) { const signature = drivers.map((d) => `${d.carIndex}:${escapeHtml(d.name)}`).join("|"); if (picker.dataset.signature !== signature) { picker.dataset.signature = signature; picker.innerHTML = drivers.map((d) => `<option value="${d.carIndex}">${d.position}. ${escapeHtml(d.name)}${d.player ? " (Você)" : ""}</option>`).join(""); } picker.value = String(selected?.carIndex ?? selectedCarIndex); }
  setText("track-name", trackNames[snapshot.race.trackId] ?? (snapshot.race.trackId == null ? "—" : `Pista ${snapshot.race.trackId}`));
  setText("strip-session", sessionLabels[snapshot.race.sessionType] ?? (snapshot.race.sessionType==null?"—":`Tipo ${snapshot.race.sessionType}`)); setText("strip-lap", `${snapshot.car.currentLap ?? "—"}/${snapshot.race.totalLaps ?? "—"}`);
  setText("strip-weather", weatherLabels[snapshot.race.weather] ?? "—"); setText("strip-flag", flagLabels[snapshot.race.flag] ?? "—"); setText("strip-sc", safetyLabels[snapshot.race.safetyCarStatus] ?? "—");
  const leader = drivers.find((d) => d.position === 1), best = [...drivers].filter((d) => d.bestLapTimeMs).sort((a,b) => a.bestLapTimeMs-b.bestLapTimeMs)[0];
  setText("global-leader", leader?.name ?? "—"); setText("global-best-lap", formatTime(best?.bestLapTimeMs)); setText("global-best-driver", best?.name ?? "—"); setText("global-active", drivers.length); setText("global-events", snapshot.report?.length ?? 0);
  document.querySelector("#global-best").innerHTML = best ? `<div><span>Melhor volta da sessão</span><strong>${formatTime(best.bestLapTimeMs)}</strong></div><small>${escapeHtml(best.name)} · S1 ${formatTime(best.bestSectorsMs[0])} · S2 ${formatTime(best.bestSectorsMs[1])} · S3 ${formatTime(best.bestSectorsMs[2])}</small>` : `<div><strong>Aguardando voltas válidas</strong></div>`;
  const bests=sessionBests(drivers),now=Date.now();
  document.querySelector("#global-timing-rows").innerHTML = `<div class="data-row timing-table-row header"><span>POS</span><span>PILOTO</span><span>TEMPO</span><span>S1</span><span>S2</span><span>S3</span><span>DELTA</span><span>FONTE</span></div>` + drivers.map((d)=>`<div class="data-row timing-table-row ${sourceClass(d)}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${escapeHtml(d.name)}</span>${timingColumns(d,bests,now)}${deltaCell(d.deltaMs)}${sourceBadge(d)}</div>`).join("");
  document.querySelector("#global-tyre-rows").innerHTML = `<div class="data-row header"><span>POS</span><span>PILOTO</span><span>PNEU</span><span>IDADE</span><span>DESGASTE</span><span>VIDA EST.</span><span>FONTE</span></div>` + drivers.map((d)=>{const wear=d.tyres.wearPercent?.reduce((a,b)=>a+b,0)/4;const estimated=Number.isFinite(wear)&&wear>0?Math.max(0,Math.round((100-wear)/(wear/Math.max(1,d.tyreAgeLaps||1)))):null;const life=d.tyreLifeRemainingLaps??estimated;return `<div class="data-row ${sourceClass(d)}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${escapeHtml(d.name)}</span>${tyreBadge(d.tyreCompound)}<span>${d.tyreAgeLaps??"—"}v</span><span>${Number.isFinite(wear)?wear.toFixed(1)+"%":"—"}</span><span>${life==null?"—":life+"v"}</span>${sourceBadge(d)}</div>`}).join("");
  if (!selected) return;
  const selectedAhead = drivers.find((d)=>d.position===selected.position-1), selectedBehind=drivers.find((d)=>d.position===selected.position+1);
  setText("driver-ahead-full", selectedAhead ? `${selectedAhead.name} · ${((selected.gapToFrontMs||0)/1000).toFixed(3)}s` : "—"); setText("driver-behind-full", selectedBehind ? `${selectedBehind.name} · ${((selectedBehind.gapToFrontMs||0)/1000).toFixed(3)}s` : "—");
  const legacyCar = { ...snapshot.car, speed:selected.speed, gear:selected.gear, rpm:selected.rpm, position:selected.position, currentLap:selected.currentLap, lastLapTimeMs:selected.lastLapTimeMs, bestLapTimeMs:selected.bestLapTimeMs, revLightsPercent:selected.revLightsPercent, fuelKg:selected.fuelKg, fuelRemainingLaps:selected.fuelRemainingLaps, ersEnergyMj:selected.ersPercent==null?null:selected.ersPercent*0.04, tyreCompound:selected.tyreCompound, tyreAgeLaps:selected.tyreAgeLaps, drs:selected.drs };
  renderDriverView({ car:legacyCar, tyres:{...selected.tyres}, damage:selected.damage, race:snapshot.race, nearby:{ahead:selectedAhead?{name:selectedAhead.name,gapMs:selected.gapToFrontMs}:null,behind:selectedBehind?{name:selectedBehind.name,gapMs:selectedBehind.gapToFrontMs}:null}, proximity:selected.player?snapshot.proximity:null, timing:{...snapshot.timing,currentLapTimeMs:selected.currentLapTimeMs,bestSectorsMs:selected.bestSectorsMs}, connection:snapshot.connection });
  setText("current-lap", selected.currentLap); setText("race-position", `P${selected.position}`); setText("last-time", formatTime(selected.lastLapTimeMs)); setText("best-time", formatTime(selected.bestLapTimeMs));
  setText("sector-1", formatTime(selected.sectorsMs[0])); setText("sector-2", formatTime(selected.sectorsMs[1])); setText("sector-3", formatTime(selected.sectorsMs[2])); selected.bestSectorsMs.forEach((value,index)=>setText(`best-sector-${index+1}`,`Melhor ${formatTime(value)}`)); setText("current-time",formatTime(selected.currentLapTimeMs));
  const lapHistory = new Map((selected.laps ?? []).map((lap) => [lap.lapNumber, lap]));
  const positionHistory = new Map((selected.positionHistory ?? []).map((lap) => [lap.lapNumber, lap.position]));
  const lapNumbers = [...new Set([...lapHistory.keys(), ...positionHistory.keys()])].sort((a, b) => a - b);
  document.querySelector("#driver-lap-history").innerHTML = `<div class="data-row header"><span>VOLTA</span><span>STATUS</span><span>TEMPO</span><span>S1</span><span>S2</span><span>S3</span><span>POS</span></div>` + lapNumbers.map((lapNumber)=>{const lap=lapHistory.get(lapNumber),position=positionHistory.get(lapNumber);return `<div class="data-row"><strong>${lapNumber}</strong><span>${lap ? lap.valid?"Válida":"Inválida" : "—"}</span><span>${formatTime(lap?.lapTimeMs)}</span><span>${formatTime(lap?.sector1TimeMs)}</span><span>${formatTime(lap?.sector2TimeMs)}</span><span>${formatTime(lap?.sector3TimeMs)}</span><strong>${position ? `P${position}` : "—"}</strong></div>`;}).join("");
  const strategy=selected.strategy;
  setText("strategy-fuel",selected.fuelKg==null?"—":`${selected.fuelKg.toFixed(1)} kg`); setText("strategy-tyre-age",selected.tyreAgeLaps==null?"—":`${selected.tyreAgeLaps} voltas`);
  setText("strategy-consumption",strategy?.fuelConsumptionKgPerLap==null?"—":strategy.fuelConsumptionKgPerLap.toFixed(2));
  setText("strategy-required",strategy?.fuelRequiredKg==null?"—":`${strategy.fuelRequiredKg.toFixed(1)} kg`);
  setText("strategy-margin",strategy?.fuelMarginKg==null?"—":`${strategy.fuelMarginKg>=0?"+":"−"}${Math.abs(strategy.fuelMarginKg).toFixed(1)} kg`);
  setText("strategy-laps",strategy?.fuelAutonomyLaps==null?"—":`${strategy.fuelAutonomyLaps.toFixed(1)} voltas`);
  setText("strategy-wear-rate",strategy?.tyreWearPercentPerLap==null?"—":strategy.tyreWearPercentPerLap.toFixed(2));
  setText("strategy-tyre-life",strategy?.tyreLifeRemainingLaps==null?"—":`${strategy.tyreLifeRemainingLaps.toFixed(1)} voltas`);
  setText("strategy-pit-window",strategy?.pitWindow?strategy.pitWindow.opensInLaps===0?`Agora–${strategy.pitWindow.closesInLaps}v`:`Em ${strategy.pitWindow.opensInLaps}–${strategy.pitWindow.closesInLaps}v`:strategy?.tyreLifeRemainingLaps==null?"Aguardando":"Não necessária");
  setText("strategy-recommendation",strategy?.recommendation??"Dados privados indisponíveis para este piloto");
  const confidenceLabels={low:"baixa",medium:"média",high:"alta"};setText("strategy-confidence",strategy?`Confiança ${confidenceLabels[strategy.confidence]} · ${strategy.sampleCount} volta(s) · ${strategy.reason}`:"Fonte indisponível · valores privados não são estimados");
  setText("strategy-rain", snapshot.race.rainForecast ? `${snapshot.race.rainForecast.percentage}% em ${snapshot.race.rainForecast.minutes} min` : "Sem chuva prevista");
  fields.wheelGrid.innerHTML = `<div class="vehicle-visual">${carDiagram(selected,"temperature")}</div>` + wheels.map((name,index)=>`<article><span>${name}</span><strong>${selected.tyres.innerTemperaturesC?.[index]??"—"}°C</strong><dl><div><dt>Pressão</dt><dd>${selected.tyres.pressuresPsi?.[index]?.toFixed(1)??"—"} PSI</dd></div><div><dt>Desgaste</dt><dd>${selected.tyres.wearPercent?.[index]?.toFixed(1)??"—"}%</dd></div><div><dt>Dano</dt><dd>${selected.tyres.damagePercent?.[index]??"—"}%</dd></div></dl></article>`).join("");
  fields.damageGrid.innerHTML = `<div class="vehicle-visual">${carDiagram(selected,"damage")}</div>` + Object.entries({"Asa dianteira":selected.damage.frontWingPercent,"Asa traseira":selected.damage.rearWingPercent,"Assoalho":selected.damage.floorPercent,"Motor":selected.damage.enginePercent,"Câmbio":selected.damage.gearboxPercent}).map(([label,value])=>`<article><span>${label}</span><strong>${value==null?"—":value+"%"}</strong></article>`).join("");
  if (location.hash === "#global/classification") document.querySelector(".classification-table").innerHTML = `<div class="data-row classification-timing-row header"><span>POS</span><span>PILOTO</span><span>TEMPO</span><span>S1</span><span>S2</span><span>S3</span><span>DELTA</span><span>PNEU</span><span>LÍDER / INT.</span><span>FONTE</span></div>` + drivers.map((d)=>`<div class="data-row classification-timing-row ${d.carIndex===selectedCarIndex?"selected":""}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${escapeHtml(d.name)}</span>${timingColumns(d,bests,now)}${deltaCell(d.deltaMs)}${tyreBadge(d.tyreCompound)}<span>${d.position===1?"LÍDER":`+${(d.gapToLeaderMs/1000).toFixed(3)} / +${(d.gapToFrontMs/1000).toFixed(3)}`}</span>${sourceBadge(d)}</div>`).join("");
  if (location.hash === "#driver/classification") { const nearbyDrivers=drivers.filter((d)=>Math.abs(d.position-selected.position)<=2).sort((a,b)=>a.position-b.position); document.querySelector(".classification-table").innerHTML=`<div class="data-row driver-classification-row header"><span>POS</span><span>PILOTO</span><span>TEMPO</span><span>S1</span><span>S2</span><span>S3</span><span>DELTA</span><span>PNEU</span><span>INTERVALO</span><span>ERS</span><span>FONTE</span></div>`+nearbyDrivers.map((d)=>`<div class="data-row driver-classification-row ${d.carIndex===selected.carIndex?"selected":""}" data-driver="${d.carIndex}"><strong>P${d.position}</strong><span>${escapeHtml(d.name)}</span>${timingColumns(d,bests,now)}${deltaCell(d.deltaMs)}${tyreBadge(d.tyreCompound)}<span>${d.position===1?"LÍDER":"+"+(d.gapToFrontMs/1000).toFixed(3)}</span><span>${d.ersPercent==null?"—":Math.round(d.ersPercent)+"%"}</span>${sourceBadge(d)}</div>`).join(""); }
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
  engineerSocket = socket;
  fields.wsStatus.textContent = "Conectando ao servidor…";
  socket.addEventListener("open", () => { retry = 0; fields.wsStatus.textContent = "WebSocket conectado";sendEngineer({type:"engineerClientState",voiceEnabled}); });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === "telemetrySnapshot") render(message);
    if (message.type === "engineerState") renderEngineerState(message);
    if (message.type === "engineerMessage") renderEngineerState(message.state);
  });
  socket.addEventListener("close", () => {
    if (engineerSocket===socket) engineerSocket=null;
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
async function openMobileCockpit() {
  const cockpit=document.querySelector("#mobile-cockpit");if(!cockpit)return;cockpit.hidden=false;document.body.classList.add("mobile-cockpit-open");setMobilePage("race");if(currentSnapshot)renderMobileCockpit(currentSnapshot);
  try { if(!document.fullscreenElement)await cockpit.requestFullscreen?.(); } catch {}
  try { await screen.orientation?.lock?.("landscape"); } catch {}
}
async function closeMobileCockpit(exitFullscreen=true) {
  const cockpit=document.querySelector("#mobile-cockpit");if(!cockpit)return;cockpit.hidden=true;document.body.classList.remove("mobile-cockpit-open");mobileEventQueue.length=0;mobileEventActive=false;mobileDamageNotice=null;clearTimeout(mobileEventTimer);clearTimeout(mobileDamageTimer);document.querySelector("#mobile-event-overlay")?.setAttribute("hidden","");
  try { screen.orientation?.unlock?.(); } catch {}
  if(exitFullscreen&&document.fullscreenElement===cockpit)try{await document.exitFullscreen?.();}catch{}
}
document.querySelector("#driver-mobile-open")?.addEventListener("click",openMobileCockpit);
document.querySelector("#mobile-close")?.addEventListener("click",()=>closeMobileCockpit());
document.querySelector("#mobile-cockpit")?.addEventListener("click",(event)=>{const pageButton=event.target.closest?.("[data-mobile-page-button]");if(pageButton){clearTimeout(mobileDamageTimer);mobileDamageNotice=null;setMobilePage(pageButton.dataset.mobilePageButton);return;}if(event.target.closest?.("button,.mobile-hud-controls"))return;clearTimeout(mobileDamageTimer);mobileDamageNotice=null;const pages=["race","car","track"],next=pages[(pages.indexOf(mobilePage)+1)%pages.length];setMobilePage(next);});
let mobileTouchStart=null;document.querySelector("#mobile-cockpit")?.addEventListener("touchstart",(event)=>{const touch=event.touches[0];mobileTouchStart=touch?{x:touch.clientX,y:touch.clientY}:null;},{passive:true});document.querySelector("#mobile-cockpit")?.addEventListener("touchend",(event)=>{const touch=event.changedTouches[0];if(!touch||!mobileTouchStart)return;const dx=touch.clientX-mobileTouchStart.x,dy=touch.clientY-mobileTouchStart.y;mobileTouchStart=null;if(dy>80&&Math.abs(dy)>Math.abs(dx)){event.preventDefault();closeMobileCockpit();}},{passive:false});
document.addEventListener("fullscreenchange",()=>{const cockpit=document.querySelector("#mobile-cockpit");if(cockpit&&!cockpit.hidden&&!document.fullscreenElement)closeMobileCockpit(false);});
document.querySelector("#capture-start")?.addEventListener("click", () => captureAction("start").catch((error) => alert(error.message)));
document.querySelector("#capture-stop")?.addEventListener("click", () => captureAction("stop").catch((error) => alert(error.message)));
document.querySelector("#driver-picker")?.addEventListener("change",(event)=>{selectedCarIndex=Number(event.target.value);localStorage.setItem("selectedCarIndex",String(selectedCarIndex));if(currentSnapshot)render(currentSnapshot);});
document.addEventListener("click",(event)=>{const row=event.target.closest?.("[data-driver]");if(!row)return;selectedCarIndex=Number(row.dataset.driver);localStorage.setItem("selectedCarIndex",String(selectedCarIndex));location.hash="#driver/hud";});
document.querySelector("#map-whole")?.addEventListener("click",()=>{mapMode="whole";localStorage.setItem("driverMapMode",mapMode);applyDriverMapMode();});
document.querySelector("#map-follow")?.addEventListener("click",()=>{mapMode="follow";localStorage.setItem("driverMapMode",mapMode);applyDriverMapMode();});
document.querySelector("#voice-toggle")?.addEventListener("click",()=>{ voiceEnabled=!voiceEnabled; localStorage.setItem("engineerVoiceEnabled",String(voiceEnabled)); updateVoiceUi();sendEngineer({type:"engineerClientState",voiceEnabled}); });
document.querySelector("#voice-test")?.addEventListener("click",()=>{ if (!voiceEnabled) { voiceEnabled=true; localStorage.setItem("engineerVoiceEnabled","true"); updateVoiceUi();sendEngineer({type:"engineerClientState",voiceEnabled:true}); } sendEngineer({type:"engineerTest"}); });
document.querySelector("#engineer-clear")?.addEventListener("click",()=>sendEngineer({type:"engineerClearPending"}));
document.querySelector("#engineer-queue")?.addEventListener("click",(event)=>{const button=event.target.closest?.("[data-engineer-remove]");if(button)sendEngineer({type:"engineerRemove",messageId:Number(button.dataset.engineerRemove)});});
document.querySelector("#voice-volume")?.addEventListener("input",(event)=>{voiceVolume=Number(event.target.value);localStorage.setItem("engineerVoiceVolume",String(voiceVolume));});
document.querySelector("#voice-files")?.addEventListener("change",(event)=>{preferVoiceFiles=event.target.checked;localStorage.setItem("engineerPreferFiles",String(preferVoiceFiles));});
document.querySelector("#voice-select")?.addEventListener("change",(event)=>localStorage.setItem("engineerVoice",event.target.value));
if (window.speechSynthesis) { speechSynthesis.addEventListener("voiceschanged",loadVoices); loadVoices(); }
document.querySelector("#voice-volume").value=String(voiceVolume); document.querySelector("#voice-files").checked=preferVoiceFiles; updateVoiceUi();
window.addEventListener("hashchange", route);
route();
