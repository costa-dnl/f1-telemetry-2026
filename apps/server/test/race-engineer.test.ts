import { describe, expect, it } from "vitest";
import type { TelemetrySnapshot } from "../src/telemetry/state/telemetry-state-store.js";
import { RaceEngineer } from "../src/engineer/race-engineer.js";

function snapshot(flag = 0, proximity: "clear" | "left" | "right" | "both" = "clear"): TelemetrySnapshot {
  const left = proximity === "left" || proximity === "both" ? "alongside" : "clear";
  const right = proximity === "right" || proximity === "both" ? "alongside" : "clear";
  return { type:"telemetrySnapshot",schemaVersion:1,sequence:1,generatedAt:0,session:{uid:"session-1",timeSeconds:10},
    connection:{status:"connected",lastSeenAt:0,packetsPerSecond:60},car:{currentLap:3},
    race:{flag,safetyCarStatus:0},classification:[{carIndex:0,player:true}],drivers:[{carIndex:0,player:true,currentLap:3,strategy:null}],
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
});
