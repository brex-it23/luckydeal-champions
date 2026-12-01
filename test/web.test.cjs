"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),assets=path.join(root,'web/assets');
const read=name=>JSON.parse(fs.readFileSync(path.join(assets,name),'utf8').replace(/^\uFEFF/,''));
const data={luckyBela:read('luckybela-champions.json'),luckySeven:read('luckyseven-champions.json'),poker:read('luckypoker-champions.json'),countries:read('monthly-country-champions.json')};
const {summary,years}=require(path.join(assets,'luckydeal-yearly-crowns.js'));
class Node{
 constructor(tag='div'){this.tag=tag;this.children=[];this.selectors=new Map();this.textContent='';this.innerHTML='';this.hidden=true;this.value='';this.listeners={};this.dataset={};}
 append(...nodes){this.children.push(...nodes);if(this.tag==='select'&&!this.value&&nodes[0])this.value=nodes[0].value;}
 replaceChildren(...nodes){this.children=[];if(this.tag==='select')this.value='';this.append(...nodes);}
 querySelector(selector){if(!this.selectors.has(selector))this.selectors.set(selector,new Node(selector==='[data-crowns-year]'?'select':'div'));return this.selectors.get(selector);}
 setAttribute(){}addEventListener(e,cb){this.listeners[e]=cb;}closest(){return null;}hasAttribute(){return false;}
 allText(){return this.textContent+' '+this.children.map(n=>n.allText()).join(' ');}
}
const FixedDate=when=>class extends Date{constructor(...args){super(...(args.length?args:[when]));}};
const flush=()=>new Promise(setImmediate);
async function hall(game,archive=data[game],when='2026-12-01T10:00:00Z'){
 const section=new Node();section.dataset.gameChampions=game;
 const context={Intl,Date:FixedDate(when),document:{querySelectorAll:()=>[section],createElement:tag=>new Node(tag)},LuckyDealChampionArchive:{load:async selected=>{assert.equal(selected,game);return archive;}}};context.globalThis=context;
 vm.runInNewContext(fs.readFileSync(path.join(assets,'luckydeal-champions-hall.js'),'utf8'),context);await flush();return section;
}
for(const[game,name,score,country]of[['luckyBela','BOZIC','13,824','Croatia'],['luckySeven','ANNM','208','France'],['poker','PHILP','340','Italy']]){
 test(`${game}: actual Hall displays verified November champion, country and history`,async()=>{
  const section=await hall(game);assert.equal(section.querySelector('[data-archive-name]').textContent,name);
  assert.equal(section.querySelector('[data-archive-score]').textContent,score+(game==='poker'?' credits':' points'));
  assert.match(section.querySelector('[data-archive-country]').allText(),new RegExp(country));
  assert.equal(section.querySelector('[data-archive-period]').textContent,'November 2026');
  assert.equal(section.querySelector('[data-archive-status]').hidden,true);
  assert.ok(section.querySelector('[data-archive-history]').querySelector('[data-archive-history-list]').children.length);
 });
 test(`${game}: January starts at zero while previous year's crowns stay selectable`,async()=>{
  const archive={...data[game],'202612':{countries:['HR'],player:{name:'DEC',country:'HR',score:10}}};
  const now=new Date('2027-01-01T04:00:00Z');assert.deepEqual(years(archive,now),[2027,2026]);assert.deepEqual(summary(archive,2027,now),[]);
  const section=new Node();section.dataset.yearlyCountryCrowns=game;
  const context={Intl,Date:FixedDate('2027-01-01T04:00:00Z'),document:{querySelector:()=>section,createElement:tag=>new Node(tag)},LuckyDealChampionArchive:{load:async selected=>{assert.equal(selected,game);return archive;}}};context.globalThis=context;
  vm.runInNewContext(fs.readFileSync(path.join(assets,'luckydeal-yearly-crowns.js'),'utf8'),context);await flush();
  const select=section.querySelector('[data-crowns-year]'),list=section.querySelector('[data-yearly-crowns-list]');assert.equal(select.value,'2027');assert.match(list.allText(),/No Country Cup/);
  select.value='2026';select.listeners.change();assert.match(list.allText(),/Croatia/);
  const latest=await hall(game,archive,'2027-01-01T04:00:00Z');assert.equal(latest.querySelector('[data-archive-period]').textContent,'December 2026');
 });
}
test('all games use distinct cached archives and local fallback without leaking credentials',async()=>{
 const calls=[],context={AbortSignal,fetch:async url=>{calls.push(url);assert.ok(!url.includes('auth='));const file=url.split('/').pop();return url.startsWith('https:')?{ok:false,status:404}:{ok:true,json:async()=>read(file)};}};context.globalThis=context;
 vm.runInNewContext(fs.readFileSync(path.join(assets,'luckydeal-archive-loader.js'),'utf8'),context);
 const api=context.LuckyDealChampionArchive;
 for(const game of ['luckyBela','luckySeven','poker']){const first=api.load(game);assert.equal(first,api.load(game));assert.equal((await first)['202611'].player.name,data[game]['202611'].player.name);}
 assert.equal(calls.length,6);assert.ok((await api.loadCountries())['202611'].poker);await assert.rejects(api.load('unknown'),/Unknown/);
});
test('pending, empty, unavailable and future months never invent a champion',async()=>{
 for(const entry of [undefined,{countries:[],player:null,empty:true},{countries:[],player:null,unavailable:true}]){
  const archive=entry?{...data.luckyBela,'202612':entry}:data.luckyBela;
  const section=await hall('luckyBela',archive,'2027-01-01T04:00:00Z');assert.equal(section.querySelector('[data-archive-name]').textContent,'BOZIC');assert.equal(section.querySelector('[data-archive-status]').hidden,false);
 }
 const future=await hall('poker',{...data.poker,'202612':{countries:['ES'],player:{name:'FUTURE',country:'ES',score:999999}}});assert.equal(future.querySelector('[data-archive-name]').textContent,'PHILP');
});
test('shared Country Cup widgets read all games and preserve their independent yearly counts',async()=>{
 const monthly=['luckyBela','luckySeven','poker'].map(game=>{const n=new Node();n.dataset.monthlyChampion=game;return n;});
 const annual=monthly.map(n=>{const t=new Node();t.dataset.annualCountryCrowns=n.dataset.monthlyChampion;return t;});
 const context={Intl,Date:FixedDate('2026-12-01T10:00:00Z'),document:{querySelectorAll:s=>s==='[data-monthly-champion]'?monthly:annual},LuckyDealChampionArchive:{loadCountries:async()=>data.countries}};context.globalThis=context;
 vm.runInNewContext(fs.readFileSync(path.join(assets,'monthly-country-champion.js'),'utf8'),context);await flush();
 for(let i=0;i<3;i++){assert.match(monthly[i].innerHTML,new RegExp(['Croatia','France','Italy'][i]));assert.match(annual[i].innerHTML,/2026|crowns/);}
});
test('homepage inline country-crown summary reads the automatic archive for all games',async()=>{
 const html=fs.readFileSync(path.join(root,'web/index.html'),'utf8'),scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
 const script=scripts.find(x=>x[1].includes('Object.assign(archive, await LuckyDealChampionArchive.loadCountries())'))?.[1];assert.ok(script);
 const targets=['poker','luckySeven','luckyBela'].map(game=>{const n=new Node();n.dataset.annualCountryCrowns=game;return n;});
 const context={Intl,Date:FixedDate('2026-12-01T10:00:00Z'),document:{querySelectorAll:()=>targets},LuckyDealChampionArchive:{loadCountries:async()=>data.countries}};
 await vm.runInNewContext(script,context);assert.match(targets[0].innerHTML,/Italy/);assert.match(targets[1].innerHTML,/France/);assert.match(targets[2].innerHTML,/Croatia/);
});
test('all four HTML pages keep valid inline JavaScript and load the common archive before use',()=>{
 for(const file of ['index.html','luckybela-leaderboard.html','luckyseven-leaderboard.html','leaderboard.html']){
  const html=fs.readFileSync(path.join(root,'web',file),'utf8');assert.ok(html.includes('assets/luckydeal-archive-loader.js'));
  for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){if(match[1].includes('application/ld+json'))continue;new vm.Script(match[2]);}
  if(file!=='index.html'){assert.equal((html.match(/data-game-champions=/g)||[]).length,1);assert.ok(html.includes('Player moderation controls'));assert.ok(html.includes('assets/luckydeal-yearly-crowns.js'));}
 }
});

