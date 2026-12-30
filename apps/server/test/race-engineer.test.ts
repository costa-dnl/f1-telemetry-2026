import { describe, expect, it } from "vitest";
import type { TelemetrySnapshot } from "../src/telemetry/state/telemetry-state-store.js";
import { RaceEngineer } from "../src/engineer/race-engineer.js";

function snapshot(flag = 0, proximity: "clear" | "left" | "right" | "both" = "clear", safetyCarStatus = 0): TelemetrySnapshot {
  const left = proximity === "left" || proximity === "both" ? "alongside" : "clear";
  const right = proximity === "right" || proximity === "both" ? "alongside" : "clear";
  return { type:"telemetrySnapshot",schemaVersion:1,sequence:1,generatedAt:0,session:{uid:"session-1",timeSeconds:10},
    connection:{status:"connected",lastSeenAt:0,packetsPerSecond:60},car:{currentLap:3},
    race:{flag,safetyCarStatus},classification:[{carIndex:0,player:true}],drivers:[{carIndex:0,player:true,currentLap:3,strategy:null}],
    proximity:{valid:true,left,right,rapidApproach:null,updatedAt:0},report:[] } as unknown as TelemetrySnapshot;
}

describe("RaceEngineer", () => {
  it("orders pending messages by priority without removing the current local item", () => {
    let now=1000;const engineer=new RaceEngineer(()=>now);engineer.update(snapshot());engineer.test();
    now=1100;engineer.update(snapshot(0,"right"));
    expect(engineer.state(null).pending.map((message)=>message.priority)).toEqual([100,30]);
  });

  it("keeps independent playback cursors for two readers", () => {
    const engineer=new RaceEngineer(()=>1000);engineer.update(snapshot());engineer.setClientState("client-one",true);engineer.setClientState("client-two",true);engineer.test();
    const id=engineer.state("client-one").pending[0].id;engineer.acknowledge("client-one",id,"read");
    expect(engineer.state("client-one").pending).toHaveLength(0);expect(engineer.state("client-two").pending).toHaveLength(1);
    engineer.acknowledge("client-two",id,"read");expect(engineer.state(null).pending).toHaveLength(0);expect(engineer.state(null).messages[0].status).toBe("read");
  });

  it("supersedes an unread yellow flag with a green message", () => {
    let now=1000;const engineer=new RaceEngineer(()=>now);engineer.update(snapshot(3));now=1100;engineer.update(snapshot(1));
    expect(engineer.state(null).pending.map((message)=>message.title)).toEqual(["Bandeira verde"]);
    expect(engineer.state(null).messages.find((message)=>message.title==="Bandeira amarela")?.status).toBe("superseded");
  });

  it("expires stale pending messages but preserves their audit entry", () => {
    let now=1000;const engineer=new RaceEngineer(()=>now);engineer.update(snapshot());engineer.test();now=32_000;engineer.update(snapshot());
    expect(engineer.state(null).pending).toHaveLength(0);expect(engineer.state(null).messages[0]).toMatchObject({status:"expired",reason:"Validade encerrada antes da leitura"});
  });

  it("removes pending messages without rewriting an in-progress delivery", () => {
    const engineer=new RaceEngineer(()=>1000);engineer.update(snapshot());engineer.setClientState("client-one",true);engineer.test();
    const id=engineer.state("client-one").pending[0].id;engineer.acknowledge("client-one",id,"speaking");engineer.remove(id,"client-one");
    expect(engineer.state("client-one").pending).toHaveLength(0);expect(engineer.state(null).messages[0]).toMatchObject({status:"removed",deliveries:[{clientId:"client-one",status:"speaking"}]});
    engineer.acknowledge("client-one",id,"read");expect(engineer.state(null).messages[0].status).toBe("removed");
  });

  it("clears every pending item while retaining the audit records", () => {
    const engineer=new RaceEngineer(()=>1000);engineer.update(snapshot());engineer.test();engineer.test();engineer.clear("client-one");
    expect(engineer.state(null).pending).toHaveLength(0);expect(engineer.state(null).messages).toHaveLength(2);
    expect(engineer.state(null).messages.every((message)=>message.status==="removed")).toBe(true);
  });

  it("keeps a message pending for other readers when one reader removes it", () => {
    const engineer=new RaceEngineer(()=>1000);engineer.update(snapshot());engineer.setClientState("client-one",true);engineer.setClientState("client-two",true);engineer.test();
    const id=engineer.state("client-one").pending[0].id;engineer.remove(id,"client-one");
    expect(engineer.state("client-one").pending).toHaveLength(0);expect(engineer.state("client-two").pending).toHaveLength(1);
    engineer.acknowledge("client-two",id,"read");expect(engineer.state(null).pending).toHaveLength(0);expect(engineer.state(null).messages[0].status).toBe("read");
  });

  it("clears only the requesting reader's queue and ends the message when every reader removed it", () => {
    const engineer=new RaceEngineer(()=>1000);engineer.update(snapshot());engineer.setClientState("client-one",true);engineer.setClientState("client-two",true);engineer.test();engineer.test();
    engineer.clear("client-one");expect(engineer.state("client-one").pending).toHaveLength(0);expect(engineer.state("client-two").pending).toHaveLength(2);
    engineer.clear("client-two");expect(engineer.state(null).pending).toHaveLength(0);expect(engineer.state(null).messages.every((message)=>message.status==="removed")).toBe(true);
  });

  it.each([[0,[]],[1,["Safety Car"]]])("supersedes a pending virtual safety car when the status becomes %i", (status,titles) => {
    let now=1000;const engineer=new RaceEngineer(()=>now);engineer.update(snapshot());now=1100;engineer.update(snapshot(0,"clear",2));
    expect(engineer.state(null).pending.map((message)=>message.title)).toEqual(["Virtual Safety Car"]);
    now=1200;engineer.update(snapshot(0,"clear",status as number));expect(engineer.state(null).pending.map((message)=>message.title)).toEqual(titles);
  });

  it.each([
    ["Estratégia de box",{fuelRemainingLaps:20,strategy:{pitWindow:{opensInLaps:0},reason:"Pneus",fuelMarginKg:null}}],
    ["Economize combustível",{fuelRemainingLaps:20,strategy:{pitWindow:null,reason:"Consumo",fuelMarginKg:-1}}]
  ])("supersedes the pending recommendation %s when it no longer applies", (title,driver) => {
    let now=1000_000;const engineer=new RaceEngineer(()=>now);const active=snapshot();Object.assign(active.drivers[0],driver);engineer.update(active);
    expect(engineer.state(null).pending.map((message)=>message.title)).toEqual([title]);
    now+=100;engineer.update(snapshot());expect(engineer.state(null).pending).toHaveLength(0);expect(engineer.state(null).messages[0].status).toBe("superseded");
  });

  it("announces the track is clear only after a valid sample", () => {
    let now=1000_000;const engineer=new RaceEngineer(()=>now);const stale=snapshot();stale.proximity.valid=false;
    engineer.update(snapshot(0,"left"));now+=600;engineer.update(stale);
    expect(engineer.state(null).messages.map((message)=>message.title)).toEqual(["Carro à esquerda"]);
    now+=100;engineer.update(snapshot());expect(engineer.state(null).pending.map((message)=>message.title)).toEqual(["Pista livre"]);
  });

  it("forgets an old occupied state after a long proximity outage", () => {
    let now=1000_000;const engineer=new RaceEngineer(()=>now);const stale=snapshot();stale.proximity.valid=false;
    engineer.update(snapshot(0,"left"));now+=600;engineer.update(stale);now+=4_000;engineer.update(stale);now+=100;engineer.update(snapshot());
    expect(engineer.state(null).messages.map((message)=>message.title)).toEqual(["Carro à esquerda"]);
  });

  it.each([[4,0,[]],[4,1,[]],[2,0,[]],[2,1,[]],[4,2,["Bandeira azul"]],[3,0,["Bandeira verde"]]])("supersedes flag %i when it changes to %i", (from,to,titles) => {
    let now=1000_000;const engineer=new RaceEngineer(()=>now);engineer.update(snapshot(from as number));expect(engineer.state(null).pending).toHaveLength(1);
    now+=100;engineer.update(snapshot(to as number));expect(engineer.state(null).pending.map((message)=>message.title)).toEqual(titles);
  });

  it("keeps the green message when the flag goes back to none", () => {
    let now=1000_000;const engineer=new RaceEngineer(()=>now);engineer.update(snapshot(3));now+=100;engineer.update(snapshot(1));now+=100;engineer.update(snapshot(0));
    expect(engineer.state(null).pending.map((message)=>message.title)).toEqual(["Bandeira verde"]);
  });

  it("changes the epoch whenever message ids restart", () => {
    const engineer=new RaceEngineer(()=>1000);engineer.update(snapshot());const first=engineer.state(null).epoch;engineer.test();
    expect(engineer.state(null).epoch).toBe(first);
    const next=snapshot();next.session.uid="session-2";engineer.update(next);expect(engineer.state(null).epoch).not.toBe(first);
    expect(new RaceEngineer(()=>1000).state(null).epoch).not.toBe(engineer.state(null).epoch);
  });
});
