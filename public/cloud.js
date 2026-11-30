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
