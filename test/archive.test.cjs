"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { calculate, append, madridMonth } = require("../lib/champions.cjs");
const { monthRange, updateArchive, fetchSnapshot } = require("../scripts/archive.cjs");
const config = { databaseUrl: "https://example.invalid", firstMonth: "202611", countries: ["HR","ES"] };
function snapshot(month="202611") {
    return { Month: month, Countries: config.countries, Results: config.countries.flatMap(Country =>
        ["bela","bela2v2","bela3"].map(Category => ({ Country, Category, Data: null, Error: null }))) };
}
const now = new Date("2026-12-01T04:00:00Z");
test("Madrid month and December/January rollover", () => {
    assert.equal(madridMonth(new Date("2026-11-30T23:15:00Z")),"202612");
    assert.equal(madridMonth(new Date("2026-12-31T23:15:00Z")),"202701");
    assert.deepEqual(monthRange("202611","202702"),["202611","202612","202701"]);
    assert.deepEqual(monthRange("202612","202612"),[]);
});
test("closed months only; never crown a current/future month", () => {
    assert.throws(() => calculate(snapshot("202612"),now),/completed/);
    assert.throws(() => calculate(snapshot("202701"),now),/completed/);
});
test("combine a player's three modes once; keep identical nicknames separate by UID", () => {
    const data=snapshot();
    data.Results[0].Data={a:{name:"SAME",country:"HR",score:100,updatedAt:1}};
    data.Results[1].Data={a:{name:"UPDATED",country:"HR",score:60,updatedAt:3}};
    data.Results[3].Data={b:{name:"SAME",country:"ES",score:150,updatedAt:2}};
    const result=calculate(data,now);
    assert.equal(result.players.length,2);assert.equal(result.entry.player.name,"UPDATED");
    assert.equal(result.entry.player.score,160);assert.deepEqual(result.countryScores,{HR:160,ES:150});
});
test("country ties preserve every winner; ROW supported", () => {
    const data=snapshot();
    data.Results[0].Data={a:{name:"A",country:"HR",score:100,updatedAt:1}};
    data.Results[3].Data={b:{name:"B",country:"ES",score:100,updatedAt:2}};
    assert.deepEqual(calculate(data,now).entry.countries,["ES","HR"]);
    data.Results[3].Data.b.country="ROW";data.Results[3].Data.b.score=101;
    assert.deepEqual(calculate(data,now).entry.countries,["ROW"]);
});
test("empty months are frozen as empty, not invented champions", () => {
    const result=calculate(snapshot(),now);assert.equal(result.entry.empty,true);assert.equal(result.entry.player,null);
});
test("missing/failed/duplicate responses never become an official result", () => {
    const data=snapshot();assert.throws(() => calculate({...data,Results:data.Results.slice(1)},now),/Partial/);
    assert.throws(() => calculate({...data,Results:data.Results.concat(data.Results[0])},now),/invalid/);
    data.Results[0].Error="offline";assert.throws(() => calculate(data,now),/invalid/);
});
test("existing confirmed history is immutable and retries are idempotent", () => {
    const result=calculate(snapshot(),now), existing={"202610":{countries:["HR"],player:{name:"TRT",country:"HR",score:70009}}};
    const next=append(existing,result);assert.deepEqual(next["202610"],existing["202610"]);
    assert.deepEqual(append(next,result),next);
    assert.throws(() => append(next,{...result,entry:{countries:["ES"]}}),/overwrite/);
});
test("an already archived month incurs no Firebase reads and no overwrite", async () => {
    const existing={"202611":{countries:["HR"],player:{name:"CONFIRMED",country:"HR",score:10}}};
    const result=await updateArchive(existing,config,async()=>{throw Error("Must not fetch archived data")},now);
    assert.deepEqual(result.archive,existing);assert.deepEqual(result.added,[]);
});
test("daily job catches up missed months across New Year without touching old history", async () => {
    const urls=[];const fake=async url=>{urls.push(url);return {ok:true,json:async()=>null}};
    const history={"202611":{countries:["HR"],player:{name:"OLD",country:"HR",score:10}}};
    const result=await updateArchive(history,config,fake,new Date("2027-02-01T04:00:00Z"));
    assert.deepEqual(result.added,["202612","202701"]);assert.equal(urls.length,12);
    assert.deepEqual(result.archive["202611"],history["202611"]);
    assert.ok(urls.every(url=>!url.includes("/202702/")));
});
test("network or JSON failure never saves a partial month", async () => {
    const existing={};
    await assert.rejects(updateArchive(existing,config,async()=>({ok:false,status:503}),now),/partial/);
    await assert.rejects(fetchSnapshot("202611",config,async()=>({ok:true,json:async()=>{throw Error("invalid JSON")}})),/partial/);
    assert.deepEqual(existing,{});
});
