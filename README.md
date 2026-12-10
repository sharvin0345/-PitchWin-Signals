# PitchWin Signals

Public, static signal page for the **NY Open 15m Opening Range Breakout + 50% Fibonacci pullback** strategy on **XAUUSD** and **NAS100**.

- `index.html`, `app.js` and `styles.css` make up the page. It reads `signals.json` (live, updated by the runner) every 60 s.
- `?demo=1` loads `demo-signals.json`, a replay of recent New York sessions on real Dukascopy M1 prices.
- Rules: the opening range is the first 15m candle (09:30–09:45 New York). The first 5m close outside it sets BUY/SELL. Entry is a limit at the 50% Fib from the opposite range edge to the breakout extreme. SL goes beyond the opposite edge, TP1/TP2/TP3 sit at 1R/2R/3R, SL moves to entry after TP1, and everything is flat at 16:00 New York.

Not financial advice.

Live page: https://sharvin0345.github.io/-PitchWin-Signals/ · Replay: https://sharvin0345.github.io/-PitchWin-Signals/?demo=1
