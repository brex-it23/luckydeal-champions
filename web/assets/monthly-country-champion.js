(function () {
    "use strict";

    function monthlyIdInMadrid() {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: "Europe/Madrid",
            year: "numeric",
            month: "2-digit"
        }).formatToParts(new Date());
        const values = {};
        parts.forEach((part) => { values[part.type] = part.value; });
        return `${values.year}${values.month}`;
    }

    function previousMonthlyId() {
        const current = monthlyIdInMadrid();
        const date = new Date(Date.UTC(Number(current.slice(0, 4)), Number(current.slice(4, 6)) - 2, 15));
        return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    }

    function formatMonth(monthlyId) {
        const date = new Date(Date.UTC(Number(monthlyId.slice(0, 4)), Number(monthlyId.slice(4, 6)) - 1, 15));
        return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(date);
    }

    function normalizeCountryCode(value) {
        const code = String(value || "").toUpperCase();
        if (code === "ROW") return "ROW";
        if (code === "UK") return "GB";
        return code.slice(0, 2);
    }

    function countryFlag(code) {
        if (code === "ROW") return "🌍";
        if (!/^[A-Z]{2}$/.test(code)) return "🌍";
        return String.fromCodePoint(...code.split("").map((letter) => letter.charCodeAt(0) + 127397));
    }

    function countryName(code) {
        if (code === "ROW") return "Rest of the World";
        try {
            return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
        } catch (error) {
            return code;
        }
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character]));
    }

    function winnersFor(entry) {
        if (!entry || typeof entry !== "object") return [];
        const winners = Array.isArray(entry.winners) ? entry.winners : [entry];
        return winners
            .filter((winner) => winner && winner.countryCode)
            .map((winner) => ({
                countryCode: normalizeCountryCode(winner.countryCode),
                score: Number(winner.score || 0)
            }));
    }

    function render(target, entry, monthlyId) {
        const winners = winnersFor(entry);
        if (!target || winners.length === 0) return;
        target.innerHTML = `
            <div class="champion-label">Last month’s champion</div>
            ${winners.map((winner) => `<div class="champion-country">
                <span class="champion-flag" aria-hidden="true">${countryFlag(winner.countryCode)}</span>
                <span>${escapeHtml(countryName(winner.countryCode))}</span>
                
            </div>`).join("")}
            <div class="champion-month">${escapeHtml(formatMonth(monthlyId))}</div>
        `;
        target.hidden = false;
        const hall = target.closest("[data-champion-section]");
        if (hall) {
            hall.hidden = false;
            const emptyState = hall.querySelector("[data-champion-empty]");
            if (emptyState) emptyState.hidden = true;
        }
    }

    function renderAnnualCrowns(target, championsByMonth, game, year) {
        if (!target) return;
        const crowns = new Map();
        const monthsByCountry = new Map();
        Object.entries(championsByMonth || {}).forEach(([monthId, games]) => {
            if (!monthId.startsWith(String(year)) || !games || !games[game]) return;
            winnersFor(games[game]).forEach((winner) => {
                crowns.set(winner.countryCode, (crowns.get(winner.countryCode) || 0) + 1);
                if (!monthsByCountry.has(winner.countryCode)) monthsByCountry.set(winner.countryCode, new Set());
                monthsByCountry.get(winner.countryCode).add(monthId);
            });
        });

        const sorted = Array.from(crowns.entries())
            .sort((left, right) => right[1] - left[1] || countryName(left[0]).localeCompare(countryName(right[0])));
        if (target.hasAttribute("data-crown-trophies")) {
            target.innerHTML = sorted.length ? sorted.map(([code, count]) => {
                const months = Array.from(monthsByCountry.get(code)).sort();
                const latest = months[months.length - 1];
                return `<article class="country-trophy" aria-label="${escapeHtml(countryName(code))}: ${count} Country Cup crowns in ${year}">
                    <div class="country-trophy-kicker">🏆 Country Cup · ${year}</div>
                    <h3 class="country-trophy-name"><span aria-hidden="true">${countryFlag(code)}</span> ${escapeHtml(countryName(code))}</h3>
                    <div class="country-trophy-total">👑 ${count} ${count === 1 ? "crown" : "crowns"}</div>
                    <div class="country-trophy-months">${months.map(month => {
                        const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(4, 6)) - 1, 15));
                        const label = new Intl.DateTimeFormat("en-US", {month: "short", timeZone: "UTC"}).format(date);
                        return `<span class="country-trophy-month${month === latest ? " is-latest" : ""}" aria-label="Country Cup winner, ${escapeHtml(formatMonth(month))}"><span aria-hidden="true">👑</span> ${label}</span>`;
                    }).join("")}</div>
                </article>`;
            }).join("") : '<p class="annual-crowns-empty">No Country Cup crowns yet this year.</p>';
            return;
        }
        const rows = sorted.length
            ? `<ol class="annual-crowns-list">${sorted.map(([code, count]) => `<li class="annual-crown-row">
                <span class="annual-crown-country"><span aria-hidden="true">${countryFlag(code)}</span><span>${escapeHtml(countryName(code))}</span></span>
                <span class="annual-crown-count">👑 ${count}</span>
            </li>`).join("")}</ol>`
            : '<div class="annual-crowns-empty">No crowns yet this year.</div>';
        if (target.hasAttribute("data-annual-compact")) {
            target.innerHTML = sorted.length
                ? `<div class="index-crown-rows">${sorted.map(([code, count]) => `<div class="index-crown-row"><span class="index-crown-country"><span aria-hidden="true">${countryFlag(code)}</span><span>${escapeHtml(countryName(code))}</span></span><span class="index-crown-count">👑 ${count}</span></div>`).join("")}</div>`
                : '<div class="index-crowns-empty">No crowns yet</div>';
            return;
        }
        target.innerHTML = `<div class="annual-crowns-heading">${year} country crowns</div>${rows}`;
    }

    async function load() {
        const monthlyId = previousMonthlyId();
        try {
            let championsByMonth;
            if (globalThis.LuckyDealChampionArchive) championsByMonth = await globalThis.LuckyDealChampionArchive.loadCountries();
            else {
                let response;
                try { response = await fetch("https://raw.githubusercontent.com/brex-it23/luckydeal-champions/main/data/monthly-country-champions.json", { cache: "no-store" }); } catch (error) { /* Try the local confirmed copy. */ }
                if (!response?.ok) response = await fetch("assets/monthly-country-champions.json", { cache: "no-store" });
                if (!response.ok) return;
                championsByMonth = await response.json() || {};
            }
            const champions = championsByMonth[monthlyId] || {};
            document.querySelectorAll("[data-monthly-champion]").forEach((target) => render(target, champions[target.dataset.monthlyChampion], monthlyId));
            const year = Number(monthlyIdInMadrid().slice(0, 4));
            document.querySelectorAll("[data-annual-country-crowns]").forEach((target) =>
                renderAnnualCrowns(target, championsByMonth, target.dataset.annualCountryCrowns, year));
        } catch (error) {
            // Historical banners are optional; live leaderboards remain available.
        }
    }

    load();
}());

