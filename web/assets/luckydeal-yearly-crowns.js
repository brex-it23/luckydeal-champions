(function (scope) {
    "use strict";
    function currentPeriod(now = new Date()) {
        const parts = new Intl.DateTimeFormat("en", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" }).formatToParts(now);
        return ["year", "month"].map(type => parts.find(part => part.type === type).value).join("");
    }
    function summary(archive, year, now = new Date()) {
        const current = currentPeriod(now), countries = new Map();
        const months = Object.entries(archive || {}).filter(([id, entry]) =>
            /^\d{4}(0[1-9]|1[0-2])$/.test(id) && id < current && id.startsWith(String(year)) && entry);
        for (const [month, entry] of months) for (const country of new Set(entry.countries || [])) {
            if (!/^(ROW|[A-Z]{2})$/.test(country)) continue;
            const row = countries.get(country) || { country, crowns: 0, months: [] };
            row.crowns++; row.months.push(month); countries.set(country, row);
        }
        return [...countries.values()].map(row => ({ ...row, months: row.months.sort() }))
            .sort((a,b) => b.crowns-a.crowns || a.country.localeCompare(b.country));
    }
    function years(archive, now = new Date()) {
        const current = currentPeriod(now);
        return [...new Set([Number(current.slice(0,4)), ...Object.keys(archive || {})
            .filter(id => /^\d{4}(0[1-9]|1[0-2])$/.test(id) && id < current).map(id => Number(id.slice(0,4)))])].sort((a,b) => b-a);
    }
    const api = { summary, years, currentPeriod };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    if (!scope.document) return;
    scope.LuckyDealYearlyCrowns = api;
    const root = document.querySelector("[data-yearly-country-crowns]");
    if (!root) return;
    const select = root.querySelector("[data-crowns-year]"), list = root.querySelector("[data-yearly-crowns-list]");
    function node(tag, value) { const result = document.createElement(tag); result.textContent = value; return result; }
    const regionNames = new Intl.DisplayNames("en", { type: "region" });
    let data;
    function render() {
        list.replaceChildren();
        const rows = summary(data, select.value);
        if (!rows.length) { list.append(node("li", "No Country Cup crowns recorded for this year yet.")); return; }
        for (const row of rows) {
            const item = node("li", ""); item.className = "yearly-crown-row";
            const flag = row.country === "ROW" ? "🌍" : [...row.country].map(letter => String.fromCodePoint(127397 + letter.charCodeAt(0))).join("");
            item.append(node("span", flag + " " + (row.country === "ROW" ? "Rest of the World" : regionNames.of(row.country) || row.country)),
                node("strong", "👑 " + row.crowns));
            item.title = row.months.map(id => new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" })
                .format(new Date(Date.UTC(Number(id.slice(0,4)), Number(id.slice(4))-1, 1)))).join(", ");
            list.append(item);
        }
    }
    async function load() {
        try {
            data = await scope.LuckyDealChampionArchive.load(root.dataset.yearlyCountryCrowns || "luckyBela");
            const selected = select.value;
            select.replaceChildren();
            for (const year of years(data)) { const option = node("option", String(year)); option.value = String(year); select.append(option); }
            if (years(data).map(String).includes(selected)) select.value = selected;
            render(); root.hidden = false;
        } catch (error) {
            list.replaceChildren(node("li", "The yearly archive is temporarily unavailable."));
            root.hidden = false;
        }
    }
    select.addEventListener("change", render);
    load();
}(typeof globalThis === "undefined" ? this : globalThis));

