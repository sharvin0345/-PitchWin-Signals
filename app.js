(function () {
  "use strict";
  var DEMO = /[?&]demo=1/.test(location.search);
  var SRC = DEMO ? "demo-signals.json" : "signals.json";
  var data = null, filter = "all", mkt = "all", chartSym = "XAUUSD", cached = null;
  var MK = { XAUUSD: { name: "Gold", unit: "pips", pip: 0.1, dg: 2, cls: "xau", tv: "OANDA:XAUUSD", lot: 100 }, NAS100: { name: "NASDAQ-100", unit: "points", pip: 1, dg: 1, cls: "nas", tv: "OANDA:NAS100USD", lot: null } };
  var ORDER = ["XAUUSD", "NAS100"];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var num = function (x, d) { return Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); };
  var px = function (s, x) { return x == null ? "–" : num(x, (MK[s] || MK.XAUUSD).dg); };
  var sgn = function (x, t) { return x > t ? "+" : x < -t ? "−" : ""; };
  var R = function (r) { return r == null ? "–" : sgn(r, 0.005) + num(Math.abs(r), 2) + "R"; };
  var U = function (s, u) { return u == null ? "–" : sgn(u, 0.5) + Math.abs(Math.round(u)).toLocaleString("en-US") + " " + MK[s].unit; };
  var cls = function (r) { return r == null ? "flat" : r > 0.05 ? "pos" : r < -0.05 ? "neg" : "flat"; };
  var ico = function (n) { return '<svg><use href="#i-' + n + '"/></svg>'; };
  var tag = function (s) { return '<span class="stag ' + MK[s].cls + '"><i class="sd ' + MK[s].cls + '"></i>' + s + "</span>"; };
  var dirName = function (d) { return d === "BUY" ? "Buy" : "Sell"; };
  function myt(iso, withDay) {
    if (!iso) return "–";
    var o = { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit", hour12: false };
    if (withDay) { o.weekday = "short"; o.day = "numeric"; o.month = "short"; }
    return new Date(iso).toLocaleString("en-GB", o).replace(",", "") + " MYT";
  }
  function dayLabel(day) { return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }); }
  var WHY = { tp3: "TP3 hit", tp2_be: "TP2 hit, rest at entry", tp1_be: "TP1 hit, rest at entry", sl: "Stop loss", eod: "Closed 16:00 NY" };
  var QUIET = { not_filled: "Not filled", no_breakout: "No breakout", invalidated: "Cancelled before fill" };

  // ---- next NY open: next Mon–Fri 09:30 America/New_York
  function nextOpen() {
    if (cached && cached.getTime() > Date.now()) return cached;
    var fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    var t = new Date(); t.setSeconds(0, 0); t = new Date(t.getTime() + 60000);
    for (var i = 0; i < 60 * 24 * 8; i++) {
      var parts = fmt.formatToParts(t), g = function (k) { return parts.filter(function (p) { return p.type === k; })[0].value; };
      if (/^(Mon|Tue|Wed|Thu|Fri)$/.test(g("weekday")) && Number(g("hour") === "24" ? "0" : g("hour")) === 9 && Number(g("minute")) === 30) { cached = t; return t; }
      t = new Date(t.getTime() + 60000);
    }
    return null;
  }
  function nextLabel(d) { return d ? d.toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "") + " MYT" : "the next New York open"; }
  function tick() {
    var d = nextOpen(); if (!d) return;
    var s = Math.max(0, Math.floor((d.getTime() - Date.now()) / 1000));
    var v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
    document.querySelectorAll(".count").forEach(function (el) { var b = el.querySelectorAll("b"); for (var i = 0; i < 4; i++) b[i].textContent = i === 0 ? v[0] : String(v[i]).padStart(2, "0"); });
  }

  // ---- data helpers
  function rows(s) { return data.signals.filter(function (r) { return !s || s === "all" || r.symbol === s; }); }
  function latest(s) { return rows(s).sort(function (a, b) { return a.day < b.day ? 1 : -1; })[0]; }
  var isLive = function (r) { return r && (r.state === "waiting" || r.state === "pending" || r.state === "open"); };
  function lvBox(c, label, val, sm) { return '<div class="' + c + '"><span><i></i>' + label + "</span><b>" + val + "</b>" + (sm ? '<div class="sm">' + sm + "</div>" : "") + "</div>"; }
  function levels(r, open) {
    var s = r.symbol, buy = r.direction === "BUY", hits = r.tp_hits || 0, ru = r.risk_units;
    var tp = function (k) { var done = hits >= k; return lvBox(done ? "b done" : "", "TP" + k + (done ? " ✓" : "") + " · " + k + "R", px(s, r["tp" + k]), "+" + Math.round(ru * k).toLocaleString("en-US") + " " + MK[s].unit); };
    return '<div class="lv lv6">' + lvBox("o", "OR high", px(s, r.or_high)) + lvBox("o", "OR low", px(s, r.or_low)) +
      lvBox(buy ? "b" : "s", "50% Fib entry", px(s, r.entry), (open ? "Filled " + myt(r.filled_at) : dirName(r.direction) + " limit")) +
      lvBox("g", hits ? "Stop (entry)" : "Stop loss", px(s, r.sl_now != null ? r.sl_now : r.sl), Math.round(ru).toLocaleString("en-US") + " " + MK[s].unit) +
      tp(1) + tp(2) + tp(3) + lvBox("", buy ? "Breakout high" : "Breakout low", px(s, r.leg_extreme), (r.fib_updates ? r.fib_updates + " Fib update" + (r.fib_updates > 1 ? "s" : "") : "5m close " + px(s, r.breakout_close))) + "</div>";
  }
  // ---- active card per market
  function card(s) {
    var r = latest(s), h = '<div class="card status mk-' + MK[s].cls + '">';
    var top = function (chip) { return '<div class="st-top">' + chip + tag(s) + "</div>"; };
    if (!isLive(r)) {
      var nx = nextOpen();
      h += top('<span class="chip">' + ico("clock") + "Next NY open</span>");
      h += '<div class="st-title">Waiting for 09:30 New York</div><p class="st-sub">The opening range is marked from the first 15-minute candle, then we watch for a 5m breakout close.</p>';
      h += '<div class="count"><div><b>0</b><span>Days</span></div><div><b>00</b><span>Hrs</span></div><div><b>00</b><span>Min</span></div><div><b>00</b><span>Sec</span></div></div>';
      h += '<div class="when">' + ico("clock") + "<span>Opening range from <b>" + esc(nextLabel(nx)) + "</b></span></div>";
      if (r) h += '<div class="runbar"><span>Latest <b>' + esc(dayLabel(r.day)) + "</b></span><span>" + (r.state === "closed" ? "<b>" + dirName(r.direction) + "</b> · " + esc(WHY[r.result] || "Closed") + ' · <b class="' + cls(r.result_r) + '">' + R(r.result_r) + "</b>" : esc(QUIET[r.state] || r.status)) + "</span></div>";
      return [h + "</div>", 0];
    }
    if (r.state === "waiting") {
      h += top('<span class="chip">' + ico("pulse") + "Range set</span>");
      h += '<div class="st-title">Watching for a 5m close outside</div><p class="st-sub">Opening range ' + esc(myt(r.or_set_at, true)) + ". Close above → buy setup, close below → sell setup.</p>";
      h += '<div class="lv">' + lvBox("b", "OR high · buy above", px(s, r.or_high)) + lvBox("s", "OR low · sell below", px(s, r.or_low)) + lvBox("", "Range", Math.round((r.or_high - r.or_low) / MK[s].pip).toLocaleString("en-US") + " " + MK[s].unit) + lvBox("", "Breakouts until", myt(r.breakout_until).replace(" MYT", ""), "12:00 NY") + "</div>";
    } else {
      var open = r.state === "open", buy = r.direction === "BUY";
      h += top(open ? '<span class="chip ' + (buy ? "pos" : "neg") + '">' + ico(buy ? "up" : "down") + dirName(r.direction) + " running</span>" : '<span class="chip">' + ico("pulse") + dirName(r.direction) + " limit live</span>");
      h += '<div class="st-title">' + (open ? dirName(r.direction) + " from " + px(s, r.entry) : dirName(r.direction) + " limit at " + px(s, r.entry)) + "</div>";
      h += '<p class="st-sub">' + (open ? "Filled " + esc(myt(r.filled_at, true)) + (r.tp_hits ? " · TP" + r.tp_hits + " hit, stop at entry" : "") : "5m breakout close " + esc(myt(r.breakout_at, true)) + " · waiting for the 50% pullback") + "</p>";
      h += levels(r, open);
    }
    h += '<div class="runbar"><span>Close by <b>' + esc(myt(r.close_by, true)) + "</b></span><span>Split into <b>3 parts</b>, one per TP</span></div>";
    return [h + "</div>", 1];
  }
  // ---- stats
  function statBox(label, val, sm, c) { return '<div class="stat' + (c ? " " + c : "") + '"><span>' + label + "</span><b>" + val + "</b><small>" + sm + "</small></div>"; }
  function stats() {
    var S = data.summary || {}, sums = data.summaries || {}, h = "";
    h += statBox("Net result", '<span class="' + cls(S.net_r) + '">' + R(S.net_r) + "</span>", "Both markets, " + (S.trades || 0) + " trades", "hero-s");
    h += statBox("Win rate", S.win_rate == null ? "–" : S.win_rate + "%", (S.wins || 0) + " wins · " + (S.losses || 0) + " losses");
    h += statBox("Profit factor", S.profit_factor == null ? "–" : num(S.profit_factor, 2), "Gross win ÷ gross loss (R)");
    h += statBox("Sessions", S.sessions || 0, (S.setups || 0) + " setups · " + (S.not_filled || 0) + " not filled");
    $("stats").innerHTML = h;
    $("perfSince").textContent = S.since ? "Since " + dayLabel(S.since) : "";
    $("split").innerHTML = ORDER.map(function (s) {
      var x = sums[s] || {};
      return '<div class="sp"><div class="sp-h">' + tag(s) + '<b class="' + cls(x.net_r) + '">' + R(x.net_r) + "<small>" + U(s, x.net_units) + "</small></b></div>" +
        '<div class="sp-g"><div><span>Trades</span><b>' + (x.trades || 0) + "</b></div><div><span>Win rate</span><b>" + (x.win_rate == null ? "–" : x.win_rate + "%") + "</b></div><div><span>W / L</span><b>" + (x.wins || 0) + " / " + (x.losses || 0) + "</b></div><div><span>TP3 hits</span><b>" + (x.tp3 || 0) + "</b></div></div></div>";
    }).join("");
  }
  // ---- results feed
  function det(label, val) { return "<div><span>" + label + "</span><b>" + val + "</b></div>"; }
  function feed() {
    var done = rows(mkt).filter(function (r) { return !isLive(r); }).sort(function (a, b) { return (a.closed_at || a.day) < (b.closed_at || b.day) ? 1 : -1; });
    var tr = done.filter(function (r) { return r.state === "closed"; }).filter(function (r) { return filter === "all" || (filter === "win" ? r.result_r > 0.05 : r.result_r < -0.05); });
    var qt = done.filter(function (r) { return r.state !== "closed"; });
    $("feed").innerHTML = tr.length ? tr.map(function (r) {
      var s = r.symbol, c = cls(r.result_r);
      return '<details class="row"><summary><span class="ic ' + c + '">' + ico(r.direction === "BUY" ? "up" : "down") + '</span><span class="ttl"><b>' + dirName(r.direction) + " " + tag(s) + "</b><span>" + esc(dayLabel(r.day)) + " · " + esc(WHY[r.result] || "Closed") + " · entry " + px(s, r.entry) + '</span></span><span class="pp"><b class="' + c + '">' + R(r.result_r) + "</b><small>" + U(s, r.result_units) + '</small></span><svg class="chev"><use href="#i-chev"/></svg></summary>' +
        '<div class="det">' + det("Opening range", px(s, r.or_low) + " – " + px(s, r.or_high)) + det("5m breakout close", px(s, r.breakout_close) + " · " + myt(r.breakout_at)) +
        det("50% Fib entry", px(s, r.entry) + " · filled " + myt(r.filled_at)) + det("Stop loss", px(s, r.sl) + " · " + Math.round(r.risk_units).toLocaleString("en-US") + " " + MK[s].unit) +
        det("TP1 / TP2 / TP3", px(s, r.tp1) + " / " + px(s, r.tp2) + " / " + px(s, r.tp3)) + det("Exit", px(s, r.exit) + " · " + myt(r.closed_at)) +
        det("Breakout extreme", px(s, r.leg_extreme) + (r.fib_updates ? " (" + r.fib_updates + " Fib update" + (r.fib_updates > 1 ? "s" : "") + ")" : "")) + det("Best move", "+" + Math.round(r.ran_units || 0).toLocaleString("en-US") + " " + MK[s].unit) + "</div></details>";
    }).join("") : '<div class="empty"><b>No ' + (filter === "all" ? "closed trades" : filter === "win" ? "wins" : "losses") + " yet</b>" + (DEMO ? "" : 'Results appear here after each New York session. <a href="?demo=1">See the replay</a>') + "</div>";
    $("quiet").innerHTML = qt.length && filter === "all" ? '<details class="quiet"><summary>' + qt.length + " session" + (qt.length > 1 ? "s" : "") + ' without a trade<svg class="chev"><use href="#i-chev"/></svg></summary>' + qt.map(function (r) {
      var s = r.symbol;
      return '<div class="q"><b>' + tag(s) + " " + esc(dayLabel(r.day)) + "</b><em>" + esc(QUIET[r.state] || r.state) + "</em><span>OR " + px(s, r.or_low) + " – " + px(s, r.or_high) + (r.entry ? " · " + dirName(r.direction) + " limit " + px(s, r.entry) : "") + "</span></div>";
    }).join("") + "</details>" : "";
  }
  // ---- lot guide
  function lotRender() {
    var s = $("ls").value, el = $("lotout"), eq = parseFloat(String($("eq").value).replace(/[^0-9.]/g, "")), rk = parseFloat($("rk").value);
    $("ppl").style.display = s === "NAS100" ? "" : "none";
    var r = data && rows(s).filter(function (x) { return x.risk; }).sort(function (a, b) { return a.day < b.day ? 1 : -1; })[0];
    if (!r) { el.innerHTML = '<div class="gd"><span>Lot per part</span><b>–</b><small>Appears with the first ' + s + " setup</small></div>"; return; }
    var perLot = s === "XAUUSD" ? 100 : parseFloat(String($("pv").value).replace(/[^0-9.]/g, "")) || 0;
    var ok = eq > 0 && perLot > 0, risk = eq * rk, lossPerLot = r.risk * perLot;
    var total = ok ? Math.floor(risk / lossPerLot * 100 + 1e-9) / 100 : 0, part = ok ? Math.floor(risk / lossPerLot / 3 * 100 + 1e-9) / 100 : 0;
    el.innerHTML = '<div class="gd"><span>Lot per part</span><b>' + (ok ? (part >= 0.01 ? part.toFixed(2) : total >= 0.01 ? "0.01" : "–") : "–") + "</b><small>" +
      (!ok ? "Enter your equity" : part >= 0.01 ? "× 3 parts = " + (part * 3).toFixed(2) + " lot" : total >= 0.01 ? "One 0.01 lot only, close at TP1 or TP2" : "Below 0.01: equity too small") + "</small></div>" +
      "<div><span>Stop distance</span><b>" + px(s, r.risk) + "</b><small>" + Math.round(r.risk_units).toLocaleString("en-US") + " " + MK[s].unit + " · " + esc(dayLabel(r.day)) + "</small></div>" +
      "<div><span>Money at risk</span><b>" + (ok && part >= 0.01 ? "$" + (part * 3 * lossPerLot).toFixed(0) : ok && total >= 0.01 ? "$" + (0.01 * lossPerLot).toFixed(0) : "–") + "</b><small>Target $" + (ok ? risk.toFixed(0) : "–") + " · TP3 pays 3× risk on its part</small></div>";
  }
  function render() {
    var n = 0, h = "";
    ORDER.forEach(function (s) { var c = card(s); h += c[0]; n += c[1]; });
    $("act").innerHTML = h; tick();
    $("activeN").textContent = n ? n + " live now" : "None live right now";
    stats(); feed(); lotRender();
    $("updated").textContent = (DEMO ? "Demo · " : "Live · ") + myt(data.updated, false).replace(" MYT", "");
    $("live").classList.remove("off");
  }
  function load() {
    fetch(SRC + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { data = j; render(); })
      .catch(function () { if (!data) { $("updated").textContent = "Reconnecting"; $("live").classList.add("off"); } });
  }
  // ---- TradingView chart
  function chart() {
    var box = $("tv"), mobile = window.innerWidth < 700;
    box.innerHTML = '<div class="tradingview-widget-container__widget"></div>'; $("tvfb").textContent = "Loading live chart…";
    var s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"; s.async = true;
    s.text = JSON.stringify({
      autosize: true, symbol: MK[chartSym].tv, interval: "5", timezone: "America/New_York", theme: "dark", style: "1", locale: "en",
      backgroundColor: "#0b0d12", gridColor: "rgba(255,255,255,0.05)", hide_top_toolbar: false, hide_legend: mobile, hide_side_toolbar: mobile,
      allow_symbol_change: false, save_image: false, calendar: false, withdateranges: !mobile, details: false, hotlist: false, support_host: "https://www.tradingview.com"
    });
    box.appendChild(s);
    s.onerror = function () { $("tvfb").innerHTML = '<a href="https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(MK[chartSym].tv) + '" style="color:var(--gold)">Open ' + chartSym + " on TradingView</a>"; $("tvfb").style.pointerEvents = "auto"; };
  }
  function seg(sel, attr, fn) {
    document.querySelector(sel).addEventListener("click", function (e) {
      var b = e.target.closest("button[" + attr + "]"); if (!b) return;
      document.querySelectorAll(sel + " button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      fn(b.getAttribute(attr));
    });
  }
  if (DEMO) { var bn = $("banner"); bn.hidden = false; bn.textContent = "Demo mode: a replay of recent New York sessions on real XAUUSD and NAS100 prices (Dukascopy M1), not live signals."; }
  seg("#res", "data-f", function (v) { filter = v; if (data) feed(); });
  seg("#mkt", "data-m", function (v) { mkt = v; if (data) feed(); });
  seg("#chartSeg", "data-c", function (v) { chartSym = v; chart(); });
  ["ls", "rk"].forEach(function (id) { $(id).addEventListener("change", lotRender); });
  ["eq", "pv"].forEach(function (id) { $(id).addEventListener("input", function (e) { if (id === "eq") { var v = e.target.value.replace(/[^0-9.]/g, ""), n = parseFloat(v); if (!isNaN(n) && v.indexOf(".") < 0) e.target.value = n.toLocaleString("en-US"); } if (data) lotRender(); }); });
  load(); setInterval(load, 60000); setInterval(tick, 1000);
  if ("requestIdleCallback" in window) requestIdleCallback(chart, { timeout: 2500 }); else setTimeout(chart, 800);
}());
