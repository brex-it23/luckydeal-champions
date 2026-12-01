(function(scope){
 "use strict";
 const root="https://raw.githubusercontent.com/brex-it23/luckydeal-champions/main/data/";
 const files={luckyBela:"luckybela-champions.json",luckySeven:"luckyseven-champions.json",poker:"luckypoker-champions.json",countries:"monthly-country-champions.json"};
 const pending=new Map();
 function validate(value,game){if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid archive");const result={};for(const[month,entry]of Object.entries(value)){if(!/^\d{4}(0[1-9]|1[0-2])$/.test(month)||!entry||typeof entry!=="object")continue;if(game!=="countries"&&!Array.isArray(entry.countries))continue;result[month]=entry;}if(!Object.keys(result).length)throw Error("Empty archive");return result;}
 async function read(url,game){const options={cache:"no-store"};if(typeof scope.AbortSignal?.timeout==="function")options.signal=scope.AbortSignal.timeout(12000);const response=await fetch(url,options);if(!response.ok)throw Error(`Archive unavailable (${response.status})`);return validate(await response.json(),game);}
 function load(game){if(!Object.hasOwn(files,game))return Promise.reject(Error("Unknown game"));if(!pending.has(game)){const file=files[game];pending.set(game,read(root+file,game).catch(()=>read("assets/"+file,game)));}return pending.get(game);}
 scope.LuckyDealChampionArchive={load,loadCountries:()=>load("countries"),root};
}(globalThis));
