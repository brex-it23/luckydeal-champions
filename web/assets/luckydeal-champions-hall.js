(function(scope){
 "use strict";
 const valid=code=>/^(ROW|[A-Z]{2})$/.test(code),flag=code=>code==="ROW"?"🌍":[...code].map(c=>String.fromCodePoint(127397+c.charCodeAt(0))).join("");
 function period(now=new Date()){const parts=new Intl.DateTimeFormat("en",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit"}).formatToParts(now);return["year","month"].map(type=>parts.find(p=>p.type===type).value).join("");}
 function records(archive,now=new Date()){const current=period(now);return Object.entries(archive||{}).filter(([id,entry])=>/^\d{4}(0[1-9]|1[0-2])$/.test(id)&&id<current&&entry).map(([id,e])=>[id,{...e,countries:Array.isArray(e.countries)?e.countries.filter(valid):[],player:typeof e.player?.name==="string"&&Number.isFinite(e.player.score)&&e.player.score>0?e.player:null}]).sort(([a],[b])=>b.localeCompare(a));}
 if(typeof module!=="undefined"&&module.exports)module.exports={period,records};
 if(!scope.document)return;
 const names=new Intl.DisplayNames("en",{type:"region"}),months=new Intl.DateTimeFormat("en",{month:"long",year:"numeric",timeZone:"UTC"}),points=new Intl.NumberFormat("en-US");
 const date=id=>new Date(Date.UTC(Number(id.slice(0,4)),Number(id.slice(4))-1,1));
 const country=code=>code==="ROW"?"Rest of the World":valid(code)?names.of(code):"World";
 function element(tag,text,className){const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;}
 async function render(root){const status=root.querySelector("[data-archive-status]");try{
  const game=root.dataset.gameChampions,archive=await scope.LuckyDealChampionArchive.load(game),rows=records(archive),unit=game==="poker"?"credits":"points";
  const latest=rows.find(([,e])=>e.countries.length||e.player);
  if(!latest){status.textContent="No confirmed champions have been recorded yet.";return;}
  const[id,entry]=latest,label=months.format(date(id)),countryCard=root.querySelector("[data-archive-country]");countryCard.replaceChildren();
  if(entry.countries.length){countryCard.append(element("div",entry.countries.length>1?"Latest Country Cup champions":"Latest Country Cup champion","archive-country-label"));
   for(const code of entry.countries)countryCard.append(element("div",flag(code)+" "+country(code)+" 👑","archive-country-name"));countryCard.append(element("div",label,"archive-period"));countryCard.hidden=false;}
  const playerCard=root.querySelector("[data-archive-player]");
  if(entry.player){for(const[key,value]of Object.entries({name:entry.player.name,"country-name":(valid(entry.player.country)?flag(entry.player.country)+" ":"")+country(entry.player.country),period:label,score:points.format(entry.player.score)+" "+unit}))root.querySelector("[data-archive-"+key+"]").textContent=value;playerCard.hidden=false;}
  const current=period(),previousDate=new Date(Date.UTC(Number(current.slice(0,4)),Number(current.slice(4))-2,1)),previous=`${previousDate.getUTCFullYear()}${String(previousDate.getUTCMonth()+1).padStart(2,"0")}`;
  const previousEntry=archive[previous];status.hidden=Boolean(previousEntry&&!previousEntry.empty&&!previousEntry.unavailable&&entry.player&&id===previous);
  if(!status.hidden)status.textContent=previousEntry?.empty?`No ranked results recorded in ${months.format(previousDate)}. Latest confirmed result shown.`:previousEntry?.unavailable?`Results unavailable for ${months.format(previousDate)}. Latest confirmed result shown.`:`Archive update pending for ${months.format(previousDate)}. Latest confirmed result shown.`;
  const history=root.querySelector("[data-archive-history]"),list=history.querySelector("[data-archive-history-list]");list.replaceChildren();
  for(const[month,earlier]of rows.filter(([month])=>month<id)){const row=element("li","","archive-history-row");const time=element("time",months.format(date(month)));time.dateTime=month.slice(0,4)+"-"+month.slice(4);
   const countries=earlier.countries.map(code=>flag(code)+" "+country(code)).join(" / ");row.append(time,element("span",countries?"Country Cup · "+countries:earlier.empty?"No ranked results":"Country result unavailable"),element("span",earlier.player?"👑 "+earlier.player.name+" · "+points.format(earlier.player.score)+" "+unit:"Player result unavailable"));list.append(row);}
  history.hidden=!list.children.length;
 }catch(error){status.hidden=false;status.textContent="The champions archive is temporarily unavailable.";}}
 document.querySelectorAll("[data-game-champions]").forEach(render);
}(typeof globalThis==="undefined"?this:globalThis));
