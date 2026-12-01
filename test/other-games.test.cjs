"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const{calculateSeven,calculatePoker,fetchSeven,firestoreList}=require('../lib/other-games.cjs');
const{updateSuite,mergeCountries}=require('../scripts/archive-suite.cjs');
function seven(){return{Results:[...['solo','teams','run'].map(Type=>({Kind:'players',Type,Data:null})),...['UK','GB'].flatMap(Country=>['solo','teams','run'].map(Type=>({Kind:'countries',Country,Type,Data:null})))]};}
const sevenConfig={countries:['UK','GB'],databaseUrl:'https://example.invalid'};
const i=value=>({integerValue:String(value)}),s=value=>({stringValue:value});
function pokerDoc(id,name,total,classic,challenge,country='IT',time='2026-11-01T10:00:00Z'){return{name:'projects/test/documents/players/'+id,fields:{playerId:s(id),nickname:s(name),totalScore:i(total),classicScore:i(classic),challengeScore:i(challenge),countryCode:s(country),updatedAt:{timestampValue:time}}};}
test('Seven combines canonical Solo/Teams/Run by key, not same nickname or playerId metadata',()=>{
 const data=seven();data.Results[0].Data={a:{nickname:'SAME',score:40,country:'UK',updatedAt:1,playerId:'misleading'}};
 data.Results[1].Data={a:{name:'RENAMED',score:60,country:'GB',updatedAt:2}};
 data.Results[2].Data={b:{name:'SAME',score:70,country:'GB',updatedAt:3}};
 data.Results[3].Data={a:{score:40}};data.Results[6].Data={a:{score:60},b:{score:70}};
 const result=calculateSeven(data,sevenConfig);assert.equal(result.player.name,'RENAMED');assert.equal(result.player.score,100);
 assert.deepEqual(result.countryScores,{GB:170});assert.deepEqual(result.countries,['GB']);
});
test('Seven request matrix includes every player mode and country mode; never truncates top 10 before totaling',async()=>{
 const urls=[];const data=await fetchSeven('202611',sevenConfig,async url=>{urls.push(url);return{ok:true,json:async()=>null}});
 assert.equal(urls.length,9);assert.equal(data.Results.length,9);assert.ok(urls.some(u=>u.includes('/players/solo.json')));
 assert.ok(urls.some(u=>u.includes('/countries/UK/run.json')));assert.equal(calculateSeven(data,sevenConfig).empty,true);
});
test('Seven missing or duplicate responses are rejected',()=>{
 const data=seven();assert.throws(()=>calculateSeven({Results:data.Results.slice(1)},sevenConfig),/Partial/);
 const duplicate=seven();duplicate.Results[0]=duplicate.Results[1];assert.throws(()=>calculateSeven(duplicate,sevenConfig),/duplicate/);
});
test('Poker uses totalScore once and authoritative country totals, not player totals added again',()=>{
 const data={Players:[pokerDoc('a','FIRST',150,100,50),pokerDoc('b','SECOND',140,140,0,'BA')],Countries:[{fields:{countryCode:s('IT'),totalScore:i(250)}},{fields:{countryCode:s('BA'),totalScore:i(300)}}]};
 const result=calculatePoker(data);assert.equal(result.player.score,150);assert.equal(result.player.name,'FIRST');
 assert.deepEqual(result.countryScores,{BA:300,IT:250});assert.deepEqual(result.countries,['BA']);
});
test('Poker preserves the live list order on equal totals and validates consistent scores',()=>{
 const a=pokerDoc('a','FIRST',100,70,30,'IT','2026-11-01T10:00:00Z'),b=pokerDoc('b','NEWER',100,100,0,'IT','2026-11-30T10:00:00Z');
 assert.equal(calculatePoker({Players:[a,b],Countries:[]}).player.name,'FIRST');
 a.fields.totalScore=i(101);assert.throws(()=>calculatePoker({Players:[a],Countries:[]}),/Inconsistent/);
});
test('Firestore follows every page token before choosing a winner',async()=>{
 const urls=[];const docs=await firestoreList('https://example.invalid/players',async url=>{urls.push(url);return{ok:true,json:async()=>url.includes('pageToken=next')?{documents:[{name:'winner'}]}:{documents:[{name:'first'}],nextPageToken:'next'}}});
 assert.equal(docs.length,2);assert.equal(docs[1].name,'winner');assert.equal(urls.length,2);
 await assert.rejects(firestoreList('https://example.invalid',async()=>({ok:true,json:async()=>({nextPageToken:'loop'})})),/Repeated/);
});
test('Firestore rejects inaccessible or malformed pages instead of publishing a partial winner',async()=>{
 await assert.rejects(firestoreList('https://example.invalid',async()=>({ok:false,status:403})),/403/);
 await assert.rejects(firestoreList('https://example.invalid',async()=>({ok:true,json:async()=>({documents:{}})})),/documents/);
});
test('shared country archive preserves unrelated games and known past results',()=>{
 const old={'202609':{otherGame:{countryCode:'ES',score:77},poker:{countryCode:'ES',score:2848}}};
 const merged=mergeCountries(old,{luckySeven:{'202611':{countries:['FR'],countryScores:{FR:208}}},poker:{'202609':{countries:['ES']}}});
 assert.deepEqual(merged['202609'].otherGame,old['202609'].otherGame);assert.equal(merged['202609'].poker.winners[0].score,2848);
 assert.equal(merged['202611'].luckySeven.winners[0].score,208);assert.deepEqual(old,{'202609':{otherGame:{countryCode:'ES',score:77},poker:{countryCode:'ES',score:2848}}});
});
test('suite rollover skips confirmed history and catches up every game independently',async()=>{
 const config={luckyBela:{kind:'bela',file:'bela.json',firstMonth:'202611'},luckySeven:{...sevenConfig,kind:'seven',file:'seven.json',firstMonth:'202611'},poker:{kind:'poker',projectId:'test',file:'poker.json',firstMonth:'202611'}};
 const existing={luckyBela:{'202611':{countries:['HR']}},luckySeven:{'202611':{countries:['FR']}},poker:{'202611':{countries:['IT']}}};
 const result=await updateSuite(existing,config,{databaseUrl:'https://example.invalid',countries:['HR']},async url=>({ok:true,json:async()=>url.includes('firestore.googleapis')?{}:null}),new Date('2027-01-01T04:00:00Z'));
 assert.deepEqual(result.added,['luckyBela/202612','luckySeven/202612','poker/202612']);
 for(const game of Object.keys(config)){assert.deepEqual(result.archives[game]['202611'],existing[game]['202611']);assert.equal(result.archives[game]['202612'].empty,true);}
});
test('suite failure does not mutate prior archives or fabricate missing game results',async()=>{
 const existing={poker:{}},config={poker:{kind:'poker',projectId:'test',firstMonth:'202611'}};
 await assert.rejects(updateSuite(existing,config,{},async()=>({ok:false,status:503}),new Date('2026-12-01T04:00:00Z')),/503/);
 assert.deepEqual(existing,{poker:{}});
});
