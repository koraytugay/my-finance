# My Finance

A private site for looking at my money: https://koraytugay.github.io/my-finance/

It shows data and nothing else: no targets, forecasts, deposits or cost prices. "Growth" is any change in net worth, whatever caused it.
Pages: Today, Growth, Mix, Holdings, Dividends, Records.

Read [AGENTS.md](AGENTS.md) before changing anything, and [HOWTO.md](HOWTO.md) for everyday tasks.

## How it works

1. The Google Sheet `July2026` (`ETF Facts`, `Holdings`, `Carry Over`) is the only input. What it said on each day is kept in this repository, in `encrypted/`, so nothing is lost if the sheet breaks.
2. cron-job.org calls GitHub during market hours (`repository_dispatch`, event `sync-portfolio`), which runs `.github/workflows/daily-pipeline.yml`.
   It runs `sync.js`: reads the sheet, stops if it looks broken (`scripts/check-sync.js`), writes the files below, updates `data/` (public prices and
   exchange rates) and commits.
3. `.github/workflows/site.yml` publishes the site on every push of mine to `main` and once a day. `scripts/build-data.ts` turns the encrypted files into one
   encrypted `data.enc`. The syncs don't start it.
4. The browser opens `data.enc` with the typed password, then downloads newer syncs straight from GitHub (`src/lib/load.ts`): on opening, on changing page and
   on coming back to the tab, at most every 2 minutes. This needs the repository to be public.

Everything private is encrypted with AES-256-GCM, with a key made from the password (PBKDF2). The password is only in the `PORTFOLIO_PASSWORD` secret on
GitHub and, until the tab is closed, in the browser tab.

| `encrypted/` | |
| :--- | :--- |
| `days/YYYY-MM-DD.enc` | the record: holdings, prices and exchange rate at the day's last sync, and the total at every sync. Only today's ever changes |
| `history.enc` | the weekly rows of `Carry Over` |
| `sheet.enc` | the three tabs as typed, formulas included; written when something in them is edited |
| `holdings.enc` | the holdings at the last sync |
| `settings.enc`, `google-key.enc` | the promotion; the key that reads the sheet |

## Code

- `src/lib/calc.ts`, `src/lib/insights.ts`: every number shown. `src/lib/source.ts`: turns synced files into the site's data, used by the script and the browser.
- `src/yields.ts`: fixed dividend yields and tax rates.
- `src/pages/`, `src/charts.tsx`: the pages and charts (Preact, hand-made SVG).
- `sync.js` and `scripts/*.js`: the sync. No packages needed, CommonJS: that's why `package.json` has no `"type": "module"`.

| Command | |
| :--- | :--- |
| `PORTFOLIO_PASSWORD=… npm run data` | builds `public/data.enc` for local use |
| `npm start` | http://localhost:7990 |
| `npm test`, `npm run typecheck`, `npm run build` | checks |
| `npm run sync`, `encrypt-key`, `settings`, `restore`, `rekey`, `backfill` | see HOWTO.md |

## Webhook

cron-job.org sends `POST https://api.github.com/repos/koraytugay/my-finance/dispatches` with body `{"event_type": "sync-portfolio"}`, and the headers
`Accept: application/vnd.github.v3+json` and `Authorization: Bearer <GitHub token>`. The token needs "Contents: Read and write" on this repository.

## Links

- [Google Sheet](https://docs.google.com/spreadsheets/d/1ofMWRVDjxR1DsEkqWkURfTTyvbO23k2l4YBXUpSx4fM/edit)
- [Google service account](https://console.cloud.google.com/iam-admin/serviceaccounts/details/117152471666773814465;edit=true?project=gen-lang-client-0273341539)
  (`my-finance-webapp@gen-lang-client-0273341539.iam.gserviceaccount.com`, reads the sheet)
- [Workflow runs](https://github.com/koraytugay/my-finance/actions), [cron-job.org](https://console.cron-job.org/)
