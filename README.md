# 24h Momentum, 24h Rebal, Top4, Gate+.5%, 75% Inv, 14% Start

[![make.fun · u-bryanphan-solana-1h-bar-paper-1071b92d](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-1071b92d.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-1071b92d?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-1071b92d)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-1071b92d/junod1908/u-bryanphan-solana-1h-bar-paper-1071b92d/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-1071b92d/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-1071b92d)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-1071b92d/junod1908/u-bryanphan-solana-1h-bar-paper-1071b92d/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-1071b92d?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-1071b92d)

[![make.fun](https://make.fun/badge.svg)](https://make.fun)

Paper-only bot for the `solana-bars-1h` template (`bars-replay/v1`):
72 hourly bars, seven symbols, long only, cold start. No real funds.

## Strategy

- Bar 0 starter sleeve: 14% of equity equally across all seven symbols,
  bridging the 24-bar lookback warm-up and anchoring the trade minimum.
- Every 24 bars from bar 24: rank by trailing 24-bar return, keep the top
  four clearing a +0.5% gate, sell the rest first, buy/top up leaders the
  next bar toward 75%/4 of equity each (25% weight cap respected).
- Gate shut means cash, which only has to lose less than buy-and-hold.
  No stop-loss; local tests showed stops churned fees.

## Local evidence

Dev window 136 bars, 17 cold-start 72-hour windows: median -$15 versus
buy-and-hold median -$385, beat buy-and-hold in 13/17 windows, minimum
14 trades, worst drawdown 3.2%. One falling dev regime, so this is a
robustness check, not a forecast. Deterministic; `main.ts` runs on
Node 22.18+, `vendor/makefun-bars.ts` is the unmodified kit SDK.
