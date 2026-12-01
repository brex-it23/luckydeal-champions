LUCKY DEAL CHAMPIONS — BELA / SEVEN / POKER

Public monthly archive and daily GitHub Actions collector.
No Firebase admin credentials, paid Firebase plan or website server required.

Default branch main. Schedule 00:17 UTC daily, plus workflow_dispatch.
Europe/Madrid determines the last completed month, including New Year and DST.
Only missing completed months are read; confirmed history is never overwritten.
Data lives in data/*champions.json. The scheduled job commits all output together.
A failed/incomplete source causes no published partial winner; daily retry catches up.

Sources:
- LuckyBela: monthly RTDB country rows, bela/bela2v2/bela3, UID aggregation.
- LuckySeven: canonical monthly players for Solo/Teams/Run, separate country rows
  for the Country Cup, UK/GB aliases combined as on the published website.
- Lucky Deal Poker: Firestore monthlyPlayerTotals and countryMonthlyTotals,
  all pagination tokens; totalScore already includes Classic + Challenge.

The published website fetches the public raw JSON from:
https://raw.githubusercontent.com/brex-it23/luckydeal-champions/main/data/
The web/ directory mirrors the one-time website upload. It is not automatically
published to luckydealgames.com by this workflow; upload it once to that host.
Subsequent archive JSON commits appear on the website without another upload.

Node >=22, no npm dependencies. Run npm test, then npm run archive.
There are 31 backend/web regression checks. Tests use simulated network/DOM.
The archive command performs public GET reads if a completed month is missing.
Never add Firebase tokens, service accounts, FTP credentials or Unity projects.
The only write credential is the repository-scoped GITHUB_TOKEN provided by Actions.

Enable Actions and contents:write workflow permissions. The repo must remain public.
GitHub scheduled jobs may be delayed or disabled after 60 days without repository
activity. Monthly archive commits normally provide continuing activity; check
Actions after long outages and enable workflow failure notifications.
This is not a real-time midnight guarantee. Historical results remain in Git.

The annual Country Cup view counts recorded monthly country titles, not game
streak/career crowns or a newly invented annual points ranking. Earlier years
remain selectable. Missing historical player data is not invented.

Sources:
https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
https://docs.github.com/en/actions/concepts/billing-and-usage
