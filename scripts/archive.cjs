"use strict";
const fs = require("node:fs"), path = require("node:path");
const { calculate, append, madridMonth } = require("../lib/champions.cjs");
const categories = ["bela", "bela2v2", "bela3"];
function monthRange(first, exclusiveEnd) {
    if (!/^\d{4}(0[1-9]|1[0-2])$/.test(first)) throw Error("Invalid first month");
    const result = [];
    for (let month = first; month < exclusiveEnd;) {
        result.push(month);
        const next = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(4)), 1));
        month = `${next.getUTCFullYear()}${String(next.getUTCMonth()+1).padStart(2,"0")}`;
        if (result.length > 1200) throw Error("Invalid archive range");
    }
    return result;
}
async function fetchSnapshot(month, config, fetcher = fetch) {
    const jobs = config.countries.flatMap(Country => categories.map(Category => ({ Country, Category })));
    let cursor = 0;
    const results = new Array(jobs.length);
    async function worker() {
        while (cursor < jobs.length) {
            const index = cursor++, job = jobs[index];
            const url = `${config.databaseUrl}/leaderboards/monthly/${month}/countries/${job.Country}/${job.Category}.json`;
            let error;
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    const response = await fetcher(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
                    if (!response.ok) throw Error(`HTTP ${response.status}`);
                    const Data = await response.json();
                    results[index] = { ...job, Data, Error: null }; error = null; break;
                } catch (caught) { error = caught; }
            }
            if (error) throw Error(`Refusing partial results for ${month}/${job.Country}/${job.Category}: ${error.message}`);
        }
    }
    const outcomes = await Promise.allSettled(Array.from({ length: Math.min(8, jobs.length) }, worker));
    const failed = outcomes.find(result => result.status === "rejected");
    if (failed) throw failed.reason;
    return { Month: month, Countries: config.countries, Results: results };
}
async function updateArchive(existing, config, fetcher = fetch, now = new Date()) {
    let archive = structuredClone(existing);
    const added = [];
    for (const month of monthRange(config.firstMonth, madridMonth(now))) {
        if (Object.hasOwn(archive, month)) continue;
        const result = calculate(await fetchSnapshot(month, config, fetcher), now);
        archive = append(archive, result); added.push(month);
    }
    return { archive, added };
}
module.exports = { monthRange, fetchSnapshot, updateArchive };
if (require.main === module) (async () => {
    const root = path.resolve(__dirname, "..");
    const config = JSON.parse(fs.readFileSync(path.join(root, "config.json"), "utf8"));
    const target = path.join(root, "data/luckybela-champions.json");
    const existing = JSON.parse(fs.readFileSync(target, "utf8"));
    const result = await updateArchive(existing, config);
    if (!result.added.length) { console.log("All closed months are already archived; no Firebase reads or archive changes needed."); return; }
    const temporary = target + ".tmp";
    fs.writeFileSync(temporary, JSON.stringify(result.archive, null, 2) + "\n");
    fs.renameSync(temporary, target);
    console.log("Archived closed months: " + result.added.join(", "));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
