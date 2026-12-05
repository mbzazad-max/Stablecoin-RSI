/* Stablecoin RSI on Cloudflare: Refresh button (asks GitHub to rebuild from the newest shared data)
   and a freshness strip listing every data series and reading with how far behind it is. Uses the page's own styles. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  // Controls live at /api/<slug>/ on the home site, which always needs the owner's login.
  var slug = location.pathname.split('/')[1] || '';
  var API = slug ? '/api/' + slug + '/' : 'api/';
  var row = document.querySelector('.rf-card .rf-status');
  var pill = document.createElement('span'); pill.className = 'rf-pill'; pill.id = 'runState'; pill.hidden = true;
  var btn = document.createElement('button'); btn.className = 'rf-btn'; btn.type = 'button'; btn.id = 'ghRefresh'; btn.textContent = 'Refresh'; btn.hidden = true;
  btn.title = 'Ask GitHub to rebuild the dashboard from the newest shared data (closed candles only)';
  if (row) { row.appendChild(pill); row.appendChild(btn); }
  var strip = document.createElement('div'); strip.className = 'rf-banner'; strip.id = 'fresh'; strip.hidden = true;
  var anchor = $('rfBanner'); if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(strip, anchor.nextSibling);

  var t2s = function (s) { if (!s) return '-'; var d = new Date(s * 1000); return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  var NAMES = {};
  function state(text, kind) { pill.hidden = false; pill.className = 'rf-pill ' + (kind || ''); pill.textContent = text; }

  function showFresh(F) {
    var now = Date.now() / 1000;
    var rows = F.series.filter(function (s) { return !s.frozen; }).map(function (s) {
      var behind = s.last_close ? Math.max(0, Math.floor((now - s.last_close) / s.period_s)) : null;
      var st = behind === null ? 'no data yet' : behind === 0 ? 'current' : behind + ' candle' + (behind > 1 ? 's' : '') + ' behind';
      return { label: esc(s.symbol + ' ' + s.tf) + ' <span style="opacity:.75">(' + esc(s.source) + ')</span>', when: t2s(s.last_close), st: st, flag: behind === null || behind > 1 };
    }).concat((F.readings || []).map(function (r) {
      var age = r.fetched_at ? (now - r.fetched_at) / 3600 : null;
      return { label: esc(NAMES[r.id] || r.id), when: t2s(r.fetched_at), st: age === null ? 'no reading yet' : Math.round(age) + ' h old', flag: age === null || age > 30 };
    }));
    var flagged = rows.filter(function (r) { return r.flag; });
    var head = 'Built ' + esc(F.generated) + ' · last check ' + esc(t2s(F.checked_at)) + ' · ' + rows.length + ' inputs, ' +
      (flagged.length ? '<b>' + flagged.length + ' behind</b>' : 'all current');
    if (F.kept && F.kept.length) head += ' · kept last good: ' + F.kept.map(function (k) { return esc(k.id); }).join(', ');
    var body = rows.map(function (r) { return '<tr' + (r.flag ? ' style="font-weight:600"' : '') + '><td style="padding-right:16px">' + r.label + '</td><td style="padding-right:16px">' + esc(r.when) + '</td><td>' + esc(r.st) + '</td></tr>'; }).join('');
    var kept = (F.kept || []).map(function (k) { return '<li>' + esc(k.id) + ': ' + esc(k.why) + '</li>'; }).join('');
    strip.hidden = false;
    strip.className = 'rf-banner' + (flagged.length ? '' : ' ok');
    strip.innerHTML = '<details><summary>' + head + '</summary>' +
      (kept ? '<p style="margin:8px 0 4px">These show their last good version:</p><ul style="margin:0 0 8px">' + kept + '</ul>' : '') +
      '<table style="margin-top:8px;border-collapse:collapse;font-size:12.5px"><thead><tr><th style="text-align:left">Input</th><th style="text-align:left">Last closed candle / reading (your time)</th><th style="text-align:left">Status</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<p style="margin:8px 0 0">' + esc(F.last_result || '') + ' Only closed candles are used, all from Market-Data. BTC: the stored Coinbase BTCUSD history, then your Binance BTCUSDT upload. USDT.D and USDC.D: the daily 11:30 TradingView load (4H); days after their stored daily history are made from those 4H candles, and weeks from the days.</p></details>';
  }
  function loadFresh() {
    return fetch('freshness.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (F) { if (F) showFresh(F); }).catch(function () {});
  }

  var polling = null;
  function poll(startedAt) {
    clearTimeout(polling);
    fetch(API + 'status', { cache: 'no-store', redirect: 'manual', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('no access'); return r.json(); }).then(function (s) {
      btn.hidden = false;
      if (s.status && s.status !== 'completed' && s.status !== 'none') { state('Running…', 'warn'); btn.disabled = true; polling = setTimeout(function () { poll(startedAt || Date.now()); }, 8000); return; }
      btn.disabled = false;
      if (!startedAt) return;
      if (s.conclusion === 'success') { state('Done ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 'ok'); setTimeout(function () { location.reload(); }, 1500); }
      else state('Refresh failed, last good data kept', 'warn');
    }).catch(function () { btn.disabled = false; if (startedAt) state('Could not check progress', 'warn'); else btn.hidden = true; });
  }
  btn.addEventListener('click', function () {
    btn.disabled = true; state('Starting…', '');
    fetch(API + 'refresh', { method: 'POST', redirect: 'manual', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); })
      .then(function () { state('Running…', 'warn'); setTimeout(function () { poll(Date.now()); }, 5000); })
      .catch(function (e) { btn.disabled = false; state('Refresh not started: ' + e.message, 'warn'); });
  });
  loadFresh();
  poll(0);
})();

/* "← Dashboards" link back to the home site, same as the Data check page. Added on Cloudflare only; the page itself is unchanged. */
(function () {
  'use strict';
  var st = document.createElement('style');
  st.textContent = '.dash-back{display:inline-block;font-size:13px;line-height:1.4;color:var(--muted,var(--color-fg-muted,#586878));text-decoration:none;white-space:nowrap}' +
    '.dash-back:hover{text-decoration:underline}.dash-back-row{margin:0 0 6px}';
  document.head.appendChild(st);
  var a = document.createElement('a'); a.className = 'dash-back'; a.href = '/'; a.textContent = '← Dashboards';
  a.title = 'Back to the list of dashboards';
  var host = document.body.firstElementChild;
  while (host && (/^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TITLE|TEMPLATE)$/.test(host.tagName) || getComputedStyle(host).display === 'none')) host = host.nextElementSibling;
  var row = document.createElement('div'); row.className = 'dash-back-row'; row.appendChild(a);
  if (host && host.classList.contains('fx-bar')) { a.style.marginRight = '6px'; host.insertBefore(a, host.firstChild); }
  else if (host) host.insertBefore(row, host.firstChild);
  else document.body.insertBefore(row, document.body.firstChild);
})();

