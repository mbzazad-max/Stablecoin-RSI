# Stablecoin RSI

The Claude artifact "Stablecoin RSI Forecast" (https://claude.ai/artifact/RwhD7xX5fbguMsi9BmNVST), rebuilt on GitHub and
shown on Cloudflare. Claude only loads data; the original page does all the logic. Statistical estimates from past
behaviour, not financial advice.

- **Address**: none of its own (`workers_dev: false`). It opens at https://dashboards.mbzazad.workers.dev/stablecoin-rsi/
  behind the home site's owner-only login. Refresh controls are at `/api/stablecoin-rsi/`, always behind the login.
- **Page**: `public/index.html` is the artifact page (version 1794646047, read 15 Nov 2026), byte-identical, plus two
  script tags: `shim.js` (feeds the page's own data store from `snapshot.json`, read-only) and `cloud.js` (Refresh
  button and freshness strip). The original is `reference/index.original.html`; every run checks it against
  `reference/PAGE_SHA256SUMS` (`node tools/check_page.js`).
- **Data** (all from `mbzazad-max/market-data`, closed candles only; map in `config/dashboard.json`):

  | Page input | Market-Data series |
  |---|---|
  | BTCUSD 4H | `tv/COINBASE_BTCUSD/4H` (stored history, frozen) then `binance/BTCUSDT/4H` (laptop UPLOAD.bat) |
  | BTCUSD 1D, 1W | `tv/COINBASE_BTCUSD/1D` (frozen) then `binance/BTCUSDT/1D`; weeks from closed days |
  | USDT.D, USDC.D 4H | `tv/CRYPTOCAP_USDT.D/4H`, `tv/CRYPTOCAP_USDC.D/4H` (daily 11:30 TradingView task) |
  | USDT.D, USDC.D 1D, 1W | `tv/CRYPTOCAP_USDT.D/1D`, `tv/CRYPTOCAP_USDC.D/1D` (frozen history, TradingView answer of 13 Nov 2026), then days made from the 4H series (a UTC day counts once its 20:00 candle has closed); weeks from closed days |

  The page asks for the same things in its own Refresh (4H x6,500, 1D x5,000, 1W x520) and works out 8H and 3D itself.
  Weeks are Monday weeks, identical to TradingView's weekly bars. No TradingView calls are made by this repo.
- **Build**: `build/build.js` writes exactly the documents the page's own "Refresh from TradingView" saves
  (`public/snapshot.json`: `snap/meta`, `snap/<id>-<part>`; same order, sizes, parts of 1,500 and rounding) and
  `public/freshness.json`. If no input changed, nothing is rebuilt. A source that cannot be built keeps its last good
  data and is listed (the page shows it as kept from an older refresh).
- **Forecast history log**: on claude.ai the page added a row per card for each new closed candle when it was opened.
  Here `build/log.js` runs the original page in jsdom after each build and applies the page's own rule (only when every
  source built cleanly; one row per new candle; latest 120 kept). The artifact's log was carried over on 15 Nov 2026.
- **Runs** (`.github/workflows/build.yml`): when Market-Data imports new candles for a series it uses (dispatch), daily
  at 01:15 UTC as a safety net after the 11:30/11:40 loads, from the Refresh button, and on a push to main.
  Steps: checksum check, secret check, checkout market-data with MARKET_DATA_TOKEN, build, log, commit, deploy.

**Tests** (jsdom 24 in some folder; Playwright with Chromium for the render test):
- `node tests/parity.js <node_modules>`: the ORIGINAL page's own Refresh in jsdom, answered with the same Market-Data
  candles, vs build.js. 15 Nov 2026: all 21 saved documents identical; the forecasts on all 5 cards (4H, 8H, 1D, 3D, 1W)
  identical.
- `node tests/render.js`: the page in Chromium at desktop and phone width: no errors, no undefined/NaN, nothing past
  a card's border, no sideways scroll.
- Data check, 15 Nov 2026: compared with the artifact's own TradingView data, USDT.D and USDC.D are identical on 4H,
  1D and 1W; BTCUSD is identical up to 13 Nov and about 0.11% apart after it (Coinbase BTCUSD vs Binance BTCUSDT,
  the intended switch).

