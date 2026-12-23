// 24h Momentum, 24h Rebal, Top4, Gate+.5%, 75% Inv, 14% Start
//
// Paper-only bot for the solana-bars-1h template (bars-replay/v1): 72 hourly
// bars, seven symbols, long only, no warm-up history. Slow momentum chosen
// for robustness across one unknown 3-day regime, not fitted to dev data:
//   - Bar 0: a starter sleeve puts 14% of equity equally across all seven
//     symbols, so the bot is never pure cash while the 24-bar lookback has
//     no history, and the seven fills anchor the minimum-trades guardrail.
//   - Every 24 bars from bar 24: rank by trailing 24-bar return, keep the
//     top four whose return clears a +0.5% gate, sell the rest first and
//     queue the buys for the next bar once sell proceeds are cash. Each
//     held name is topped up toward 75%/4 of equity, under the 25% cap.
//   - If the gate keeps everything out, the bot sells down to cash and only
//     has to lose less than buy-and-hold; in a rising window it holds the
//     four leaders at size. No stop-loss: local cold-start tests showed
//     stops and fast rotation churned away more in fees than they saved.
// Local evidence (dev 136 bars, 17 cold-start 72h windows): median -$15 vs
// buy-and-hold median -$385, beat buy-and-hold 13/17, min 14 trades, worst
// drawdown 3.2%. Deterministic: no clock, randomness, network, or env reads.

import { BPS, runBars, type BarsState, type BuyInput, type OrderInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 24;
const REBALANCE = 24;
const TOP_N = 4;
const GATE_BPS = 50n; // trailing return must exceed +0.5%
const INVEST_BPS = 7500n; // 75% of equity across the top four
const STARTER_BPS = 1400n; // 14% equal-weight sleeve on bar 0
const MAX_SLIPPAGE_BPS = 10_000; // house-baseline style: fills matter at this size

const closes = new Map<string, (bigint | null)[]>();
let nextRebalance = LOOKBACK;
let queuedBuys: string[] | null = null;
let started = false;

function leaders(state: BarsState): string[] {
  const scored: { symbol: string; now: bigint; then: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const series = closes.get(symbol) ?? [];
    const now = series[series.length - 1];
    const then = series[series.length - 1 - LOOKBACK];
    if (now == null || then == null) continue;
    if (now * BPS > then * (BPS + GATE_BPS)) scored.push({ symbol, now, then });
  }
  scored.sort((a, b) => {
    const left = a.now * b.then;
    const right = b.now * a.then;
    return left > right ? -1 : left < right ? 1 : 0;
  });
  const slots = Math.min(TOP_N, state.hello.caps.max_open_positions, state.hello.caps.max_orders_per_bar);
  return scored.slice(0, slots).map((x) => x.symbol);
}

function topUpBuys(state: BarsState, symbols: readonly string[]): BuyInput[] {
  const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
  const perName = (state.equity * INVEST_BPS) / BPS / BigInt(TOP_N);
  const weightCap = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / BPS;
  const orders: BuyInput[] = [];
  let cashLeft = state.cash;
  for (const symbol of symbols) {
    if (state.close(symbol) === null) continue;
    const held = state.positions.get(symbol);
    const heldValue = held ? state.value(symbol, held.qty) : 0n;
    let size = perName - heldValue;
    if (size > weightCap - heldValue) size = weightCap - heldValue;
    if (size > cashLeft) size = cashLeft;
    if (size < minNotional) continue;
    cashLeft -= size;
    orders.push({ side: 'buy', symbol, notional_quote_units: size, max_slippage_bps: MAX_SLIPPAGE_BPS });
  }
  return orders;
}

await runBars({
  onBatch(state, batch) {
    for (const { symbol } of state.hello.symbols) {
      const series = closes.get(symbol) ?? [];
      series.push(state.close(symbol));
      closes.set(symbol, series);
    }
    if (state.warmingUp) return [];

    if (!started) {
      started = true;
      const names = state.hello.symbols.map((s) => s.symbol).filter((s) => state.close(s) !== null);
      const each = (state.equity * STARTER_BPS) / BPS / BigInt(names.length);
      if (each < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      return names.map((symbol) => ({
        side: 'buy' as const,
        symbol,
        notional_quote_units: each,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      }));
    }

    if (queuedBuys !== null) {
      const orders = topUpBuys(state, queuedBuys);
      queuedBuys = null;
      return orders;
    }

    if (batch.seq < nextRebalance) return [];
    nextRebalance = batch.seq + REBALANCE;
    const want = leaders(state);
    const sells: OrderInput[] = [...state.positions]
      .filter(([symbol]) => !want.includes(symbol))
      .map(([symbol, p]) => ({ side: 'sell', symbol, qty: p.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }));
    if (sells.length === 0) return topUpBuys(state, want);
    queuedBuys = want;
    return sells;
  },
});