/* View switch (owner, 20 Nov 2026): "USDT.D + USDC.D" (the original page) or "USDT.D only". The USDT.D only view loads
   snapshot_usdt.json (shim.js), in which USDC.D is zero, so the page's own unchanged logic runs on USDT.D alone; the page's
   labels are rewritten from "USDT.D + USDC.D" to "USDT.D" on screen. Study figures quoted in the page text were measured on
   USDT.D + USDC.D. The view keeps its own forecast history, starting 20 Nov 2026. */
(function () {
  'use strict';
  var usdt = /[?&]view=usdt\b/.test(location.search);
  var st = document.createElement('style');
  st.textContent = '.vw-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 8px;font-size:13px}' +
    '.vw-row a{padding:3px 10px;border:1px solid var(--line,#d0d7de);border-radius:999px;text-decoration:none;color:inherit}' +
    '.vw-row a[aria-current]{background:var(--fg,#1f2328);color:var(--bg,#fff);border-color:transparent}' +
    '.vw-note{font-size:12px;opacity:.8;margin:0 0 8px}';
  document.head.appendChild(st);
  var row = document.createElement('div'); row.className = 'vw-row';
  row.innerHTML = '<span>View:</span><a href="./"' + (usdt ? '' : ' aria-current="page"') + '>USDT.D + USDC.D</a><a href="./?view=usdt"' + (usdt ? ' aria-current="page"' : '') + '>USDT.D only</a>';
  var back = document.querySelector('.dash-back-row') || document.querySelector('.dash-back');
  var host = back ? (back.classList.contains('dash-back-row') ? back : back.parentNode) : document.body.firstElementChild;
  host.parentNode.insertBefore(row, host.nextSibling);
  if (!usdt) return;
  var note = document.createElement('p'); note.className = 'vw-note';
  note.textContent = 'USDT.D only: every card uses the same rules on USDT.D alone (USDC.D left out). Hit rates and study figures quoted in the text were measured on USDT.D + USDC.D. Forecast history for this view starts 20 Nov 2026.';
  row.parentNode.insertBefore(note, row.nextSibling);
  var RX = [[/USDT\.D\s*\+\s*USDC\.D/g, 'USDT.D'], [/USDT\s*\+\s*USDC/g, 'USDT'], [/USDT\.D\+USDC\.D/g, 'USDT.D']];
  var fix = function (n) {
    if (n.nodeType === 3) { var v = n.nodeValue, w = v; RX.forEach(function (r) { w = w.replace(r[0], r[1]); }); if (w !== v) n.nodeValue = w; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.tagName) || n === note || n === row) return;
    for (var c = n.firstChild; c; c = c.nextSibling) fix(c);
  };
  fix(document.body); document.title = document.title.replace(/USDT\.D\s*\+\s*USDC\.D/g, 'USDT.D');
  new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
})();

