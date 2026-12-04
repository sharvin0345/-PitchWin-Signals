(function () {
  "use strict";
  var DEMO = /[?&]demo=1/.test(location.search);
  var SRC = DEMO ? "demo-signals.json" : "signals.json";
  var data = null, filter = "all", cached = null, lotRef = null;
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
  function days() {
    var m = new Map();
    data.signals.forEach(function (s) { var d = m.get(s.day) || { day: s.day, rows: [] }; d.rows.push(s); m.set(s.day, d); });
    return Array.from(m.values()).map(function (d) {
      d.buy = d.rows.filter(function (r) { return r.direction === "BUY"; })[0]; d.sell = d.rows.filter(function (r) { return r.direction === "SELL"; })[0];
      d.ref = d.buy || d.sell;
      d.filled = d.rows.filter(function (r) { return r.state === "open" || r.state === "closed"; })[0] || null;
      d.pending = d.rows.some(function (r) { return r.state === "pending"; });
      return d;
    }).sort(function (a, b) { return a.day < b.day ? 1 : -1; });
  }
  function lvBox(c, label, val, sm) { return '<div class="' + c + '"><span><i></i>' + label + "</span><b>" + val + "</b>" + (sm ? '<div class="sm">' + sm + "</div>" : "") + "</div>"; }

  function status(list) {
    var d = list[0], root = $("status"), f = d && d.filled;
    var live = d && (d.pending || (f && f.state === "open"));
    if (!live) {
      var nx = nextSignalDate(), h = "";
      h += '<div class="st-top"><span class="chip">' + ico("clock") + 'Next signal</span></div>';
      h += '<div class="st-title">Waiting for the next day open</div><p class="st-sub">The next setup posts automatically. Nothing to do until then.</p>';
      h += '<div class="count" id="cd"><div><b>0</b><span>Days</span></div><div><b>00</b><span>Hrs</span></div><div><b>00</b><span>Min</span></div><div><b>00</b><span>Sec</span></div></div>';
      h += '<div class="when">' + ico("clock") + "<span>Expected <b>" + esc(nextLabel(nx)) + "</b></span></div>";
      if (d) {
        var p = f ? f.result_pips : null;
        h += '<div class="runbar"><span>Latest setup <b>' + esc(dayLabel(d.day)) + "</b></span><span>" +
          (f ? "<b>" + dirName(f.direction) + "</b> · " + esc(WHY[f.result] || "Closed") + ' · <b class="' + cls(p) + '">' + pip(p) + " pips</b>" : "No trigger") + "</span></div>";
      } else {
        h += '<div class="runbar"><span>Each setup shows a <b>buy stop</b> and a <b>sell stop</b>, one stop loss and a break-even level.</span></div>';
      }
      root.innerHTML = h; tick(); return;
    }
    var b = d.buy || d.ref, s = d.sell || d.ref, h2 = "";
    if (f && f.state === "open") {
      var be = /SL at entry/.test(f.status || "");
      h2 += '<div class="st-top"><span class="chip ' + (f.direction === "BUY" ? "pos" : "neg") + '">' + ico(f.direction === "BUY" ? "up" : "down") + dirName(f.direction) + ' running</span><span class="muted" style="font-size:12.5px">' + esc(dayLabel(d.day)) + "</span></div>";
      h2 += '<div class="st-title">' + dirName(f.direction) + " from " + px(f.entry) + '</div><p class="st-sub">Filled ' + esc(myt(f.filled_at, true)) + (be ? " · stop moved to entry (break-even)" : "") + "</p>";
      h2 += '<div class="lv">' + lvBox(f.direction === "BUY" ? "b" : "s", "Entry", px(f.entry)) + lvBox("g", be ? "Stop (entry)" : "Stop loss", px(be ? f.entry : f.sl)) +
        lvBox("", "Break-even at", px(f.be_trigger)) + lvBox("", "Best so far", pip(f.ran_pips) + " pips") + "</div>";
    } else {
      h2 += '<div class="st-top"><span class="chip">' + ico("pulse") + 'Setup live</span><span class="muted" style="font-size:12.5px">' + esc(dayLabel(d.day)) + "</span></div>";
      h2 += '<div class="st-title">Pending orders are in place</div><p class="st-sub">Day open ' + px(b.day_open) + " · yesterday's range " + px(b.prev_range) + ". One side triggers, the other cancels.</p>";
      h2 += '<div class="lv">' + lvBox("b", "Buy stop", px(b.zone_low)) + lvBox("s", "Sell stop", px(s.zone_low)) + lvBox("g", "Stop loss", px(b.sl), "Day open") + lvBox("", "Break-even", "+1× risk", px(b.be_trigger) + " / " + px(s.be_trigger)) + "</div>";
    }
    h2 += '<div class="runbar"><span>Posted <b>' + esc(myt(b.time_sent, true)) + "</b></span><span>Close by <b>" + esc(myt(b.close_by, true)) + "</b></span></div>";
    root.innerHTML = h2;
  }

  function stats(list) {
    var tr = []; list.forEach(function (d) { if (d.filled && d.filled.state === "closed" && d.filled.result_pips != null) tr.push(d.filled.result_pips); });
    var w = tr.filter(function (p) { return p > 0.5; }), l = tr.filter(function (p) { return p < -0.5; });
    var net = tr.reduce(function (a, b) { return a + b; }, 0);
    var gw = w.reduce(function (a, b) { return a + b; }, 0), gl = Math.abs(l.reduce(function (a, b) { return a + b; }, 0));
    var nt = list.filter(function (d) { return !d.pending && !d.filled; }).length;
    var wr = tr.length ? Math.round(w.length / tr.length * 100) + "%" : "–";
    var pf = tr.length && gl > 0 ? (gw / gl).toFixed(2) : (tr.length && gw > 0 ? "∞" : "–");
    var since = (data.summary && data.summary.since) || (list.length ? list[list.length - 1].day : null);
    var c = [
      ["Total pips", '<b class="' + cls(tr.length ? net : null) + '">' + (tr.length ? pip(net) : "–") + "</b>", tr.length ? usd(net) + " of gold price" : "No closed trades yet", "hero-s"],
      ["Win rate", "<b>" + wr + "</b>", w.length + " wins · " + l.length + " losses", ""],
      ["Trades", "<b>" + tr.length + "</b>", nt + " no-trigger day" + (nt === 1 ? "" : "s"), ""],
      ["Profit factor", "<b>" + pf + "</b>", since ? "Since " + esc(dayLabel(since)) : "Since launch", ""]
    ];
    $("stats").innerHTML = c.map(function (x) { return '<div class="stat ' + x[3] + '"><span>' + x[0] + "</span>" + x[1] + "<small>" + x[2] + "</small></div>"; }).join("");
  }

  function feed(list) {
    var done = list.filter(function (d) { return !d.pending && !(d.filled && d.filled.state === "open"); });
    var traded = done.filter(function (d) { return d.filled; }), quiet = done.filter(function (d) { return !d.filled; });
    var rows = traded.filter(function (d) { var p = d.filled.result_pips; return filter === "win" ? p > 0.5 : filter === "loss" ? p < -0.5 : true; });
    $("feed").innerHTML = rows.length ? rows.map(function (d) {
      var f = d.filled, p = f.result_pips, c = cls(p), r = d.ref;
      var why = WHY[f.result] || "Closed";
      var dist = Math.abs(f.entry - f.sl) || null;
      return '<details class="row"><summary><span class="ic ' + c + '"><svg><use href="#i-' + (f.direction === "BUY" ? "up" : "down") + '"/></svg></span>' +
        '<span class="ttl"><b>' + esc(dayLabel(d.day)) + "</b><span>" + dirName(f.direction) + " · " + esc(why) + '</span></span><span class="pp ' + c + '"><b>' + pip(p) + "</b><small>pips</small></span>" +
        '<svg class="chev"><use href="#i-chev"/></svg></summary><div class="det">' +
        det("Entry", px(f.entry)) + det("Exit", px(f.exit)) + det("Price move", usd(p)) + det("Stop loss", px(r.sl)) +
        det("Day open", px(r.day_open)) + det("Yesterday's range", px(r.prev_range)) + det("Filled", esc(short(f.filled_at))) + det("Closed", esc(short(f.closed_at))) + "</div></details>";
    }).join("") : '<div class="empty"><b>' + (filter === "all" ? "No closed trades yet" : "Nothing here yet") + "</b>" +
      (filter === "all" ? "The first result appears here once a trade closes. Days where neither level is reached are listed below." : "No setups match this filter.") + "</div>";
    $("quiet").innerHTML = (filter === "all" && quiet.length) ? '<details class="quiet"><summary>' + quiet.length + " no-trigger day" + (quiet.length === 1 ? "" : "s") + '<svg class="chev"><use href="#i-chev"/></svg></summary>' +
      quiet.map(function (d) { return '<div class="q"><b>' + esc(dayLabel(d.day)) + "</b><em>No trigger</em><span>Buy " + px(d.buy && d.buy.zone_low) + " &nbsp;·&nbsp; Sell " + px(d.sell && d.sell.zone_low) + "</span></div>"; }).join("") + "</details>" : "";
  }
  function short(iso) { return iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "") + " MYT" : "–"; }
  function det(k, v) { return "<div><span>" + k + "</span><b>" + v + "</b></div>"; }

  // ---- lot guide
  function lotRender() {
    var eq = parseFloat(($("eq").value || "").replace(/[^0-9.]/g, "")), rk = parseFloat($("rk").value), el = $("lotout");
    if (!lotRef) { el.innerHTML = '<div class="gd"><span>Lot size</span><b>–</b><small>Appears with the first setup</small></div>'; return; }
    var dist = lotRef;
    var risk = eq * rk, lots = Math.floor(risk / (dist * 100) * 100) / 100;
    var real = lots * dist * 100;
    el.innerHTML = '<div class="gd"><span>Suggested lot</span><b>' + (eq > 0 ? lots.toFixed(2) : "–") + '</b><small>' + (eq > 0 && lots < 0.01 ? "Below 0.01: equity too small" : "Rounded down") + "</small></div>" +
      "<div><span>Stop distance</span><b>$" + dist.toFixed(2) + "</b><small>" + Math.round(dist * 10).toLocaleString("en-US") + " pips</small></div>" +
      "<div><span>Money at risk</span><b>" + (eq > 0 && lots >= 0.01 ? "$" + real.toFixed(0) : "–") + "</b><small>Target $" + (eq > 0 ? risk.toFixed(0) : "–") + "</small></div>";
  }

  function render() {
    var list = days();
    var r = list.filter(function (d) { return d.buy && d.sell; })[0] || list[0];
    lotRef = r ? Math.abs((r.buy || r.sell).zone_low - (r.buy || r.sell).sl) : null;
    status(list); stats(list); feed(list); lotRender();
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

  if (DEMO) { var bn = $("banner"); bn.hidden = false; bn.textContent = "Demo mode: a replay of recent days, not live signals."; }
  document.querySelector(".seg").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-f]"); if (!b) return;
    filter = b.dataset.f; document.querySelectorAll(".seg button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    if (data) feed(days());
  });
  $("eq").addEventListener("input", function (e) { var v = e.target.value.replace(/[^0-9.]/g, ""); var n = parseFloat(v); if (!isNaN(n) && v.indexOf(".") < 0) e.target.value = n.toLocaleString("en-US"); lotRender(); });
  $("rk").addEventListener("change", lotRender);
  load(); setInterval(load, 60000); setInterval(tick, 1000);
  if ("requestIdleCallback" in window) requestIdleCallback(chart, { timeout: 2500 }); else setTimeout(chart, 800);
}());
