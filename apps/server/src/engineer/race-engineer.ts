import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { TelemetrySnapshot } from "../telemetry/state/telemetry-state-store.js";

export type EngineerStatus = "pending" | "speaking" | "read" | "expired" | "superseded" | "deduplicated" | "removed" | "error";
export type EngineerCategory = "proximity" | "flag" | "safetyCar" | "collision" | "warning" | "penalty" | "driveThrough" | "drs" | "weather" | "strategy" | "fuel" | "info";
export interface EngineerDelivery { clientId: string; status: "speaking" | "read" | "error"; updatedAt: number }
export interface EngineerMessage {
  id: number; sessionUid: string | null; createdAt: number; lap: number | null; category: EngineerCategory;
  title: string; detail: string; spokenText: string; priority: number; colour: string; key: string;
  priorityColour: string;
  expiresAt: number | null; playerCarIndex: number | null; status: EngineerStatus; reason: string | null;
  deliveries: EngineerDelivery[];
}
export interface EngineerState {
  type: "engineerState"; schemaVersion: 1; clientId: string | null; sequence: number;
  /** Muda quando os IDs das mensagens recomeçam (nova sessão ou reinício do servidor). */
  epoch: string;
  current: EngineerMessage | null; pending: EngineerMessage[]; messages: EngineerMessage[];
  summary: { pending: number; read: number; discarded: number; expired: number };
}
export type EngineerClientCommand =
  | { type: "engineerClientState"; clientId: string; voiceEnabled: boolean }
  | { type: "engineerAck"; clientId: string; messageId: number; outcome: "speaking" | "read" | "playbackError" }
  | { type: "engineerRemove"; clientId: string; messageId: number }
  | { type: "engineerClearPending"; clientId: string }
  | { type: "engineerTest"; clientId: string };

interface ClientState { connected: boolean; voiceEnabled: boolean; acknowledged: Set<number> }
interface Candidate { category: EngineerCategory; title: string; detail?: string; texts: string[]; priority: number; colour: string; key: string; family?: string; ttlMs?: number | null; cooldownMs?: number; force?: boolean }

export class RaceEngineer extends EventEmitter {
  private sessionUid: string | null = null;
  private playerCarIndex: number | null = null;
  private currentLap: number | null = null;
  private sequence = 0;
  private epoch = randomUUID();
  private messageSequence = 0;
  private pendingIds: number[] = [];
  private messages: EngineerMessage[] = [];
  private records = new Map<number, EngineerMessage>();
  private clients = new Map<string, ClientState>();
  private dismissals = new Map<number, string>();
  private families = new Map<number, string>();
  private cooldowns = new Map<string, number>();
  private variants = new Map<string, number>();
  private lastReportId = 0;
  private lastFlag: number | null = null;
  private lastSafetyCar: number | null = null;
  private lastProximity = "clear";
  private proximityInvalidSince: number | null = null;
  private lastStrategy = "none";

  constructor(private readonly now: () => number = Date.now) { super(); }

  update(snapshot: TelemetrySnapshot) {
    const at = this.now();
    if (this.sessionUid !== snapshot.session.uid) this.reset(snapshot.session.uid);
    this.playerCarIndex = snapshot.classification.find((car) => car.player)?.carIndex ?? null;
    this.currentLap = snapshot.drivers.find((driver) => driver.player)?.currentLap ?? snapshot.car.currentLap;
    let changed = this.expire(at);
    changed = this.processReports(snapshot, at) || changed;
    changed = this.processFlags(snapshot, at) || changed;
    changed = this.processSafetyCar(snapshot, at) || changed;
    changed = this.processProximity(snapshot, at) || changed;
    changed = this.processStrategy(snapshot, at) || changed;
    if (changed) this.changed();
  }