/* Event day caution (owner, 30 Nov 2026). Backtest 2019-2026 (project doc "Stablecoin Clock FOMC CPI Test"): FOMC and US CPI
   days do NOT time RSI(7) turns of USDT.D + USDC.D (turns near events = chance), but dominance moves more on those days
   (daily 1.87% vs 1.43%; the 4H release bar 2.3x normal on CPI, 1.5x on FOMC) and an RSI <=30 extreme set within 2 days of
   an event led BTC lower only 55% of the time (n 11) vs 73% otherwise. So: a strip with the next events, and a caution pill
   on the 4H, 8H and 1D cards from 24 h before a release until the end of the next UTC day. The page's own logic is unchanged.
   Dates: FOMC decision days (14:00 ET) from federalreserve.gov, 2027 as revised 12 Nov 2026 (no decision on 27 Oct 2027,
   December meeting moved to 16-17 Nov); CPI (08:30 ET) from the BLS release schedule. Extend the lists for 2028. */
(function () {
  'use strict';
  var FOMC = ['2026-12-09', '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17'];
  var CPI = ['2026-12-10', '2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14',
    '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'];
  var H = 3600e3;
  // US daylight saving: second Sunday of March to first Sunday of November.
  function nthSunday(y, m, n) { var d = new Date(Date.UTC(y, m, 1)); return 1 + ((7 - d.getUTCDay()) % 7) + 7 * (n - 1); }
  function etToUtc(day, hh, mm) {
    var p = day.split('-').map(Number), y = p[0], m = p[1] - 1, d = p[2];
    var dst = (m > 2 && m < 10) || (m === 2 && d >= nthSunday(y, 2, 2)) || (m === 10 && d < nthSunday(y, 10, 1));
    return Date.UTC(y, m, d, hh + (dst ? 4 : 5), mm);
  }
  var EV = FOMC.map(function (d) { return { kind: 'FOMC', name: 'FOMC decision', t: etToUtc(d, 14, 0) }; })
    .concat(CPI.map(function (d) { return { kind: 'CPI', name: 'US CPI', t: etToUtc(d, 8, 30) }; }))
    .sort(function (a, b) { return a.t - b.t; });
  // caution window: 24 h before the release until the end of the next UTC day (the first daily close after the event day)
  EV.forEach(function (e) { var d = new Date(e.t); e.from = e.t - 24 * H; e.to = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 2); });
  var MOVE = { CPI: 'on CPI the 4H release bar has moved 2.3x a normal bar', FOMC: 'on FOMC the 4H release bar has moved 1.5x a normal bar' };

  var st = document.createElement('style');
  st.textContent = '.ev-strip{margin:0 0 8px;font-size:13px}.ev-strip.quiet{background:none;color:var(--muted);padding:0 2px}' +
    '.ev-strip details summary{cursor:pointer}.ev-strip p{margin:6px 0 0;line-height:1.45}.ev-pill{cursor:help}';
  document.head.appendChild(st);
  var strip = document.createElement('div'); strip.id = 'evStrip';
  var fresh = document.getElementById('fresh'), anchor = fresh || document.getElementById('rfBanner');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(strip, anchor.nextSibling);

  var when = function (t) { return new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  function rel(ms) {
    var h = Math.abs(ms) / H, s = h < 1 ? Math.round(h * 60) + ' min' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' days';
    return ms > 0 ? 'in ' + s : s + ' ago';
  }
  var active = [];
  function update() {
    var now = Date.now();
    active = EV.filter(function (e) { return now >= e.from && now < e.to; });
    var next = EV.filter(function (e) { return e.t > now; }).slice(0, 2);
    var why = '<p>Backtest 2019-2026: FOMC and CPI days do not time the RSI(7) turns (turns near events happen at chance rate), ' +
      'so the forecast dates are unchanged. But dominance moves more on those days (median daily move 1.87% vs 1.43%; the 4H bar that ' +
      'holds the release moves 2.3x normal on CPI, 1.5x on FOMC), with no up or down bias. An RSI extreme set inside this window is ' +
      'noise-prone, especially a new <=30 (greed) reading: within 2 days of an event BTC fell afterwards 55% of the time vs 73% otherwise ' +
      '(small sample). Wait for the next close after the release (4H) or the day after (1D) before trusting a new 70 / 30 read.</p>';
    if (active.length) {
      strip.className = 'rf-banner ev-strip';
      strip.innerHTML = '<details><summary><b>Event window:</b> ' + active.map(function (e) {
        return e.name + ' ' + when(e.t) + ' (' + rel(e.t - now) + ')';
      }).join(' · ') + ' · new 4H / 1D RSI extremes need one more close</summary>' + why + '</details>';
    } else if (next.length) {
      strip.className = 'ev-strip quiet';
      strip.innerHTML = '<details><summary>Next macro events: ' + next.map(function (e) {
        return e.name + ' ' + when(e.t) + ' (' + rel(e.t - now) + ')';
      }).join(' · ') + '</summary>' + why + '</details>';
    } else { strip.className = 'ev-strip quiet'; strip.textContent = 'Event calendar ends ' + when(EV[EV.length - 1].t) + ': extend the dates in cloud.js.'; }
    pills();
  }
  function pills() {
    var cards = document.querySelectorAll('#cards .card');
    for (var i = 0; i < cards.length; i++) {
      var head = cards[i].querySelector('.card-head'), h3 = head && head.querySelector('h3');
      var old = cards[i].querySelector('.ev-pill');
      var on = active.length && h3 && /^(4 hour|8 hour|Daily)\b/.test(h3.textContent);
      if (!on) { if (old) old.remove(); continue; }
      var txt = 'Event: ' + active.map(function (e) { return e.kind; }).join(' + ');
      if (old && old.textContent === txt) continue;
      if (old) old.remove();
      var s = document.createElement('span'); s.className = 'rf-pill warn ev-pill'; s.textContent = txt;
      s.title = active.map(function (e) { return e.name + ' ' + when(e.t) + ': ' + MOVE[e.kind]; }).join('\n') +
        '.\nAn RSI 70 / 30 set now is noise-prone (especially <=30): wait for the next close after the release before trusting it.';
      var box = head.querySelector(':scope > span');
      if (box) box.insertBefore(s, box.firstChild); else head.appendChild(s);
    }
  }
  var cardsEl = document.getElementById('cards');
  if (cardsEl) new MutationObserver(function () { pills(); }).observe(cardsEl, { childList: true });
  update();
  setInterval(update, 5 * 60e3);
})();

