(function () {
  "use strict";
  var DEMO = /[?&]demo=1/.test(location.search);
  var SRC = DEMO ? "demo-signals.json" : "signals.json";
  var data = null, filter = "all", strat = "all", cached = null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var px = function (x) { return x == null ? "–" : Number(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pip = function (x) { return x == null ? "–" : (x > 0.5 ? "+" : x < -0.5 ? "−" : "") + Math.abs(Math.round(x)).toLocaleString("en-US"); };
  var usd = function (pips) { var v = Math.abs(pips) * 0.1; return (pips > 0.5 ? "+" : pips < -0.5 ? "−" : "") + "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var cls = function (p) { return p == null ? "flat" : p > 0.5 ? "pos" : p < -0.5 ? "neg" : "flat"; };
  var ico = function (n) { return '<svg><use href="#i-' + n + '"/></svg>'; };
  function myt(iso, withDay) {
    if (!iso) return "–";
    var o = { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit", hour12: false };
    if (withDay) { o.weekday = "short"; o.day = "numeric"; o.month = "short"; }
    return new Date(iso).toLocaleString("en-GB", o).replace(",", "") + " MYT";
  }
  function dayLabel(day) { return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }); }
  function dayLong(day) { return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
  var WHY = { sl: "Stop loss", be: "Break-even", eod: "Day-end close", early: "Day-end close", roll: "Day-end close" };
  var dirName = function (d) { return d === "BUY" ? "Buy" : "Sell"; };

  // ---- next signal: next Sun–Thu 17:00 New York, plus ~1h for the daily break (about 07:00 MYT in US winter, 06:00 in summer)
  function nextSignalDate() {
    if (cached && cached.getTime() > Date.now()) return cached;
    var fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    var t = new Date(); t.setSeconds(0, 0); t = new Date(t.getTime() + 60000);
    for (var i = 0; i < 60 * 24 * 8; i++) {
      var parts = fmt.formatToParts(t), g = function (k) { return parts.filter(function (p) { return p.type === k; })[0].value; };
      var dow = g("weekday"), hh = g("hour") === "24" ? "00" : g("hour");
      if (/^(Sun|Mon|Tue|Wed|Thu)$/.test(dow) && Number(hh) === 17 && Number(g("minute")) === 0) {
        var sig = new Date(t.getTime() + 3600000);
        if (sig.getTime() > Date.now()) { cached = sig; return sig; }
      }
      t = new Date(t.getTime() + 60000);
    }
    return null;
  }
  function nextLabel(d) { return d ? d.toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "") + " MYT" : "the next gold day open"; }
  function tick() {
    var el = $("cd"); if (!el) return;
    var d = nextSignalDate(); if (!d) return;
    var s = Math.max(0, Math.floor((d.getTime() - Date.now()) / 1000));
    var v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
    var b = el.querySelectorAll("b"); for (var i = 0; i < 4; i++) b[i].textContent = i === 0 ? v[0] : String(v[i]).padStart(2, "0");
  }

  // ---- data
  var SNAME = { drb: "Range Breakout", qmz: "QM Zone" };
  var stratOf = function (r) { return r.strategy || "drb"; };
  var QWHY = { tp3: "TP3 hit", tp2_be: "TP2 hit, rest at entry", tp1_be: "TP1 hit, rest at entry", sl: "Stop loss", time: "Closed (max hold)" };
  var tag = function (k) { return '<span class="stag ' + k + '"><i class="sd ' + k + '"></i>' + SNAME[k] + "</span>"; };
  function drbDays() {
    var m = new Map();
    data.signals.forEach(function (s) { if (stratOf(s) !== "drb") return; var d = m.get(s.day) || { day: s.day, rows: [] }; d.rows.push(s); m.set(s.day, d); });
    return Array.from(m.values()).map(function (d) {
      d.buy = d.rows.filter(function (r) { return r.direction === "BUY"; })[0]; d.sell = d.rows.filter(function (r) { return r.direction === "SELL"; })[0];
      d.ref = d.buy || d.sell;
      d.filled = d.rows.filter(function (r) { return r.state === "open" || r.state === "closed"; })[0] || null;
      d.pending = d.rows.some(function (r) { return r.state === "pending"; });
      return d;
    }).sort(function (a, b) { return a.day < b.day ? 1 : -1; });
  }
  function qms() { return data.signals.filter(function (s) { return stratOf(s) === "qmz"; }).sort(function (a, b) { return a.time_sent < b.time_sent ? 1 : -1; }); }
  // unified list of finished items: {k, t, p, row, d}
  function items() {
    var out = [];
    drbDays().forEach(function (d) {
      if (d.pending || (d.filled && d.filled.state === "open")) return;
      out.push({ k: "drb", t: (d.filled ? d.filled.closed_at : null) || d.ref.close_by || d.ref.time_sent, p: d.filled ? d.filled.result_pips : null, d: d, row: d.filled, quiet: !d.filled });
    });
    qms().forEach(function (q) {
      if (q.state === "closed") out.push({ k: "qmz", t: q.closed_at || q.time_sent, p: q.result_pips, row: q, quiet: false });
      else if (q.state === "expired") out.push({ k: "qmz", t: q.time_sent, p: null, row: q, quiet: true });
    });
    return out.sort(function (a, b) { return a.t < b.t ? 1 : -1; });
  }
  function lvBox(c, label, val, sm) { return '<div class="' + c + '"><span><i></i>' + label + "</span><b>" + val + "</b>" + (sm ? '<div class="sm">' + sm + "</div>" : "") + "</div>"; }

  // ---- active: Range Breakout
  function status(list) {
    var d = list[0], root = $("status"), f = d && d.filled;
    var live = d && (d.pending || (f && f.state === "open"));
    var head = function (chip) { return '<div class="st-top">' + chip + tag("drb") + "</div>"; };
    if (!live) {
      var nx = nextSignalDate(), h = "";
      h += head('<span class="chip">' + ico("clock") + "Next setup</span>");
      h += '<div class="st-title">Waiting for the next day open</div><p class="st-sub">The next Range Breakout setup posts automatically at the New York day open.</p>';
      h += '<div class="count" id="cd"><div><b>0</b><span>Days</span></div><div><b>00</b><span>Hrs</span></div><div><b>00</b><span>Min</span></div><div><b>00</b><span>Sec</span></div></div>';
      h += '<div class="when">' + ico("clock") + "<span>Expected <b>" + esc(nextLabel(nx)) + "</b></span></div>";
      if (d) {
        var p = f ? f.result_pips : null;
        h += '<div class="runbar"><span>Latest <b>' + esc(dayLabel(d.day)) + "</b></span><span>" +
          (f ? "<b>" + dirName(f.direction) + "</b> · " + esc(WHY[f.result] || "Closed") + ' · <b class="' + cls(p) + '">' + pip(p) + " pips</b>" : "No trigger") + "</span></div>";
      } else {
        h += '<div class="runbar"><span>Each setup has a <b>buy stop</b>, a <b>sell stop</b>, one stop loss and a break-even level.</span></div>';
      }
      root.innerHTML = h; tick(); return 0;
    }
    var b = d.buy || d.ref, s = d.sell || d.ref, h2 = "";
    if (f && f.state === "open") {
      var be = /SL at entry/.test(f.status || "");
      h2 += head('<span class="chip ' + (f.direction === "BUY" ? "pos" : "neg") + '">' + ico(f.direction === "BUY" ? "up" : "down") + dirName(f.direction) + " running</span>");
      h2 += '<div class="st-title">' + dirName(f.direction) + " from " + px(f.entry) + '</div><p class="st-sub">Filled ' + esc(myt(f.filled_at, true)) + (be ? " · stop moved to entry (break-even)" : "") + "</p>";
      h2 += '<div class="lv">' + lvBox(f.direction === "BUY" ? "b" : "s", "Entry", px(f.entry)) + lvBox("g", be ? "Stop (entry)" : "Stop loss", px(be ? f.entry : f.sl)) +
        lvBox("", "Break-even at", px(f.be_trigger)) + lvBox("", "Best so far", pip(f.ran_pips) + " pips") + "</div>";
    } else {
      h2 += head('<span class="chip">' + ico("pulse") + "Setup live</span>");
      h2 += '<div class="st-title">Pending orders are in place</div><p class="st-sub">Day open ' + px(b.day_open) + " · yesterday's range " + px(b.prev_range) + ". One side triggers, the other cancels.</p>";
      h2 += '<div class="lv">' + lvBox("b", "Buy stop", px(b.zone_low)) + lvBox("s", "Sell stop", px(s.zone_low)) + lvBox("g", "Stop loss", px(b.sl), "Day open") + lvBox("", "Break-even", "+1× risk", px(b.be_trigger) + " / " + px(s.be_trigger)) + "</div>";
    }
    h2 += '<div class="runbar"><span>Posted <b>' + esc(myt(b.time_sent, true)) + "</b></span><span>Close by <b>" + esc(myt(b.close_by, true)) + "</b></span></div>";
    root.innerHTML = h2; return 1;
  }
  // ---- active: QM Zone
  function qcard(q) {
    var buy = q.direction === "BUY", open = q.state === "open", hits = q.tp_hits || 0, h = "";
    var chip = open ? '<span class="chip ' + (buy ? "pos" : "neg") + '">' + ico(buy ? "up" : "down") + dirName(q.direction) + " running</span>"
      : '<span class="chip">' + ico("pulse") + dirName(q.direction) + " limit live</span>";
    h += '<div class="qa"><div class="st-top">' + chip + '<span class="muted" style="font-size:12.5px">' + esc(q.signal_tf || "") + " " + esc(q.pattern || "QM") + " · " + esc(q.sd_zone ? q.sd_zone.tf + " " + q.sd_zone.type : "") + "</span></div>";
    h += '<div class="st-title">' + (open ? dirName(q.direction) + " from " + px(q.entry) : dirName(q.direction) + " limit at " + px(q.zone_low)) + "</div>";
    h += '<p class="st-sub">' + (open ? "Filled " + esc(myt(q.filled_at, true)) + (hits ? " · TP" + hits + " hit, stop at entry" : "") : "Posted " + esc(myt(q.time_sent, true)) + " · valid until " + esc(myt(q.valid_until, false))) + "</p>";
    var tp = function (k) { var done = hits >= k; return lvBox(done ? "b done" : "", "TP" + k + (done ? " ✓" : ""), px(q["tp" + k]), "+" + Math.round(q.risk_pips * k).toLocaleString("en-US") + " pips"); };
    h += '<div class="lv lv5">' + lvBox(buy ? "b" : "s", "Entry", px(open ? q.entry : q.zone_low)) + lvBox("g", hits ? "Stop (entry)" : "Stop loss", px(q.sl_now != null ? q.sl_now : q.sl), Math.round(q.risk_pips).toLocaleString("en-US") + " pips") + tp(1) + tp(2) + tp(3) + "</div>";
    if (q.sd_zone) h += '<div class="runbar"><span>' + (q.sd_zone.type === "demand" ? "Demand" : "Supply") + " zone <b>" + px(q.sd_zone.low) + " – " + px(q.sd_zone.high) + "</b> (" + esc(q.sd_zone.tf) + ")</span>" + (open ? "<span>Best so far <b>" + pip(q.ran_pips) + " pips</b></span>" : "<span>Split into <b>3 parts</b>, one per TP</span>") + "</div>";
    return h + "</div>";
  }
  function qstatus() {
    var act = qms().filter(function (q) { return q.state === "pending" || q.state === "open"; }), root = $("qstatus");
    if (act.length) { root.innerHTML = '<div class="qhead">' + tag("qmz") + '<span class="muted">' + act.length + " active</span></div>" + act.map(qcard).join('<div class="qsep"></div>'); return act.length; }
    var last = qms().filter(function (q) { return q.state === "closed"; })[0], h = "";
    h = '<div class="st-top"><span class="chip">' + ico("pulse") + "Scanning</span>" + tag("qmz") + "</div>";
    h += '<div class="st-title">Watching for a QM inside a zone</div><p class="st-sub">M5 and M15 are checked on every candle close against M15 and H1 supply and demand zones. A setup posts the moment one forms, at any hour.</p>';
    h += '<div class="scan"><div><span>Signals</span><b>M5 · M15</b></div><div><span>Zones</span><b>M15 · H1</b></div><div><span>Targets</span><b>1R · 2R · 3R</b></div></div>';
    h += '<div class="runbar"><span>' + (last ? "Latest <b>" + esc(short(last.closed_at)) + "</b></span><span><b>" + dirName(last.direction) + "</b> · " + esc(QWHY[last.result] || "Closed") + ' · <b class="' + cls(last.result_pips) + '">' + pip(last.result_pips) + " pips</b>" : "Typical pace: <b>a few setups a week</b>") + "</span></div>";
    root.innerHTML = h; return 0;
  }

  // ---- stats
  function summarize(list) {
    var tr = list.filter(function (x) { return !x.quiet && x.p != null; }).map(function (x) { return x.p; });
    var w = tr.filter(function (p) { return p > 0.5; }), l = tr.filter(function (p) { return p < -0.5; });
    var net = tr.reduce(function (a, b) { return a + b; }, 0), gw = w.reduce(function (a, b) { return a + b; }, 0), gl = Math.abs(l.reduce(function (a, b) { return a + b; }, 0));
    return { n: tr.length, w: w.length, l: l.length, net: net, wr: tr.length ? Math.round(w.length / tr.length * 100) + "%" : "–",
      pf: tr.length && gl > 0 ? (gw / gl).toFixed(2) : (tr.length && gw > 0 ? "∞" : "–"), quiet: list.filter(function (x) { return x.quiet; }).length };
  }
  function stats(all) {
    var S = summarize(all);
    var since = (data.summary && data.summary.since) || null;
    $("perfSince").textContent = since ? "Since " + dayLabel(since) : "Since launch";
    var c = [
      ["Total pips", '<b class="' + cls(S.n ? S.net : null) + '">' + (S.n ? pip(S.net) : "–") + "</b>", S.n ? usd(S.net) + " of gold price" : "No closed trades yet", "hero-s"],
      ["Win rate", "<b>" + S.wr + "</b>", S.w + " wins · " + S.l + " losses", ""],
      ["Trades", "<b>" + S.n + "</b>", S.quiet + " not triggered", ""],
      ["Profit factor", "<b>" + S.pf + "</b>", "Both strategies", ""]
    ];
    $("stats").innerHTML = c.map(function (x) { return '<div class="stat ' + x[3] + '"><span>' + x[0] + "</span>" + x[1] + "<small>" + x[2] + "</small></div>"; }).join("");
    $("split").innerHTML = ["drb", "qmz"].map(function (k) {
      var s = summarize(all.filter(function (x) { return x.k === k; })), sm = (data.summaries || {})[k] || {};
      var r = k === "qmz" && sm.net_r != null && s.n ? ' <small class="' + cls(sm.net_r * 10) + '">' + (sm.net_r > 0 ? "+" : sm.net_r < 0 ? "−" : "") + Math.abs(sm.net_r).toFixed(2) + "R</small>" : "";
      return '<div class="sp"><div class="sp-h">' + tag(k) + '<b class="' + cls(s.n ? s.net : null) + '">' + (s.n ? pip(s.net) + " pips" : "–") + r + "</b></div>" +
        '<div class="sp-g"><div><span>Trades</span><b>' + s.n + "</b></div><div><span>Win rate</span><b>" + s.wr + "</b></div><div><span>PF</span><b>" + s.pf + "</b></div><div><span>" + (k === "drb" ? "No trigger" : "Not filled") + "</span><b>" + s.quiet + "</b></div></div></div>";
    }).join("");
  }

  // ---- results feed
  function feed(all) {
    var list = all.filter(function (x) { return strat === "all" || x.k === strat; });
    var traded = list.filter(function (x) { return !x.quiet; }), quiet = list.filter(function (x) { return x.quiet; });
    var rows = traded.filter(function (x) { var p = x.p; return filter === "win" ? p > 0.5 : filter === "loss" ? p < -0.5 : true; });
    $("feed").innerHTML = rows.length ? rows.map(function (x) { return x.k === "qmz" ? qrow(x.row) : drow(x.d); }).join("") :
      '<div class="empty"><b>' + (filter === "all" ? "No closed trades yet" : "Nothing here yet") + "</b>" +
      (filter === "all" ? "Results appear here as trades close." + (DEMO ? "" : ' <a href="?demo=1">See a replay of recent days</a>.') : "No setups match this filter.") + "</div>";
    $("quiet").innerHTML = (filter === "all" && quiet.length) ? '<details class="quiet"><summary>' + quiet.length + " setup" + (quiet.length === 1 ? "" : "s") + " not triggered" + '<svg class="chev"><use href="#i-chev"/></svg></summary>' +
      quiet.map(function (x) {
        if (x.k === "drb") { var d = x.d; return '<div class="q"><b>' + esc(dayLabel(d.day)) + " " + tag("drb") + "</b><em>No trigger</em><span>Buy stop " + px(d.buy && d.buy.zone_low) + " &nbsp;·&nbsp; Sell stop " + px(d.sell && d.sell.zone_low) + "</span></div>"; }
        var q = x.row; return '<div class="q"><b>' + esc(short(q.time_sent)) + " " + tag("qmz") + "</b><em>Not filled</em><span>" + dirName(q.direction) + " limit " + px(q.zone_low) + " &nbsp;·&nbsp; SL " + px(q.sl) + " &nbsp;·&nbsp; " + esc(q.signal_tf) + " " + esc(q.pattern) + "</span></div>";
      }).join("") + "</details>" : "";
  }
  function drow(d) {
    var f = d.filled, p = f.result_pips, c = cls(p), r = d.ref, why = WHY[f.result] || "Closed";
    return '<details class="row"><summary><span class="ic ' + c + '"><svg><use href="#i-' + (f.direction === "BUY" ? "up" : "down") + '"/></svg></span>' +
      '<span class="ttl"><b>' + esc(dayLabel(d.day)) + tag("drb") + "</b><span>" + dirName(f.direction) + " · " + esc(why) + '</span></span><span class="pp ' + c + '"><b>' + pip(p) + "</b><small>pips</small></span>" +
      '<svg class="chev"><use href="#i-chev"/></svg></summary><div class="det">' +
      det("Entry", px(f.entry)) + det("Exit", px(f.exit)) + det("Price move", usd(p)) + det("Stop loss", px(r.sl)) +
      det("Day open", px(r.day_open)) + det("Yesterday's range", px(r.prev_range)) + det("Filled", esc(short(f.filled_at))) + det("Closed", esc(short(f.closed_at))) + "</div></details>";
  }
  function qrow(q) {
    var p = q.result_pips, c = cls(p), why = QWHY[q.result] || "Closed";
    var rr = q.result_r == null ? "–" : (q.result_r > 0 ? "+" : q.result_r < 0 ? "−" : "") + Math.abs(q.result_r).toFixed(2) + "R";
    return '<details class="row"><summary><span class="ic ' + c + '"><svg><use href="#i-' + (q.direction === "BUY" ? "up" : "down") + '"/></svg></span>' +
      '<span class="ttl"><b>' + esc(dayLabel(q.day)) + tag("qmz") + "</b><span>" + dirName(q.direction) + " · " + esc(why) + " · " + esc(hm(q.filled_at)) + '</span></span><span class="pp ' + c + '"><b>' + pip(p) + "</b><small>pips</small></span>" +
      '<svg class="chev"><use href="#i-chev"/></svg></summary><div class="det">' +
      det("Entry", px(q.entry)) + det("Stop loss", px(q.sl)) + det("TP1 · TP2", px(q.tp1) + " · " + px(q.tp2)) + det("TP3", px(q.tp3)) +
      det("Targets hit", (q.tp_hits || 0) + " of 3") + det("Result", rr + " · " + usd(p)) +
      det("Setup", esc(q.signal_tf + " " + q.pattern + " · " + (q.sd_zone ? q.sd_zone.tf + " " + q.sd_zone.type : ""))) + det("Zone", q.sd_zone ? px(q.sd_zone.low) + " – " + px(q.sd_zone.high) : "–") +
      det("Filled", esc(short(q.filled_at))) + det("Closed", esc(short(q.closed_at))) + "</div></details>";
  }
  function short(iso) { return iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "") + " MYT" : "–"; }
  function hm(iso) { return iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit", hour12: false }) + " MYT" : ""; }
  function det(k, v) { return "<div><span>" + k + "</span><b>" + v + "</b></div>"; }

  // ---- lot guide
  var lotRefs = { drb: null, qmz: null };
  function lotRender() {
    var eq = parseFloat(($("eq").value || "").replace(/[^0-9.]/g, "")), rk = parseFloat($("rk").value), k = $("ls").value, el = $("lotout");
    var dist = lotRefs[k];
    if (!dist) { el.innerHTML = '<div class="gd"><span>Lot size</span><b>–</b><small>Appears with the first ' + SNAME[k] + " setup</small></div>"; return; }
    var risk = eq * rk, lots = Math.floor(risk / (dist * 100) * 100 + 1e-9) / 100, ok = eq > 0;
    if (k === "qmz") {
      var part = Math.floor(risk / (dist * 100) / 3 * 100 + 1e-9) / 100, tot = part * 3, real = tot * dist * 100;
      el.innerHTML = '<div class="gd"><span>Lot per part</span><b>' + (ok ? (part >= 0.01 ? part.toFixed(2) : lots >= 0.01 ? "0.01" : "–") : "–") + "</b><small>" +
        (!ok ? "Enter your equity" : part >= 0.01 ? "× 3 parts = " + tot.toFixed(2) + " lot" : lots >= 0.01 ? "One 0.01 lot only, close at TP1 or TP2" : "Below 0.01: equity too small") + "</small></div>" +
        "<div><span>Stop distance</span><b>$" + dist.toFixed(2) + "</b><small>" + Math.round(dist * 10).toLocaleString("en-US") + " pips · TP1 +" + Math.round(dist * 10).toLocaleString("en-US") + "</small></div>" +
        "<div><span>Money at risk</span><b>" + (ok && part >= 0.01 ? "$" + real.toFixed(0) : ok && lots >= 0.01 ? "$" + (dist).toFixed(0) : "–") + "</b><small>Target $" + (ok ? risk.toFixed(0) : "–") + " · TP3 pays 3× risk on its part</small></div>";
      return;
    }
    var real2 = lots * dist * 100;
    el.innerHTML = '<div class="gd"><span>Suggested lot</span><b>' + (ok ? lots.toFixed(2) : "–") + '</b><small>' + (ok && lots < 0.01 ? "Below 0.01: equity too small" : "Rounded down") + "</small></div>" +
      "<div><span>Stop distance</span><b>$" + dist.toFixed(2) + "</b><small>" + Math.round(dist * 10).toLocaleString("en-US") + " pips</small></div>" +
      "<div><span>Money at risk</span><b>" + (ok && lots >= 0.01 ? "$" + real2.toFixed(0) : "–") + "</b><small>Target $" + (ok ? risk.toFixed(0) : "–") + "</small></div>";
  }

  function render() {
    var list = drbDays(), all = items();
    var r = list.filter(function (d) { return d.buy && d.sell; })[0] || list[0];
    lotRefs.drb = r ? Math.abs((r.buy || r.sell).zone_low - (r.buy || r.sell).sl) : null;
    var lq = qms()[0]; lotRefs.qmz = lq ? Math.abs(lq.zone_low - lq.sl) : null;
    var na = status(list) + qstatus();
    $("activeN").textContent = na ? na + " live now" : "None live right now";
    stats(all); feed(all); lotRender();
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
    var s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"; s.async = true;
    s.text = JSON.stringify({
      autosize: true, symbol: "OANDA:XAUUSD", interval: "15", timezone: "Asia/Kuala_Lumpur", theme: "dark", style: "1", locale: "en",
      backgroundColor: "#0b0d12", gridColor: "rgba(255,255,255,0.05)", hide_top_toolbar: false, hide_legend: mobile, hide_side_toolbar: mobile,
      allow_symbol_change: false, save_image: false, calendar: false, withdateranges: !mobile, details: false, hotlist: false, support_host: "https://www.tradingview.com"
    });
    box.appendChild(s);
    s.onerror = function () { $("tvfb").innerHTML = '<a href="https://www.tradingview.com/chart/?symbol=OANDA%3AXAUUSD" style="color:var(--gold)">Open XAUUSD on TradingView</a>'; $("tvfb").style.pointerEvents = "auto"; };
  }

  if (DEMO) { var bn = $("banner"); bn.hidden = false; bn.textContent = "Demo mode: a replay of the last 10 trading days on real gold prices, not live signals."; }
  document.querySelector(".seg").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-f]"); if (!b) return;
    filter = b.dataset.f; document.querySelectorAll(".seg button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    if (data) feed(items());
  });
  document.querySelector(".chips").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-s]"); if (!b) return;
    strat = b.dataset.s; document.querySelectorAll(".chips button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    if (data) feed(items());
  });
  $("ls").addEventListener("change", lotRender);
  $("eq").addEventListener("input", function (e) { var v = e.target.value.replace(/[^0-9.]/g, ""); var n = parseFloat(v); if (!isNaN(n) && v.indexOf(".") < 0) e.target.value = n.toLocaleString("en-US"); lotRender(); });
  $("rk").addEventListener("change", lotRender);
  load(); setInterval(load, 60000); setInterval(tick, 1000);
  if ("requestIdleCallback" in window) requestIdleCallback(chart, { timeout: 2500 }); else setTimeout(chart, 800);
}());
