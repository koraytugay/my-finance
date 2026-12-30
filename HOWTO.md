# How to

Set the password first for any command below that needs it, without leaving it in the shell history:

```sh
read -s PORTFOLIO_PASSWORD && export PORTFOLIO_PASSWORD
```

## Change shares or cash
Edit `Count` in the `Holdings` tab of the Google Sheet. The next sync picks it up. To sync now: GitHub → Actions → Sync Google Sheets Portfolio → Run workflow.

## Start a new week
Add its row in `Carry Over`. The last row is always the week in progress, so until you add one, last week's row keeps moving with the live prices.

## Buy a new ETF
1. `ETF Facts` tab: a row with the ticker (`TSE:XEI`, or plain `VTI` for US ones), price, allocation and strategy.
2. `Holdings` tab: a row with brokerage, ticker, account, registered (1 or 0) and count.
3. `src/yields.ts`: its yearly yield and the months it pays, rounded down a little. Until then, Dividends shows "?" for it.

## Change the promotion
```sh
npm run settings    # shows it
echo '{"promotion":{"name":"…","monthly":100,"last":"2030-03"}}' | npm run settings -- --set
```
`last` is the last month it is paid. Use `"promotion": null` for none. Commit `encrypted/settings.enc` and push.

## Run it locally
```sh
npm ci
npm run data
npm start           # http://localhost:7990
```

## A sync failed because the sheet looks broken
Nothing was saved, and the site still shows the last good sync. The run's log says what is wrong: no holdings, a Count that is not a number, finished weeks missing,
or a total that changed by more than 20% since the last sync. Fix the sheet. If the change is real: GitHub → Actions → Sync Google Sheets Portfolio → Run workflow, with "accept" ticked.

## Rebuild the sheet
1. `npm run restore` writes the last saved copy as CSV files in `restored/`, which git ignores. An older copy: `git checkout <commit> -- encrypted/sheet.enc` first.
2. In a new Google Sheet, import each `<tab>.csv` in its own tab with the same name (`ETF Facts`, `Holdings`, `Carry Over`). `<tab> (values).csv` is what the cells showed, to compare.
3. Share it with the service account (README.md) as a viewer, and put its id in `SPREADSHEET_ID` in `scripts/sync-google-sheets.js`.
4. Delete `restored/`: it is not encrypted.

## Change the password
The old versions of the files stay readable with the old password, in this repository's history and in any copy of it. A new password protects only what is synced from then on.
Do this when the markets are closed, so that no sync runs meanwhile. With `PORTFOLIO_PASSWORD` still the old one:

1. `git pull`
2. `NEW_PASSWORD=… npm run rekey` encrypts every file in `encrypted/` again. It changes nothing unless all of them open.
3. Set `PORTFOLIO_PASSWORD` to the new one.
4. Make a new key for the Google service account (link in README.md), then `npm run encrypt-key -- <downloaded file>`. Delete the downloaded file, and the old key at Google.
5. `npm run data` must still show all the days.
6. Change the `PORTFOLIO_PASSWORD` secret on GitHub (Settings → Secrets and variables → Actions), commit `encrypted/`, and push.

## Go back to the old site
The last version of it is tagged `old-site`. Restore its files in a new commit, and set GitHub → Settings → Pages → Source back to "Deploy from a branch", `main`, `/`.
