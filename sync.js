const fs = require('fs');
const path = require('path');
const dns = require('dns');
const { encrypt, decrypt } = require('./scripts/crypto-utils');
const { problems } = require('./scripts/check-sync');
const { saveDay } = require('./scripts/day-files');
const { fetchGoogleSheetsData, fetchFormulas } = require('./scripts/sync-google-sheets');
const { updateBenchmarks } = require('./scripts/benchmark-fetcher');

// Prefer IPv4 first to avoid IPv6 connection timeouts on CI/GitHub Actions runners
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}

const ROOT_DIR = __dirname;
const ENCRYPTED_DIR = path.join(ROOT_DIR, 'encrypted');
const HOLDINGS_ENC = path.join(ENCRYPTED_DIR, 'holdings.enc');
const HISTORY_ENC = path.join(ENCRYPTED_DIR, 'history.enc');
const SHEET_ENC = path.join(ENCRYPTED_DIR, 'sheet.enc');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const open = (file, password) => fs.existsSync(file) ? decrypt(readJson(file), password) : null;

/** Keeps a copy of the sheet as it was typed, for `npm run restore`. Written only when something was edited. */
async function backUpSheet(tabs, password) {
  const formulas = await fetchFormulas(password);
  if (JSON.stringify(open(SHEET_ENC, password)?.formulas) === JSON.stringify(formulas)) return;
  fs.writeFileSync(SHEET_ENC, JSON.stringify(encrypt({ savedAt: new Date().toISOString(), formulas, values: tabs }, password, { gzip: true }), null, 2));
  log('The sheet was edited: saved a copy in encrypted/sheet.enc.');
}

function log(msg) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${msg}`);
}

async function syncPortfolio(password = process.env.PORTFOLIO_PASSWORD || process.argv[2], maxRetries = 3) {
  if (!password) {
    console.error('Error: PORTFOLIO_PASSWORD environment variable or argument is required.');
    process.exit(1);
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      log(`Starting portfolio synchronization (attempt ${attempt}/${maxRetries})...`);
      log('Checking public market APIs for latest ETF prices...');

      const { holdings, history, tabs } = await fetchGoogleSheetsData(password);

      // Never replace good data with what a broken sheet gives.
      const found = problems({ holdings: open(HOLDINGS_ENC, password), history: open(HISTORY_ENC, password) }, { holdings, history, tabs });
      if (found.length && process.env.ACCEPT_CHANGES !== 'true') {
        throw new Error(`The sheet looks broken, nothing was saved: ${found.join('; ')}. If this is right, run the workflow by hand with "accept" ticked.`);
      }

      if (!fs.existsSync(ENCRYPTED_DIR)) {
        fs.mkdirSync(ENCRYPTED_DIR, { recursive: true });
      }

      // 1. Encrypt Holdings
      const encHoldings = encrypt(holdings, password);
      fs.writeFileSync(HOLDINGS_ENC, JSON.stringify(encHoldings, null, 2));

      // 2. Encrypt History
      const encHistory = encrypt(history, password);
      fs.writeFileSync(HISTORY_ENC, JSON.stringify(encHistory, null, 2));

      // 3. Update Public ETF Benchmark Performance
      try {
        const startDate = history?.[0]?.date || '2024-08-23';
        log(`Fetching public ETF benchmarks since inception (${startDate})...`);
        await updateBenchmarks(startDate);
        log('Benchmark metrics successfully recorded in data/benchmarks.json.');
      } catch (benchErr) {
        console.warn('Benchmark update non-fatal warning:', benchErr.message);
      }

      // 4. Update Sync Status Metadata
      const DATA_DIR = path.join(ROOT_DIR, 'data');
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const syncInfo = {
        lastSynced: new Date().toISOString()
      };
      fs.writeFileSync(path.join(DATA_DIR, 'sync.json'), JSON.stringify(syncInfo, null, 2));
      // 5. Today's own file, which stays
      saveDay({
        t: syncInfo.lastSynced,
        holdings,
        fx: readJson(path.join(DATA_DIR, 'fx.json')).usdCadRate,
        xeqt: readJson(path.join(DATA_DIR, 'benchmarks.json')).benchmarks.XEQT
      }, password);

      // 6. The sheet itself
      try {
        await backUpSheet(tabs, password);
      } catch (e) {
        console.warn('::warning::Could not back up the sheet:', e.message);
      }
      log(`Sync status recorded in data/sync.json (${syncInfo.lastSynced}).`);

      log('Sync completed successfully. Encrypted data and benchmarks updated with live market quotes.');
      return;
    } catch (err) {
      const causeMsg = err.cause ? ` (cause: ${err.cause.message || err.cause})` : '';
      console.error(`[Sync] Attempt ${attempt}/${maxRetries} failed:`, err.message + causeMsg);

      if (attempt < maxRetries) {
        const delay = 4000 * attempt;
        log(`Waiting ${delay / 1000}s before retrying sync...`);
        await new Promise(r => setTimeout(r, delay));
      } else {
        if (err.stack) {
          console.error(err.stack);
        }
        process.exit(1);
      }
    }
  }
}

if (require.main === module) {
  syncPortfolio();
}

module.exports = { syncPortfolio };