**Secrets** (repo Settings → Secrets and variables → Actions → Repository secrets): `MARKET_DATA_TOKEN` (token A,
"coin-zones automation"; it also becomes the Worker's GITHUB_TOKEN for the Refresh button), `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID` (32 characters).

## USDT.D only view (20 Nov 2026)

Owner's request. A switch at the top: "USDT.D + USDC.D" (the original page) or "USDT.D only" (`?view=usdt`). `build/usdt_view.js` writes `public/snapshot_usdt.json` = the same documents with USDC.D set to 0 on the USDT.D candle times, so the unchanged page runs every card (RSI(7) swings, BTC level, divergences, weekly forecast) on USDT.D alone over its full history; `shim.js` loads it in that view and `cloud.js` relabels "USDT.D + USDC.D" to "USDT.D" on screen. Study figures quoted in the page text were measured on the sum. The view has its own forecast history (`SNAP=public/snapshot_usdt.json node build/log.js`), from 20 Nov 2026. Page file unchanged.

## Event day caution (30 Nov 2026)

Owner's request, from the backtest in the Trading project doc "Stablecoin Clock FOMC CPI Test". `cloud.js` adds a line under the freshness strip with the next FOMC decision and US CPI release (in your time), and from 24 h before a release until the end of the next UTC day it turns amber ("Event window") and puts an "Event: FOMC / CPI" pill on the 4H, 8H and 1D cards. Reason: those events do not time the RSI(7) turns, but dominance moves about 1.3x more on the day (4H release bar 2.3x on CPI, 1.5x on FOMC), so a new 70 / 30 read set then needs one more close. Dates are listed in `cloud.js` (FOMC from federalreserve.gov, 2027 as revised 12 Nov 2026; CPI from the BLS schedule) through Dec 2027; the line says when they need extending. Page file unchanged.

## Momentum structure (5 Dec 2026)

Owner's request. `cloud.js` adds a "Momentum structure · RSI(7)" box to every card (4H, 8H, 1D, 3D, 1W), for USDT.D (+ USDC.D, following the view) and BTCUSD. A swing high (low) is an RSI(7) close higher (lower) than the 2 closes on each side (3 on the weekly); HH + HL = Up, LH + LL = Down, RSI closing past the last swing high (low) after the opposite structure = Turning up (down), else Mixed. Each box shows the badge, the last 40 candles of RSI with every swing labelled, the last two swing highs and lows, when RSI last broke a swing level, and a past record: at every earlier turn on that timeframe (swings used only from the candle that confirms them, so no look-ahead), how often BTC then moved the expected way 3 and 6 candles later, against any candle. It reads the same snapshot as the page (same series, closed candles, 8H/3D built the same way). Page file unchanged. First live read, 5 Dec 2026: the past record is close to chance on every timeframe (e.g. USDT.D 1D turns up: BTC lower after 6 days 49% vs 46% for any day; weekly turns up: BTC lower only 40% vs 45%), so the box is a momentum read, not a signal on its own.

## BTCUSDT tab (5 Dec 2026)

Owner's request: a BTCUSDT tab with the same cards as USDT.D + USDC.D. The page already handled BTC as a driver (it had a BTC tab before 14 Nov), so this is 4 listed exact-match edits to the original page, applied by `tools/check_page.js` (the build stops if any edit stops matching): `SHOW = ['U', 'B']`, NAME B = 'BTCUSDT', the tab button, and a lede for the B view. `reference/index.original.html` and its checksum are unchanged. Every card (4H, 8H, 1D, 3D, 1W: RSI(7) swings, next 70/30 date and levels, divergences, cascade early warning, tentative weekly forecast, forecast history from 5 Dec) now runs with BTC as the driver on that tab, and the RSI grid and divergence table get a BTCUSDT row. The shared weekly box and the conflict check still use USDT.D + USDC.D only (CORE). The Momentum structure box follows the tab: on BTCUSDT it reads BTC first, with USDT.D (+ USDC.D) as context. Price history: Coinbase BTCUSD to 13 Nov 2026, Binance BTCUSDT after.
