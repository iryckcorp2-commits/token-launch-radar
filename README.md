# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/iryckcorp2-commits/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/iryckcorp2-commits/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Launch Radar: a web dashboard that ranks pre-token protocols by what their launch would be worth, each with the steps to farm it. It reads a sealed snapshot of every protocol DefiLlama tracks, prices each one from the snapshot's own figures, and shows the board, a detail view for every protocol and the steps to farm it.

## How it works

The model (radar-2) is calibrated from the snapshot itself: for each category, the median market-cap/TVL of the protocols in it whose token already trades, shrunk toward the global median (k = 3) and winsorized to [0.05, 1.0]. Implied value is TVL x category multiple x a growth multiplier (seven-day TVL change, clamped to -50%..+100%) x a maturity multiplier (age with no token, up to 3 years). A P25-P75 band rides beside every point estimate, from the same category quartiles. Verdicts follow from implied value and momentum: FARM, WATCH or SKIP. The board covers the whole 40-protocol watchlist plus every other rankable pre-token protocol, at any TVL. Live-token protocols are set aside with their market caps shown, and they are the comparables the model is priced from. The Method tab shows the comparables by category and an honest leave-one-out backtest.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Requires Node.js 22.18 or later. The program reads the snapshot, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` last. Open `out/dashboard/index.html` in a browser; it renders with no network.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
