"use strict";
const fs = require("node:fs");

function madridMonth(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" }).formatToParts(now);
    return ["year", "month"].map(type => parts.find(part => part.type === type).value).join("");
}

function calculate(snapshot, now = new Date()) {
    const month = snapshot.Month;
    if (!/^\d{4}(0[1-9]|1[0-2])$/.test(month) || month >= madridMonth(now))
        throw Error("Archive only completed months in Europe/Madrid.");
    const categories = ["bela", "bela2v2", "bela3"];
    if (!Array.isArray(snapshot.Countries) || !snapshot.Countries.length || new Set(snapshot.Countries).size !== snapshot.Countries.length)
        throw Error("Missing or duplicate countries.");
    const responses = new Map();
    for (const result of snapshot.Results || []) {
        const key = `${result.Country}/${result.Category}`;
        if (result.Error || responses.has(key) || !snapshot.Countries.includes(result.Country) || !categories.includes(result.Category))
            throw Error(`Incomplete or invalid response: ${key}`);
        responses.set(key, result);
    }
    if (responses.size !== snapshot.Countries.length * categories.length) throw Error("Partial snapshot: refuse to crown a winner.");
    const players = new Map(), countryScores = new Map();
    // Same order and same aggregation as the published monthly overall/country lists.
    // Canonical players rows are intentionally not added: they duplicate country contributions.
    for (const category of categories) for (const country of snapshot.Countries) {
        const data = responses.get(`${country}/${category}`).Data;
        if (data !== null && (typeof data !== "object" || Array.isArray(data))) throw Error("Invalid country leaderboard.");
        for (const [entryId, entry] of Object.entries(data || {})) {
            if (!entry || typeof entry !== "object") throw Error("Invalid player entry.");
            const score = Number(entry.score);
            if (!Number.isFinite(score) || score <= 0) continue;
            if (!Number.isSafeInteger(score)) throw Error("Invalid integer score.");
            const playerId = String(entry.playerId || entryId);
            const entryCountry = String(entry.country || "ROW").toUpperCase();
            if (!/^(ROW|[A-Z]{2})$/.test(entryCountry)) throw Error("Invalid country metadata.");
            const player = players.get(playerId) || { playerId, name: String(entry.name || "PLAYER"), country: entryCountry, score: 0, updatedAt: 0 };
            player.score += score;
            const updatedAt = Number(entry.updatedAt || 0);
            if (updatedAt >= player.updatedAt) {
                player.name = String(entry.name || player.name);
                player.country = entryCountry;
                player.updatedAt = updatedAt;
            }
            players.set(playerId, player);
            countryScores.set(entryCountry, (countryScores.get(entryCountry) || 0) + score);
        }
    }
    const sortedPlayers = [...players.values()].sort((a,b) => b.score-a.score || b.updatedAt-a.updatedAt || a.name.localeCompare(b.name));
    const sortedCountries = [...countryScores].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
    if (!sortedPlayers.length || !sortedCountries.length)
        return { month, entry: { countries: [], player: null, empty: true }, countryScores: {}, players: [] };
    const countryWinners = sortedCountries.filter(([,score]) => score === sortedCountries[0][1]).map(([code]) => code);
    const champion = sortedPlayers[0];
    return { month, entry: { countries: countryWinners, player: { name: champion.name, country: champion.country, score: champion.score },
        countryScores: Object.fromEntries(sortedCountries) },
        countryScores: Object.fromEntries(sortedCountries), players: sortedPlayers };
}

function append(archive, result) {
    if (Object.hasOwn(archive, result.month)) {
        if (JSON.stringify(archive[result.month]) === JSON.stringify(result.entry)) return structuredClone(archive);
        throw Error("A confirmed archive entry already exists; refuse to overwrite history.");
    }
    return { ...archive, [result.month]: result.entry };
}
module.exports = { calculate, append, madridMonth };

if (require.main === module) {
    const [snapshotPath, archivePath, outputPath] = process.argv.slice(2);
    if (!snapshotPath || !archivePath || !outputPath) throw Error("Usage: node champions-archive.cjs SNAPSHOT.json EXISTING-ARCHIVE.json OUTPUT.json");
    const read = file => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    const result = calculate(read(snapshotPath));
    fs.writeFileSync(outputPath, JSON.stringify(append(read(archivePath), result), null, 2) + "\n");
    console.log(JSON.stringify({ month: result.month, champion: result.entry.player, countryScores: result.countryScores }, null, 2));
}
