(function () {
  "use strict";
  const DEMO = /[?&]demo=1/.test(location.search);
  const SRC = DEMO ? "demo-signals.json" : "signals.json";
  let data = null, filter = "all";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const px = (x) => x == null ? "–" : Number(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pip = (x) => x == null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(Math.round(x)).toLocaleString("en-US");
  const myt = (iso, withDay) => {
    if (!iso) return "–";
    const d = new Date(iso);
    const o = { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit", hour12: false };
    if (withDay) { o.weekday = "short"; o.day = "numeric"; o.month = "short"; }
    return d.toLocaleString("en-GB", o) + " MYT";
  };
  const dayLabel = (day) => new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  function nextSignalLabel() {
    // Next Sun–Thu 17:00 New York, plus ~1 hour for the daily break (about 07:00 MYT in US winter, 06:00 MYT in summer).
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    let t = new Date();
    t.setSeconds(0, 0);
    t = new Date(t.getTime() + 60 * 1000);
    for (let i = 0; i < 60 * 24 * 8; i++) {
      const parts = fmt.formatToParts(t);
      const dow = parts.find((p) => p.type === "weekday").value;
      let hh = parts.find((p) => p.type === "hour").value;
      if (hh === "24") hh = "00";
      const mm = parts.find((p) => p.type === "minute").value;
      const openDow = dow === "Sun" || dow === "Mon" || dow === "Tue" || dow === "Wed" || dow === "Thu";
      if (openDow && Number(hh) === 17 && Number(mm) === 0) {
        const signal = new Date(t.getTime() + 60 * 60 * 1000);
        return signal.toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "") + " MYT";
      }
      t = new Date(t.getTime() + 60 * 1000);
    }
    return "the next gold day open";
  }
  function waitingCard() {
    const when = nextSignalLabel();
    return '<h2>Next signal</h2><p class="sub">No live setup yet — the first one posts at the next gold day open.</p>' +
      '<div class="lv"><div class="box gold"><span>Expected</span><b>' + when + '</b></div>' +
      '<div class="box"><span>What posts</span><b>BUY STOP + SELL STOP</b></div></div>' +
      '<span class="state">Waiting for the next day open · ' + when + "</span>" +
      '<p class="fine" style="margin:12px 0 0">Want to see how a stretch of days looks? <a href="?demo=1" style="color:var(--gold2)">Open the replay</a>.</p>';
  }
  function days() {
    // signals.json lists BUY STOP and SELL STOP rows; group them into one setup per trading day
    const m = new Map();
    for (const s of data.signals) {
      const d = m.get(s.day) || { day: s.day, rows: [] };
      d.rows.push(s); m.set(s.day, d);
    }
    return [...m.values()].map((d) => {
      d.buy = d.rows.find((r) => r.direction === "BUY"); d.sell = d.rows.find((r) => r.direction === "SELL");
      d.filled = d.rows.find((r) => r.state === "open" || r.state === "closed") || null;
      d.pending = d.rows.some((r) => r.state === "pending");
      return d;
    }).sort((a, b) => (a.day < b.day ? 1 : -1));
  }
  function today(list) {
    const d = list[0], root = $("today");
    if (!d) { root.innerHTML = waitingCard(); return; }
    const b = d.buy, s = d.sell, f = d.filled;
    let state = "Waiting for price to reach a level";
    if (f && f.state === "open") state = (f.direction === "BUY" ? "🟢 BUY" : "🔴 SELL") + " running from " + px(f.entry) + " · " + esc(f.status);
    else if (f) state = "Closed · " + esc(f.status);
    else if (!d.pending) state = "⏸ No trigger";
    root.innerHTML = "<h2>" + (d.pending || (f && f.state === "open") ? "Today's setup" : "Latest setup") + " · " + esc(dayLabel(d.day)) + "</h2>" +
      '<p class="sub">Day open ' + px(b.day_open) + " · yesterday's range " + px(b.prev_range) + " · posted " + myt(b.time_sent, true) + " · close by " + myt(b.close_by, true) + "</p>" +
      '<div class="lv"><div class="box buy"><span>BUY STOP</span><b>' + px(b.zone_low) + '</b></div><div class="box sell"><span>SELL STOP</span><b>' + px(s.zone_low) +
      '</b></div><div class="box gold"><span>Stop loss (day open)</span><b>' + px(b.sl) + '</b></div><div class="box"><span>Break-even at</span><b>' +
      px((f || b).be_trigger) + (f ? "" : " / " + px(s.be_trigger)) + "</b></div></div>" + '<span class="state">' + state + "</span>";
  }
  function summary() {
    const s = data.summary || {};
    const cls = (s.net_pips || 0) < 0 ? "neg" : "pos";
    $("summary").innerHTML = [["Net pips", '<b class="' + cls + '">' + pip(s.net_pips) + "</b>"], ["Win rate", "<b>" + (s.win_rate == null ? "–" : s.win_rate + "%") + "</b>"],
      ["Profit factor", "<b>" + (s.profit_factor == null ? "–" : s.profit_factor) + "</b>"], ["Trades", "<b>" + (s.trades || 0) + "</b>"],
      ["Wins / losses", "<b>" + (s.wins || 0) + " / " + (s.losses || 0) + "</b>"], ["No-trigger days", "<b>" + (s.no_trigger || 0) + "</b>"]]
      .map((x) => '<div class="stat"><span>' + x[0] + "</span>" + x[1] + "</div>").join("") +
      '<p class="fine" style="grid-column:1/-1;margin:0">Since ' + esc(s.since || "start") + ". Pips at 1 pip = $0.10, from our price feed, before your broker's spread and commission.</p>";
  }
  function feed(list) {
    const rows = list.filter((d) => !d.pending && !(d.filled && d.filled.state === "open")).filter((d) => {
      const p = d.filled ? d.filled.result_pips : null;
      if (filter === "win") return p != null && p > 0.5;
      if (filter === "loss") return p != null && p < -0.5;
      if (filter === "none") return !d.filled;
      return true;
    });
    $("feed").innerHTML = rows.length ? rows.map((d) => {
      const f = d.filled, p = f ? f.result_pips : null;
      const cls = p == null ? "flat" : p > 0.5 ? "pos" : p < -0.5 ? "neg" : "flat";
      const mid = f ? "<b>" + f.direction + "</b> " + px(f.entry) + " → " + px(f.exit) + " · " + esc(f.status) + ' <span class="tag">' + myt(f.filled_at) + "</span>"
        : "Buy stop " + px(d.buy.zone_low) + " · Sell stop " + px(d.sell.zone_low) + " · neither reached";
      return '<article class="card ' + (f ? f.direction : "") + '"><div class="d"><b>' + esc(dayLabel(d.day)) + "</b>range " + px(d.buy.prev_range) +
        '</div><div class="mid">' + mid + '</div><div class="res ' + cls + '"><b>' + (f ? pip(p) : "–") + "</b><span class=\"fine\">pips</span></div></article>";
    }).join("") : (filter === 'all' ? '<div class="empty">No closed setups yet. The first live result will appear here after a trade closes or a day ends with no trigger.</div>' : '<div class="empty">No setups match.</div>');
  }
  function render() {
    const list = days();
    today(list); summary(); feed(list);
    $("updated").textContent = "Updated " + myt(data.updated, true);
    if (data.disclaimer) $("disclaimer").textContent = data.disclaimer;
  }
  async function load() {
    try {
      const r = await fetch(SRC + "?t=" + Date.now(), { cache: "no-store" });
      data = await r.json(); render();
    } catch (e) { $("updated").textContent = "Couldn't load signals (retrying)"; }
  }
  if (DEMO) { const b = $("banner"); b.hidden = false; b.textContent = "Demo: replay of past days through the signal engine (Dukascopy history). Not live signals."; }
  document.querySelector(".filters").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-f]"); if (!b) return;
    filter = b.dataset.f; document.querySelectorAll(".filters button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); if (data) feed(days());
  });
  load(); setInterval(load, 60000);
}());
