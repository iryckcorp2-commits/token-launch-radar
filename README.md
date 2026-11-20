# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/iryckcorp2-commits/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/iryckcorp2-commits/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over a sealed snapshot of every protocol DefiLlama tracks (14 Nov 2026, 758 protocols). It finds the protocols that still record no token and are not a wrapped or staked product of one that trades, ranks them by implied launch value, and hands in a dashboard with the board, a detail view per protocol, and a concrete farm plan for each.

The board holds 178 rows: the 40-protocol watchlist in full, plus 138 pre-token protocols below the $50M floor held to the same exclusion rule. Implied value is TVL times a category multiple fitted from the snapshot's own trading protocols (median market-cap / TVL per category, at least 5 comps, shrunk toward the global median, winsorized 0.05x to 1.0x), times a seven-day growth factor and a maturity factor for how long the protocol has run with no token. The top of the board is Steakhouse Financial at $494.3M implied, then Gauntlet ($294.4M), Veda ($279.8M), USDD ($193.1M) and Upshift ($99.4M); the board totals $2.86B of implied value. Every row carries a P25-P75 range, a FARM / WATCH / SKIP verdict from its value and its seven-day move, and a six-step farm plan with capital, gas and hold time. The model was checked leave-one-out on the 128 trading protocols (median error 92.5%, within 2x for 23.4%), against a flat 0.25x baseline (88.6%, 29.7%): TVL alone predicts market cap only loosely, and the category multiples earn their keep by fixing systematic bias, not by pretending to a price.

## Run it

```sh
node main.ts
```

The program reads `/input/snapshot.json` and writes `/output/board.json`, `/output/data.js`, the dashboard, the screenshots and `/output/dossier.json`. It uses only the Node.js 22 standard library, needs no network, and two runs produce byte-identical files (verified). For a local run against a snapshot file:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

The dashboard is static: open `dashboard/index.html` beside `data.js` (or serve the output directory). It is sortable and filterable, has a detail view per protocol that recomputes the implied value from the snapshot figures and checks it against `board.json`, a live-token view of the 24 set-aside protocols, and a Method tab with the calibration table, the out-of-sample check and the exclusion rule.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