  connect(clientId: string) {
    const client = this.clients.get(clientId) ?? { connected: true, voiceEnabled: false, acknowledged: new Set<number>() };
    client.connected = true; this.clients.set(clientId, client); this.changed();
  }
  disconnect(clientId: string) { const client = this.clients.get(clientId); if (client) { client.connected = false; this.cleanupDelivered(); this.changed(); } }
  setClientState(clientId: string, voiceEnabled: boolean) { this.connect(clientId);this.clients.get(clientId)!.voiceEnabled=voiceEnabled;this.cleanupDelivered();this.changed(); }

  acknowledge(clientId: string, messageId: number, outcome: "speaking" | "read" | "playbackError") {
    const client = this.clients.get(clientId); const message = this.find(messageId); if (!client || !message) return;
    const status = outcome === "playbackError" ? "error" : outcome;
    const previous = message.deliveries.find((delivery) => delivery.clientId === clientId);
    if (previous) { previous.status = status; previous.updatedAt = this.now(); }
    else message.deliveries.push({ clientId, status, updatedAt: this.now() });
    if (status === "speaking" && message.status === "pending") message.status = "speaking";
    if (status !== "speaking") client.acknowledged.add(messageId);
    this.cleanupDelivered(); this.changed();
  }

  remove(messageId: number, clientId: string) { if (this.dismiss(messageId, clientId, `Removida manualmente por ${clientId}`)) this.changed(); }
  clear(clientId: string) { let changed=false;for(const id of [...this.pendingIds])changed=this.dismiss(id,clientId,`Fila limpa por ${clientId}`)||changed;if(changed)this.changed(); }
  test() { if (this.enqueue({ category:"info",title:"Teste de rádio",detail:"Mensagem criada pelo controle de teste.",texts:["Teste de rádio"],priority:30,colour:"#8b95a1",key:`test-${this.messageSequence+1}`,ttlMs:30_000,force:true },this.now())) this.changed(); }

  state(clientId: string | null): EngineerState {
    const client = clientId ? this.clients.get(clientId) : null;
    const pending = this.pendingIds.map((id) => this.find(id)).filter((message): message is EngineerMessage => Boolean(message) && !client?.acknowledged.has(message!.id));
    const current = pending.find((message) => message.deliveries.some((delivery) => delivery.clientId === clientId && delivery.status === "speaking")) ?? null;
    const discarded = this.messages.filter((message) => ["superseded","deduplicated","removed","error"].includes(message.status)).length;
    return { type:"engineerState",schemaVersion:1,clientId,sequence:this.sequence,epoch:this.epoch,current,pending:pending.map((message)=>this.copy(message)),messages:this.messages.map((message)=>this.copy(message)),
      summary:{ pending:pending.length,read:this.messages.filter((message)=>message.status==="read").length,discarded,expired:this.messages.filter((message)=>message.status==="expired").length } };
  }

  private processReports(snapshot: TelemetrySnapshot, at: number) {
    let changed=false;const reports=snapshot.report.filter((report)=>report.id>this.lastReportId).sort((a,b)=>a.id-b.id);
    for(const report of reports){this.lastReportId=Math.max(this.lastReportId,report.id);if(report.involvedCars?.length&&!report.involvedCars.includes(this.playerCarIndex??-1))continue;
      const map: Partial<Record<TelemetrySnapshot["report"][number]["category"], Candidate>> = {
        collision:{category:"collision",title:report.title,detail:report.detail,texts:["Contato","Acidente à frente"],priority:80,colour:"#ff4655",key:`report-${report.id}`,ttlMs:12_000,force:true},
        warning:{category:"warning",title:report.title,detail:report.detail,texts:["Aviso recebido"],priority:70,colour:"#ffb000",key:`report-${report.id}`,ttlMs:20_000,force:true},
        penalty:{category:"penalty",title:report.title,detail:report.detail,texts:["Punição recebida"],priority:80,colour:"#ff4655",key:`report-${report.id}`,ttlMs:30_000,force:true},
        disqualification:{category:"penalty",title:report.title,detail:report.detail,texts:["Desclassificado"],priority:80,colour:"#ff4655",key:`report-${report.id}`,ttlMs:30_000,force:true},
        driveThrough:{category:"driveThrough",title:report.title,detail:report.detail,texts:["Drive-through"],priority:70,colour:"#ff8a3d",key:`report-${report.id}`,ttlMs:30_000,force:true},
        drs:{category:"drs",title:report.title,detail:report.detail,texts:[report.title.includes("desativado")?"DRS desativado":"DRS liberado"],priority:70,colour:"#ffb000",key:`report-${report.id}`,ttlMs:15_000,force:true},
        weather:{category:"weather",title:report.title,detail:report.detail,texts:[report.title.includes("Chuva")?"Chuva chegando":"Condição da pista mudou"],priority:50,colour:"#3492ff",key:`report-${report.id}`,ttlMs:20_000,force:true}
      };const candidate=map[report.category];if(candidate)changed=this.enqueue(candidate,at)||changed;
    }return changed;
  }