/* Momentum structure (owner, 5 Dec 2026): on every card (4H, 8H, 1D, 3D, 1W) a box reads the RSI(7) swing structure of
   USDT.D (+ USDC.D) and of BTCUSD: higher highs / higher lows = momentum up, lower highs / lower lows = down; RSI closing
   past the last swing high (low) after the opposite structure = "turning". A swing high (low) is an RSI(7) close higher
   (lower) than the 2 closes on each side, 3 on the weekly. Closed candles only, the same snapshot and series rules as the
   page (8H and 3D built from 4H and 1D, USDT.D + USDC.D summed on shared times). Each swing is used only from the candle
   that confirms it, so the past record under each reading has no look-ahead. The page file itself is unchanged. */
(function () {
  'use strict';
  var usdt = /[?&]view=usdt\b/.test(location.search);
  var TF = { '4h': { sec: 14400, short: '4H', label: '4 hour' }, '8h': { sec: 28800, short: '8H', label: '8 hour', from: '4h' },
    '1d': { sec: 86400, short: '1D', label: 'Daily' }, '3d': { sec: 259200, short: '3D', label: '3 day', from: '1d' },
    '1w': { sec: 604800, short: '1W', label: 'Weekly' } };
  var SW = { '4h': 2, '8h': 2, '1d': 2, '3d': 2, '1w': 3 }; // closes on each side of a swing
  var H1 = 3, H2 = 6; // past-record horizons, in candles of the card's timeframe
  var NAME = { U: usdt ? 'USDT.D' : 'USDT.D + USDC.D', B: 'BTCUSDT' };
  var P = 7;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fd = function (t, tf) { var d = new Date(t * 1000); return tf === '4h' || tf === '8h' ? d.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }); };
  var st = document.createElement('style');
  st.textContent = '.mom{border:1.5px solid var(--acc);border-radius:9px;padding:10px 12px;display:grid;gap:7px;min-width:0}' +
    '.mom-h{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}.mom-cap{font-size:11.5px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}' +
    '.mom-b{font-size:12.5px;font-weight:600;padding:3px 10px;border-radius:999px;white-space:nowrap}.mom-b.up{background:var(--up-bg);color:var(--up)}.mom-b.dn{background:var(--dn-bg);color:var(--dn)}.mom-b.wk{background:var(--soft);color:var(--muted)}.mom-b.sm{font-size:11px;padding:1px 8px}' +
    '.mom-r{display:grid;grid-template-columns:5.4rem minmax(0,1fr) auto;gap:6px;font-size:12.5px;align-items:baseline}.mom-r>span:first-child{color:var(--muted)}' +
    '.mom-v{font-family:var(--mono);font-size:12px}.mom-v i{font-style:normal;color:var(--muted);font-size:11px}' +
    '.mom-r b{font-family:var(--mono);font-size:11.5px;padding:1px 6px;border-radius:5px}.mom-r b.u{background:var(--up-bg);color:var(--up)}.mom-r b.d{background:var(--dn-bg);color:var(--dn)}' +
    '.mom p{margin:0;font-size:12.5px}.mom .mom-rec{color:var(--muted);font-size:12px}.mom-btc{border-top:1px solid var(--line);padding-top:7px;display:grid;gap:6px}' +
    '.mom-btc .mom-h{justify-content:flex-start}.mom details{font-size:12px;color:var(--muted)}.mom summary{cursor:pointer}';
  document.head.appendChild(st);

  function rsi(c) {
    var out = new Array(c.length).fill(null); if (c.length <= P) return out;
    var g = 0, l = 0, i, d;
    for (i = 1; i <= P; i++) { d = c[i] - c[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
    g /= P; l /= P; out[P] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (i = P + 1; i < c.length; i++) { d = c[i] - c[i - 1]; g = (g * (P - 1) + Math.max(d, 0)) / P; l = (l * (P - 1) + Math.max(-d, 0)) / P; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    return out;
  }
  function align(a, b) { var m = new Map(); b.t.forEach(function (t, i) { m.set(t, b.c[i]); }); var t = [], x = [], y = []; a.t.forEach(function (tt, i) { var v = m.get(tt); if (v != null && isFinite(v) && isFinite(a.c[i])) { t.push(tt); x.push(a.c[i]); y.push(v); } }); return { t: t, a: x, b: y }; }
  function derive(s, sec) { if (!s) return null; var t = [], c = [], cur = null; for (var i = 0; i < s.t.length; i++) { var k = Math.floor(s.t[i] / sec); if (k !== cur) { cur = k; t.push(k * sec); c.push(s.c[i]); } else c[c.length - 1] = s.c[i]; } return { t: t, c: c, at: s.at }; }
  function closedOnly(s, tf) { if (!s) return null; var n = s.t.length; if (!n) return s; var asOf = s.at || Date.now() / 1000; return s.t[n - 1] + TF[tf].sec > asOf ? { t: s.t.slice(0, -1), c: s.c.slice(0, -1), at: s.at } : s; }
  function load(docs) {
    var RAW = {};
    ['T', 'C', 'B'].forEach(function (k) { ['4h', '1d', '1w'].forEach(function (tf) {
      var id = k + '_' + tf, t = [], c = [], at = null, i = 0;
      while (docs['snap/' + id + '-' + i]) { var d = docs['snap/' + id + '-' + i]; t = t.concat(d.t); c = c.concat(d.c); at = d.at ? Date.parse(d.at) / 1000 : at; i++; }
      if (t.length) RAW[id] = { t: t, c: c, at: at };
    }); });
    function raw(k, tf) {
      if (k === 'U') { var a = RAW['T_' + tf], b = RAW['C_' + tf]; if (!a || !b) return null; var al = align(a, b); return { t: al.t, c: al.a.map(function (v, i) { return v + al.b[i]; }), at: Math.min(a.at || Infinity, b.at || Infinity) }; }
      return RAW[k + '_' + tf] || null;
    }
    var S = {};
    ['U', 'B'].forEach(function (k) { Object.keys(TF).forEach(function (tf) { S[k + '_' + tf] = closedOnly(TF[tf].from ? derive(raw(k, TF[tf].from), TF[tf].sec) : raw(k, tf), tf); }); });
    return S;
  }
  /* Walk forward through the closed candles. A swing at p is known from candle p + w. State at each candle uses only
     swings known by then: the last two swing highs and lows and whether RSI has since closed past the latest one. */
  function structure(s, tf) {
    var w = SW[tf], r = rsi(s.c), n = r.length, H = [], L = [], states = new Array(n).fill(null);
    var up = -1, dn = -1, from = -1;
    function reset(i) { from = Math.max(H.length ? H[H.length - 1] : -1, L.length ? L[L.length - 1] : -1); up = dn = -1; for (var j = from + 1; j <= i; j++) mark(j); }
    function mark(j) { if (up < 0 && H.length && r[j] > r[H[H.length - 1]]) up = j; if (dn < 0 && L.length && r[j] < r[L[L.length - 1]]) dn = j; }
    for (var i = 0; i < n; i++) {
      var p = i - w, added = false;
      if (p - w >= 0 && r[p - w] != null) {
        var mx = -Infinity, mn = Infinity, lmx = -Infinity, lmn = Infinity;
        for (var j = p - w; j <= p + w; j++) { if (j !== p) { mx = Math.max(mx, r[j]); mn = Math.min(mn, r[j]); } if (j < p) { lmx = Math.max(lmx, r[j]); lmn = Math.min(lmn, r[j]); } }
        if (r[p] >= mx && r[p] > lmx) { H.push(p); added = true; }
        if (r[p] <= mn && r[p] < lmn) { L.push(p); added = true; }
      }
      if (r[i] == null) continue;
      if (added) reset(i); else mark(i);
      if (H.length < 2 || L.length < 2) continue;
      var h2 = H[H.length - 1], h1 = H[H.length - 2], l2 = L[L.length - 1], l1 = L[L.length - 2];
      var hl = r[h2] > r[h1] ? 'HH' : 'LH', ll = r[l2] > r[l1] ? 'HL' : 'LL', d, cls, brk = null;
      if (up >= 0 && (dn < 0 || up > dn)) { d = ll === 'HL' ? 'Up' : 'Turning up'; cls = 1; brk = { side: 'above', lvl: h2, at: up }; }
      else if (dn >= 0) { d = hl === 'LH' ? 'Down' : 'Turning down'; cls = -1; brk = { side: 'below', lvl: l2, at: dn }; }
      else if (hl === 'HH' && ll === 'HL') { d = 'Up'; cls = 1; }
      else if (hl === 'LH' && ll === 'LL') { d = 'Down'; cls = -1; }
      else { d = 'Mixed'; cls = 0; }
      states[i] = { d: d, cls: cls, h: [h1, h2], l: [l1, l2], hl: hl, ll: ll, brk: brk };
    }
    // when the current direction began (first candle of the current cls run)
    var since = n - 1; while (since > 0 && states[since - 1] && states[n - 1] && states[since - 1].cls === states[n - 1].cls) since--;
    return { s: s, r: r, H: H, L: L, states: states, now: states[n - 1], since: since, tf: tf };
  }
  /* Past record: candles where the direction changed to up (or down); BTC's move H1 and H2 candles later, against
     the same move from any candle. For USDT.D a turn up is read as BTC down. */
  function record(a, btc, k) {
    var bm = new Map(); btc.t.forEach(function (t, i) { bm.set(t, i); });
    var cls = a.now ? a.now.cls : 0; if (!cls) return null;
    var want = k === 'U' ? -cls : cls; // BTC direction this reading points to
    var ev = [], base = [], prev = null;
    for (var i = 0; i < a.states.length; i++) {
      var stt = a.states[i]; if (!stt) { prev = null; continue; }
      var bi = bm.get(a.s.t[i]);
      if (bi != null && bi + H2 < btc.c.length) {
        var m2 = btc.c[bi + H2] / btc.c[bi] - 1, m1 = btc.c[bi + H1] / btc.c[bi] - 1;
        base.push(m2);
        if (prev !== null && stt.cls === cls && prev !== cls) ev.push({ m1: m1, m2: m2 });
      }
      prev = stt.cls;
    }
    var share = function (arr, f) { return arr.length ? arr.filter(function (x) { return Math.sign(f(x)) === want; }).length / arr.length : null; };
    var med = function (arr) { if (!arr.length) return null; var b = arr.slice().sort(function (x, y) { return x - y; }); var m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
    return { n: ev.length, p1: share(ev, function (x) { return x.m1; }), p2: share(ev, function (x) { return x.m2; }), base: share(base, function (x) { return x; }), med: med(ev.map(function (x) { return x.m2; })), want: want };
  }
  var pc = function (x) { return Math.round(x * 100) + '%'; };
  var sp = function (x) { return (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%'; };
  function badge(d, sm) { var c = /up/i.test(d) ? 'up' : /down/i.test(d) ? 'dn' : 'wk'; var ar = { 'Up': '▲', 'Turning up': '↗', 'Down': '▼', 'Turning down': '↘' }[d] || '◆'; return '<span class="mom-b ' + c + (sm ? ' sm' : '') + '">' + ar + ' ' + d + '</span>'; }
  function chart(a) {
    var r = a.r, n = r.length - 1, N = Math.min(40, n), s = n - N + 1, W = 320, Hh = 92, pad = 8;
    var x = function (i) { return pad + (i - s) * (W - 2 * pad) / (N - 1); }, y = function (v) { return Hh - 6 - (v / 100) * (Hh - 16); };
    var pts = []; for (var i = s; i <= n; i++) if (r[i] != null) pts.push(x(i).toFixed(1) + ',' + y(r[i]).toFixed(1));
    var o = ['<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="100%" style="display:block;max-width:100%" role="img" aria-label="RSI(7) with swing highs and lows">',
      '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y(70).toFixed(1) + '" y2="' + y(70).toFixed(1) + '" stroke="var(--warn)" stroke-dasharray="3 3"/>',
      '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y(30).toFixed(1) + '" y2="' + y(30).toFixed(1) + '" stroke="var(--acc)" stroke-dasharray="3 3"/>'];
    var b = a.now && a.now.brk;
    if (b && b.lvl >= s) o.push('<line x1="' + x(b.lvl).toFixed(1) + '" x2="' + (W - pad) + '" y1="' + y(r[b.lvl]).toFixed(1) + '" y2="' + y(r[b.lvl]).toFixed(1) + '" stroke="var(--muted)"/>');
    o.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--ink)" stroke-width="1.6"/>');
    [[a.H, 'H'], [a.L, 'L']].forEach(function (z) {
      z[0].forEach(function (p, k) {
        if (p < s || k === 0) return; var q = z[0][k - 1];
        var lab = z[1] === 'H' ? (r[p] > r[q] ? 'HH' : 'LH') : (r[p] > r[q] ? 'HL' : 'LL'), col = /HH|HL/.test(lab) ? 'var(--up)' : 'var(--dn)';
        o.push('<circle cx="' + x(p).toFixed(1) + '" cy="' + y(r[p]).toFixed(1) + '" r="2.6" fill="' + col + '"/><text x="' + x(p).toFixed(1) + '" y="' + (y(r[p]) + (z[1] === 'H' ? -6 : 12)).toFixed(1) + '" font-size="9" text-anchor="middle" fill="' + col + '" font-family="var(--mono)" font-weight="600">' + lab + '</text>');
      });
    });
    o.push('<circle cx="' + x(n).toFixed(1) + '" cy="' + y(r[n]).toFixed(1) + '" r="3.2" fill="var(--ink)"/></svg>');
    return o.join('');
  }
  var fs = function (t, tf) { var d = new Date(t * 1000); return tf === '4h' || tf === '8h' ? d.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: '2-digit' }); };
  function rows(a) {
    var r = a.r, t = a.s.t, z = a.now, tf = a.tf, fd = fs, chip = function (l) { return '<b class="' + (/HH|HL/.test(l) ? 'u' : 'd') + '">' + l + '</b>'; };
    return '<div class="mom-r"><span>Swing highs</span><span class="mom-v">' + r[z.h[0]].toFixed(1) + ' <i>' + esc(fd(t[z.h[0]], tf)) + '</i> → ' + r[z.h[1]].toFixed(1) + ' <i>' + esc(fd(t[z.h[1]], tf)) + '</i></span>' + chip(z.hl) + '</div>' +
      '<div class="mom-r"><span>Swing lows</span><span class="mom-v">' + r[z.l[0]].toFixed(1) + ' <i>' + esc(fd(t[z.l[0]], tf)) + '</i> → ' + r[z.l[1]].toFixed(1) + ' <i>' + esc(fd(t[z.l[1]], tf)) + '</i></span>' + chip(z.ll) + '</div>';
  }
  function nowLine(a) {
    var r = a.r, t = a.s.t, z = a.now, n = r.length - 1, tf = a.tf;
    var head = 'Now <b>' + r[n].toFixed(1) + '</b>';
    if (z.brk) return head + ': closed ' + z.brk.side + ' the last swing ' + (z.brk.side === 'above' ? 'high' : 'low') + ' (' + r[z.brk.lvl].toFixed(1) + ') on the ' + esc(fd(t[z.brk.at], tf)) + ' candle.';
    return head + ': inside the last swing range (' + r[z.l[1]].toFixed(1) + ' – ' + r[z.h[1]].toFixed(1) + ').';
  }
  function recLine(a, rec, k) {
    if (!rec) return '<p class="mom-rec">No direction to test while the structure is mixed.</p>';
    var T = TF[a.tf].short, dirWord = rec.want > 0 ? 'higher' : 'lower', turn = a.now.cls > 0 ? 'up' : 'down';
    if (rec.n < 10) return '<p class="mom-rec">Past record: only ' + rec.n + ' past turns ' + turn + ' on the ' + T + ', too few for odds.</p>';
    return '<p class="mom-rec">Past record (' + rec.n + ' turns ' + turn + (k === 'U' ? ' in ' + esc(NAME.U) : '') + '): BTC was ' + dirWord + ' ' + H1 + ' candles later <b>' + pc(rec.p1) + '</b> and ' + H2 + ' candles later <b>' + pc(rec.p2) + '</b> of the time (any candle: ' + pc(rec.base) + '); median BTC move after ' + H2 + ' candles ' + sp(rec.med) + '. <b>' + (rec.p2 - rec.base >= 0.05 ? 'Better than usual.' : rec.p2 - rec.base <= -0.05 ? 'Worse than usual: BTC more often went the other way.' : 'About the same as any candle: no edge on its own.') + '</b></p>';
  }
  function box(S, tf, v) {
    var u = S['U_' + tf], b = S['B_' + tf]; if (!u || !b) return '';
    var U = structure(u, tf), Bt = structure(b, tf);
    var main = v === 'B' ? Bt : U, ctx = v === 'B' ? U : Bt, mk = v === 'B' ? 'B' : 'U', ck = v === 'B' ? 'U' : 'B';
    if (!main.now) return '<section class="mom" data-view="' + mk + '"><div class="mom-h"><span class="mom-cap">Momentum structure · RSI(7)</span></div><p class="mom-rec">Lacks confirmation: fewer than two swing highs and lows in the closed candles.</p></section>';
    var since = main.now.brk && main.now.brk.at === main.since ? '' : ' Direction ' + (main.since < main.r.length - 1 ? 'since the ' + esc(fd(main.s.t[main.since], tf)) + ' candle' : 'from the latest candle') + '.';
    var html = '<section class="mom" data-mom="' + tf + '" data-view="' + mk + '"><div class="mom-h"><span class="mom-cap">Momentum structure · RSI(7)' + (mk === 'B' ? ' · ' + esc(NAME.B) : '') + '</span>' + badge(main.now.d) + '</div>' +
      chart(main) + rows(main) + '<p>' + nowLine(main) + since + '</p>' + recLine(main, record(main, b, mk), mk);
    if (ctx.now) html += '<div class="mom-btc"><div class="mom-h"><span class="mom-cap">' + esc(NAME[ck]) + '</span>' + badge(ctx.now.d, true) + '</div>' + rows(ctx) + '<p>' + nowLine(ctx) + '</p>' + recLine(ctx, record(ctx, b, ck), ck) + '</div>';
    html += '<details><summary>How to read this</summary><p style="margin:6px 0 0">A swing high (low) is an RSI(7) close higher (lower) than the ' + SW[tf] + ' closes on each side, closed candles only, so the latest swing is known ' + SW[tf] + ' candles after it. Higher highs + higher lows = momentum up; lower highs + lower lows = down. RSI closing past the last swing high (low) after the opposite structure = turning. For ' + esc(NAME.U) + ', momentum up means money moving into stablecoins (risk-off, pressure on BTC); for BTC, momentum up is simply BTC strength. The past record counts every earlier turn on this timeframe, using only swings known at the time, and checks BTC 3 and 6 candles later. Statistics from past behaviour, not financial advice.</p></details></section>';
    return html;
  }
  var LBL = {}; Object.keys(TF).forEach(function (tf) { LBL[TF[tf].label] = tf; });
  var CACHE = {};
  function curView() { var b = document.querySelector('#tabs button[aria-selected="true"]'); return b && b.dataset.v === 'B' ? 'B' : 'U'; }
  function place(S) {
    var v = curView();
    document.querySelectorAll('article.card').forEach(function (card) {
      var old = card.querySelector('.mom'); if (old && old.dataset.view === v) return; if (old) old.remove();
      var h = card.querySelector('.card-head h3'); if (!h) return;
      var m = /^(.+?) · RSI\(7\)/.exec(h.textContent.trim()); var tf = m && LBL[m[1]]; if (!tf) return;
      var key = v + '_' + tf;
      var html = CACHE[key] != null ? CACHE[key] : (CACHE[key] = (function () { try { return box(S, tf, v); } catch (e) { console.warn('momentum', tf, e); return ''; } })());
      if (!html) return;
      var anchor = card.querySelector(':scope > .divline') || card.querySelector(':scope > .card-head');
      anchor.insertAdjacentHTML('afterend', html);
    });
  }
  fetch(usdt ? 'snapshot_usdt.json' : 'snapshot.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return; var S = load(j.docs);
    place(S);
    new MutationObserver(function () { place(S); }).observe(document.body, { childList: true, subtree: true });
  }).catch(function (e) { console.warn('momentum', e); });
})();
