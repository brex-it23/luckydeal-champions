"use strict";
const types=["solo","teams","run"];
function country(value){const code=String(value||"ROW").toUpperCase();return code==="UK"?"GB":code;}
function score(value){const number=Number(value||0);if(!Number.isSafeInteger(number)||number<0)throw Error("Invalid score");return number;}
function choose(players,countries,compare=(a,b)=>b.score-a.score||b.updatedAt-a.updatedAt||a.name.localeCompare(b.name)){
 const ranked=[...players.values()].sort(compare);
 const sorted=[...countries].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const entry={countries:sorted.length?sorted.filter(([,n])=>n===sorted[0][1]).map(([code])=>code):[],countryScores:Object.fromEntries(sorted)};
 if(ranked.length){const winner=ranked[0];entry.player={name:winner.name,country:winner.country,score:winner.score};}
 else entry.player=null;
 if(!ranked.length&&!sorted.length)entry.empty=true;
 return entry;
}
function calculateSeven(snapshot,config){
 const wanted=[...types.map(Type=>({Kind:"players",Type})),...config.countries.flatMap(Country=>types.map(Type=>({Kind:"countries",Country,Type})))];
 if(snapshot.Results.length!==wanted.length)throw Error("Partial Seven snapshot");
 const responses=new Map();for(const result of snapshot.Results){const key=[result.Kind,result.Country||"",result.Type].join('/');if(result.Error||responses.has(key))throw Error("Failed/duplicate Seven response");responses.set(key,result);}
 const players=new Map(),countries=new Map();
 for(const request of wanted){const key=[request.Kind,request.Country||"",request.Type].join('/');const response=responses.get(key);if(!response)throw Error("Missing Seven response");
  const data=response.Data;if(data!==null&&(typeof data!=="object"||Array.isArray(data)))throw Error("Invalid Seven board");
  for(const [id,entry]of Object.entries(data||{})){
   const points=score(entry?.score);if(!points)continue;
   if(request.Kind==="countries"){const code=country(request.Country);countries.set(code,(countries.get(code)||0)+points);continue;}
   // The live Seven monthly list combines by entry key, not nickname or country.
   const previous=players.get(id),updatedAt=Number(entry.updatedAt||0);
   const row=previous||{id,name:String(entry.name||entry.nick||entry.nickname||"PLAYER").slice(0,24),country:country(entry.country||entry.countryCode),score:0,updatedAt};
   row.score+=points;if(previous&&updatedAt>row.updatedAt){row.name=String(entry.name||entry.nick||entry.nickname||"PLAYER").slice(0,24);row.country=country(entry.country||entry.countryCode);row.updatedAt=updatedAt;}
   players.set(id,row);
  }
 }
 return choose(players,countries);
}
function field(value){if(!value)return "";if('stringValue'in value)return value.stringValue;if('integerValue'in value)return Number(value.integerValue);if('doubleValue'in value)return Number(value.doubleValue);if('timestampValue'in value)return value.timestampValue;return "";}
function calculatePoker(snapshot){
 if(!Array.isArray(snapshot.Players)||!Array.isArray(snapshot.Countries))throw Error("Partial Poker snapshot");
 const players=new Map(),countries=new Map();
 for(const doc of snapshot.Players){const f=doc.fields||{},id=String(field(f.playerId)||doc.name?.split('/').pop()||"");if(!id||players.has(id))throw Error("Missing/duplicate Poker player");const points=score(field(f.totalScore));
  const classic=score(field(f.classicScore)),challenge=score(field(f.challengeScore));if(points!==classic+challenge)throw Error("Inconsistent Poker totals");
  if(points)players.set(id,{id,name:String(field(f.nickname)||"PLAYER"),country:country(field(f.countryCode)),score:points,updatedAt:Date.parse(field(f.updatedAt))||0});
 }
 for(const doc of snapshot.Countries){const f=doc.fields||{},code=country(field(f.countryCode)||doc.name?.split('/').pop()),points=score(field(f.totalScore));if(!/^(ROW|[A-Z]{2})$/.test(code))throw Error("Invalid Poker country");countries.set(code,(countries.get(code)||0)+points);}
 // totalScore already includes classic + challenge: do not add them a second time.
 return choose(players,countries,(a,b)=>b.score-a.score);
}
async function getJson(url,fetcher){let last;for(let attempt=0;attempt<3;attempt++){try{const response=await fetcher(url,{cache:"no-store",signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error(`HTTP ${response.status}`);return await response.json();}catch(error){last=error;}}throw last;}
async function pool(jobs,work){let cursor=0;const out=new Array(jobs.length);const runs=await Promise.allSettled(Array.from({length:Math.min(8,jobs.length)},async()=>{while(cursor<jobs.length){const i=cursor++;out[i]=await work(jobs[i]);}}));const failed=runs.find(x=>x.status==="rejected");if(failed)throw failed.reason;return out;}
async function fetchSeven(month,config,fetcher=fetch){const jobs=[...types.map(Type=>({Kind:"players",Type})),...config.countries.flatMap(Country=>types.map(Type=>({Kind:"countries",Country,Type})))];return{Month:month,Results:await pool(jobs,async job=>({...job,Data:await getJson(`${config.databaseUrl}/leaderboards/monthly/${month}/${job.Kind}/${job.Country?job.Country+'/':''}${job.Type}.json`,fetcher)}))};}
async function firestoreList(url,fetcher=fetch){const documents=[],seen=new Set();let token="";do{const pageUrl=new URL(url);pageUrl.searchParams.set("pageSize","100");if(token)pageUrl.searchParams.set("pageToken",token);const page=await getJson(pageUrl.toString(),fetcher);if(!page||typeof page!=="object"||Array.isArray(page))throw Error("Invalid Firestore page");if(page.documents&&!Array.isArray(page.documents))throw Error("Invalid Firestore documents");documents.push(...(page.documents||[]));token=page.nextPageToken||"";if(token&&seen.has(token))throw Error("Repeated Firestore page token");seen.add(token);}while(token);return documents;}
async function fetchPoker(month,config,fetcher=fetch){const base=`https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents`;const[Players,Countries]=await Promise.all([firestoreList(`${base}/monthlyPlayerTotals/${month}/players`,fetcher),firestoreList(`${base}/countryMonthlyTotals/${month}/countries`,fetcher)]);return{Month:month,Players,Countries};}
module.exports={calculateSeven,calculatePoker,fetchSeven,fetchPoker,firestoreList};