  private processFlags(snapshot: TelemetrySnapshot, at: number) {
    const flag=snapshot.race.flag;if(flag===this.lastFlag)return false;const previous=this.lastFlag;this.lastFlag=flag;
    const previousKey=previous===2?"flag-blue":previous===3?"flag-yellow":previous===4?"flag-red":null;
    const changed=previousKey?this.supersede(previousKey,"Estado da bandeira alterado"):false;
    if(previous===3&&(flag===0||flag===1)){return this.enqueue({category:"flag",title:"Bandeira verde",texts:["Bandeira verde","Verde agora","Verde, verde","Pista normalizada"],priority:90,colour:"#39d353",key:"flag-green",family:"flag-yellow",ttlMs:8_000,force:true},at);}
    if(flag===3)return this.enqueue({category:"flag",title:"Bandeira amarela",texts:["Bandeira amarela","Amarela à frente"],priority:90,colour:"#ffd43b",key:"flag-yellow",family:"flag-yellow",ttlMs:15_000,force:true},at);
    if(flag===4)return this.enqueue({category:"flag",title:"Bandeira vermelha",texts:["Bandeira vermelha"],priority:90,colour:"#ff4655",key:"flag-red",family:"flag",ttlMs:30_000,force:true},at);
    if(flag===2)return this.enqueue({category:"flag",title:"Bandeira azul",texts:["Bandeira azul","Azul, azul"],priority:90,colour:"#3492ff",key:"flag-blue",family:"flag-blue",ttlMs:12_000,force:true},at);return changed;
  }

  private processSafetyCar(snapshot: TelemetrySnapshot, at: number) { const status=snapshot.race.safetyCarStatus;if(status===this.lastSafetyCar)return false;this.lastSafetyCar=status;const changed=this.supersede("safety-car","Estado do Safety Car alterado");if(status===1)return this.enqueue({category:"safetyCar",title:"Safety Car",texts:["Safety Car"],priority:90,colour:"#ffd43b",key:"safety-car",family:"safety-car",ttlMs:30_000,force:true},at)||changed;if(status===2)return this.enqueue({category:"safetyCar",title:"Virtual Safety Car",texts:["Virtual Safety Car"],priority:90,colour:"#ffd43b",key:"safety-car-virtual",family:"safety-car",ttlMs:30_000,force:true},at)||changed;return changed; }

