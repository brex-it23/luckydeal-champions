"use strict";
const fs=require('node:fs'),path=require('node:path');
const {madridMonth,append}=require('../lib/champions.cjs');
const {monthRange,fetchSnapshot}=require('./archive.cjs');
const {calculate}=require('../lib/champions.cjs');
const {fetchSeven,fetchPoker,calculateSeven,calculatePoker}=require('../lib/other-games.cjs');
function mergeCountries(base,archives){const result=structuredClone(base);for(const[game,archive]of Object.entries(archives))for(const[month,entry]of Object.entries(archive)){if(!entry.countries?.length)continue;const games=result[month]||{};const old=games[game];const previous=old?(old.winners||[old]):[];games[game]={winners:entry.countries.map(countryCode=>({countryCode,score:entry.countryScores?.[countryCode]??previous.find(row=>row.countryCode===countryCode)?.score??0}))};result[month]=games;}return result;}
async function updateSuite(existing,config,belaConfig,fetcher=fetch,now=new Date()){
 const archives=structuredClone(existing),added=[];
 for(const[game,options]of Object.entries(config))for(const month of monthRange(options.firstMonth,madridMonth(now))){if(Object.hasOwn(archives[game],month))continue;let entry;
  if(options.kind==='bela')entry=calculate(await fetchSnapshot(month,belaConfig,fetcher),now).entry;
  else if(options.kind==='seven')entry=calculateSeven(await fetchSeven(month,options,fetcher),options);
  else entry=calculatePoker(await fetchPoker(month,options,fetcher));
  // Absent historical data is not proof that no one played before this system existed.
  if(entry.empty&&month<'202612'){delete entry.empty;entry.unavailable=true;}
  archives[game]=append(archives[game],{month,entry});added.push(`${game}/${month}`);
 }
 return{archives,added};
}
module.exports={updateSuite,mergeCountries};
if(require.main===module)(async()=>{
 const root=path.resolve(__dirname,'..'),config=JSON.parse(fs.readFileSync(path.join(root,'suite-config.json'),'utf8'));
 const belaConfig=JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8'));
 const read=file=>JSON.parse(fs.readFileSync(path.join(root,'data',file),'utf8').replace(/^\uFEFF/,''));
 const existing=Object.fromEntries(Object.entries(config).map(([game,options])=>[game,read(options.file)]));
 const result=await updateSuite(existing,config,belaConfig);
 const shared=mergeCountries(read('monthly-country-champions.json'),result.archives);
 // All reads/calculations have succeeded before writing any output. Git publishes the files together.
 for(const[game,options]of Object.entries(config)){const target=path.join(root,'data',options.file);fs.writeFileSync(target+'.tmp',JSON.stringify(result.archives[game],null,2)+'\n');fs.renameSync(target+'.tmp',target);}
 const target=path.join(root,'data/monthly-country-champions.json');fs.writeFileSync(target+'.tmp',JSON.stringify(shared,null,2)+'\n');fs.renameSync(target+'.tmp',target);
 console.log(result.added.length?'Archived: '+result.added.join(', '):'All completed months are already archived.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