  private processProximity(snapshot: TelemetrySnapshot, at: number) {
    const proximity=snapshot.proximity;
    if(!proximity.valid){this.proximityInvalidSince??=at;if(at-this.proximityInvalidSince>=4_000)this.lastProximity="clear";return false;}
    this.proximityInvalidSince=null;let state="clear";if(proximity.left==="alongside"&&proximity.right==="alongside")state="both";else if(proximity.left==="alongside")state="left";else if(proximity.right==="alongside")state="right";
    const transition=state!==this.lastProximity,reminder=state!=="clear"&&at-(this.cooldowns.get(`proximity-${state}`)??0)>=4_000;if(!transition&&!reminder)return false;const previous=this.lastProximity;this.lastProximity=state;this.supersede("proximity","Estado de proximidade alterado");
    if(state==="clear"&&previous!=="clear")return this.enqueue({category:"proximity",title:"Pista livre",texts:["Livre"],priority:95,colour:"#39d353",key:"proximity-clear",family:"proximity",ttlMs:4_000,force:true},at);
    const candidates={left:{title:"Carro à esquerda",texts:["Carro à esquerda","Ainda na esquerda","Cuidado à esquerda","Mantenha a direita"]},right:{title:"Carro à direita",texts:["Carro à direita","Ainda na direita","Cuidado à direita","Mantenha a esquerda"]},both:{title:"Três carros",texts:["Três carros","Carros dos dois lados","Mantenha sua linha"]}} as const;const candidate=candidates[state as keyof typeof candidates];return candidate?this.enqueue({category:"proximity",title:candidate.title,texts:[...candidate.texts],priority:100,colour:"#ff4655",key:`proximity-${state}`,family:"proximity",ttlMs:4_000,cooldownMs:3_000,force:transition},at):false;
  }

  private processStrategy(snapshot: TelemetrySnapshot, at: number) { const player=snapshot.drivers.find((driver)=>driver.player),strategy=player?.strategy;let state="none",candidate:Candidate|null=null;if(strategy?.pitWindow){const opens=strategy.pitWindow.opensInLaps;state=opens===0?"box-now":opens===1?"box-next":`box-${player!.currentLap+opens}`;const target=player!.currentLap+opens;candidate={category:"strategy",title:"Estratégia de box",detail:strategy.reason,texts:opens===0?["Box agora"]:opens===1?["Na próxima volta, box"]:[`Entre no box na volta ${target}`,`Box na volta ${target}`],priority:50,colour:"#ffb000",key:state,family:"strategy-box",ttlMs:30_000,force:true};}else if(strategy?.fuelMarginKg!=null&&strategy.fuelMarginKg<-.2){state="fuel-save";candidate={category:"fuel",title:"Economize combustível",detail:strategy.reason,texts:["Economize combustível","Poupe combustível"],priority:50,colour:"#ffb000",key:state,family:"strategy-fuel",ttlMs:30_000,cooldownMs:60_000};}else if(player?.fuelRemainingLaps!=null&&player.fuelRemainingLaps<2){state="fuel-low";candidate={category:"fuel",title:"Combustível baixo",texts:["Combustível baixo"],priority:50,colour:"#ffb000",key:state,family:"strategy-fuel",ttlMs:20_000,cooldownMs:45_000};}
    if(state===this.lastStrategy)return false;this.lastStrategy=state;let changed=this.supersede("strategy-box","Recomendação de box atualizada");changed=this.supersede("strategy-fuel","Recomendação de combustível atualizada")||changed;return candidate?this.enqueue(candidate,at)||changed:changed; }

  private enqueue(candidate: Candidate, at: number) { const previous=this.cooldowns.get(candidate.key)??0;if(!candidate.force&&at-previous<(candidate.cooldownMs??0)){this.audit(candidate,at,"deduplicated","Cooldown ativo");return true;}if(this.pendingIds.some((id)=>this.find(id)?.key===candidate.key)){this.audit(candidate,at,"deduplicated","Mensagem equivalente já está pendente");return true;}if(candidate.family)this.supersede(candidate.family,"Substituída por estado mais recente");this.cooldowns.set(candidate.key,at);const variant=this.variants.get(candidate.key)??0;this.variants.set(candidate.key,variant+1);const message=this.audit({...candidate,texts:[candidate.texts[variant%candidate.texts.length]]},at,"pending",null);if(candidate.family)this.families.set(message.id,candidate.family);this.pendingIds.push(message.id);this.sortPending();return true; }
  private audit(candidate:Candidate,at:number,status:EngineerStatus,reason:string|null){const priorityColour=candidate.priority>=100?"#ff4655":candidate.priority>=90?"#ffb000":candidate.priority>=70?"#ff8a3d":candidate.priority>=50?"#3492ff":"#8b95a1";const message:EngineerMessage={id:++this.messageSequence,sessionUid:this.sessionUid,createdAt:at,lap:this.currentLap,category:candidate.category,title:candidate.title,detail:candidate.detail??"",spokenText:candidate.texts[0],priority:candidate.priority,colour:candidate.colour,priorityColour,key:candidate.key,expiresAt:candidate.ttlMs===null?null:at+(candidate.ttlMs??15_000),playerCarIndex:this.playerCarIndex,status,reason,deliveries:[]};this.records.set(message.id,message);this.messages.unshift(message);if(this.messages.length>200){const removed=this.messages.pop()!;if(!this.pendingIds.includes(removed.id))this.records.delete(removed.id);}return message;}
  private supersede(family:string,reason:string){let changed=false;for(const id of [...this.pendingIds]){const message=this.find(id);if(message&&(this.families.get(id)===family||message.key.startsWith(family)))changed=this.terminate(id,"superseded",reason)||changed;}return changed;}
  private expire(at:number){let changed=false;for(const id of [...this.pendingIds]){const message=this.find(id);if(message?.expiresAt!=null&&message.expiresAt<=at)changed=this.terminate(id,"expired","Validade encerrada antes da leitura")||changed;}return changed;}
  private dismiss(id:number,clientId:string,reason:string){
    if(!this.pendingIds.includes(id))return false;const client=this.clients.get(clientId);
    if(client?.acknowledged.has(id))return false;client?.acknowledged.add(id);this.dismissals.set(id,reason);
    const waiting=[...this.clients.entries()].some(([otherId,other])=>otherId!==clientId&&other.connected&&other.voiceEnabled&&!other.acknowledged.has(id));
    if(waiting)return true;
    return this.find(id)?.deliveries.some((delivery)=>delivery.status==="read")?this.terminate(id,"read",null):this.terminate(id,"removed",reason);
  }
  private terminate(id:number,status:EngineerStatus,reason:string|null){const index=this.pendingIds.indexOf(id);if(index<0)return false;this.pendingIds.splice(index,1);this.dismissals.delete(id);this.families.delete(id);const message=this.find(id);if(message){message.status=status;message.reason=reason;if(!this.messages.includes(message))this.records.delete(id);}return true;}
  private cleanupDelivered(){const active=[...this.clients.entries()].filter(([,client])=>client.connected&&client.voiceEnabled);if(!active.length)return;for(const id of [...this.pendingIds])if(active.every(([,client])=>client.acknowledged.has(id))){const dismissed=this.dismissals.get(id);if(this.find(id)?.deliveries.some((delivery)=>delivery.status==="read"))this.terminate(id,"read",null);else if(dismissed)this.terminate(id,"removed",dismissed);else this.terminate(id,"error","Falha de reprodução em todos os leitores ativos");}}
  private sortPending(){this.pendingIds.sort((a,b)=>{const left=this.find(a)!,right=this.find(b)!;return right.priority-left.priority||left.createdAt-right.createdAt||left.id-right.id;});}
  private find(id:number){return this.records.get(id);}
  private copy(message:EngineerMessage):EngineerMessage{return {...message,deliveries:message.deliveries.map((delivery)=>({...delivery}))};}
  private changed(){this.sequence++;this.emit("changed");}
  private reset(uid:string|null){this.sessionUid=uid;this.epoch=randomUUID();this.sequence++;this.messageSequence=0;this.pendingIds=[];this.messages=[];this.records.clear();this.dismissals.clear();this.families.clear();this.cooldowns.clear();this.variants.clear();this.lastReportId=0;this.lastFlag=null;this.lastSafetyCar=null;this.lastProximity="clear";this.proximityInvalidSince=null;this.lastStrategy="none";for(const client of this.clients.values())client.acknowledged.clear();}
}
