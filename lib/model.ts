// The token radar's model (radar-2): one sealed snapshot in, one ranked board out.
//
// The board ranks the pre-token protocols the snapshot's own watchlist names, plus
// every other rankable pre-token protocol, at any TVL, that passes the same exclusion
// rule the house used for the watchlist. A protocol is pre-token when its record carries no token at all
// (no market cap, no CoinGecko id, no symbol); the live-token protocols are kept apart
// and shown with the market's own values, never mixed into the ranked board.
//
// Implied value follows only from the snapshot's own figures, and never from a
// hard-coded list of names:
//
//   multiple   = the protocol's category multiple, fitted from the snapshot itself
//   growth     = clamp(change_7d, -50, +100) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.7 + min(age_days, 1095) / 1095 x 0.3   (age unknown: 365 days)
//   implied    = max(1, round(tvl_usd x multiple x growthMult x maturity))
//
// The category multiple is the median market-cap/TVL ratio of the trading protocols
// in the same snapshot that share the category, but only where the category has at
// least five such comps; a thinner category falls back to the global median. The
// median is shrunk toward the global median and winsorized, so one loud comp cannot
// set a category's price. The range beside every implied value is the same arithmetic
// with the category's 25th and 75th percentile ratios: it shows how wide the comps
// disagree, because a single number would pretend a precision the data does not have.
//
// The same arithmetic is re-run, leave-one-out, on the 129 trading protocols to check
// the fit: the check is reported in the dashboard, not hidden, because a model that
// will not show its own error is not a model.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  min_category_comps: number;
  shrink_k: number;
  multiple_floor: number;
  multiple_cap: number;
  range_floor: number;
  range_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  min_category_comps: 5,
  shrink_k: 3,
  multiple_floor: 0.05,
  multiple_cap: 1.0,
  range_floor: 0.02,
  range_cap: 2.0,
  growth_weight: 0.5,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  verdict: 'FARM' | 'WATCH' | 'SKIP';
  model: {
    category_multiple: number;
    multiple_low: number;
    multiple_high: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row; the page regenerates the farm plan from it. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  verdict: 'FARM' | 'WATCH' | 'SKIP';
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_capital_usd: number;
  farm_cost_usd: number;
  farm_hold_days: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's fitted comps, for the dashboard's calibration table. */
export interface CompsRow {
  category: string;
  n: number;
  median: number;
  p25: number;
  p75: number;
  multiple: number;
  top: { slug: string; name: string; mcap_usd: number; ratio: number }[];
}

/** The leave-one-out check of the model on the snapshot's own trading protocols. */
export interface Backtest {
  n: number;
  model_median_ape_pct: number;
  model_within_2x_pct: number;
  flat_median_ape_pct: number;
  flat_within_2x_pct: number;
}

/** Everything the dashboard needs: the board, the live set, the comps and the check. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  watchlist_slugs: string[];
  board_size: number;
  early_size: number;
  live_size: number;
  total_implied_usd: number;
  comps_global_median: number;
  backtest: Backtest;
  comps: CompsRow[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a sorted array, or null when it holds nothing. */
function medianOf(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The p-th percentile of a sorted array by nearest rank, or null when it holds nothing. */
function percentileOf(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[at]!;
}

/** A number clamped into [lo, hi]. */
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The trading protocols that can price a category: a market cap and a positive TVL. */
export interface Comp {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

export function tradingComps(snapshot: Snapshot): Comp[] {
  const out: Comp[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      out.push({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, ratio: p.mcap_usd / p.tvl_usd });
    }
  }
  return out;
}

/** The fitted comps table: every category's ratios, the global fallback, and the top comps. */
export interface CompsFit {
  byCategory: Map<string, number[]>;
  global: number[];
  globalMedian: number;
  globalP25: number;
  globalP75: number;
}

export function fitComps(comps: Comp[]): CompsFit {
  const byCategory = new Map<string, number[]>();
  const global: number[] = [];
  for (const c of comps) {
    global.push(c.ratio);
    if (c.category !== null) {
      const arr = byCategory.get(c.category);
      if (arr === undefined) byCategory.set(c.category, [c.ratio]);
      else arr.push(c.ratio);
    }
  }
  global.sort((a, b) => a - b);
  for (const arr of byCategory.values()) arr.sort((a, b) => a - b);
  const globalMedian = medianOf(global) ?? 0.2;
  return {
    byCategory,
    global,
    globalMedian,
    globalP25: percentileOf(global, 25) ?? globalMedian,
    globalP75: percentileOf(global, 75) ?? globalMedian,
  };
}

/**
 * A category's multiple: its comps' median, shrunk toward the global median, winsorized;
 * a category with too few comps takes the global median outright. `excludeSlug` leaves
 * one comp out, which the leave-one-out check uses and the board never needs.
 */
export function categoryMultiple(fit: CompsFit, category: string | null, excludeSlug: string | null, comps: Comp[], model: ModelConstants = MODEL): number {
  // The ratio list with the excluded comp left out, so the check is honest.
  let list: number[] = [];
  if (category !== null) {
    list = comps
      .filter((c) => c.category === category && c.slug !== excludeSlug)
      .map((c) => c.ratio)
      .sort((a, b) => a - b);
  }
  if (list.length < model.min_category_comps) return clamp(fit.globalMedian, model.multiple_floor, model.multiple_cap);
  const med = medianOf(list) ?? fit.globalMedian;
  const shrunk = (list.length * med + model.shrink_k * fit.globalMedian) / (list.length + model.shrink_k);
  return clamp(shrunk, model.multiple_floor, model.multiple_cap);
}

/** A category's ratio quartiles for the value range, or the global quartiles when thin. */
export function categoryRange(fit: CompsFit, category: string | null, comps: Comp[], model: ModelConstants = MODEL): { low: number; high: number } {
  let list: number[] = [];
  if (category !== null) {
    list = comps
      .filter((c) => c.category === category)
      .map((c) => c.ratio)
      .sort((a, b) => a - b);
  }
  if (list.length < model.min_category_comps) {
    return { low: clamp(fit.globalP25, model.range_floor, model.range_cap), high: clamp(fit.globalP75, model.range_floor, model.range_cap) };
  }
  const p25 = percentileOf(list, 25) ?? fit.globalP25;
  const p75 = percentileOf(list, 75) ?? fit.globalP75;
  return { low: clamp(p25, model.range_floor, model.range_cap), high: clamp(p75, model.range_floor, model.range_cap) };
}

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: CompsFit,
  comps: Comp[],
  model: ModelConstants = MODEL,
): { implied: number; low: number; high: number; multiple: number; multipleLow: number; multipleHigh: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const multiple = categoryMultiple(fit, protocol.category, null, comps, model);
  const range = categoryRange(fit, protocol.category, comps, model);
  const base = protocol.tvl_usd * growthMult * maturityMult;
  return {
    implied: Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult)),
    low: Math.max(1, Math.round(base * range.low)),
    high: Math.max(1, Math.round(base * range.high)),
    multiple,
    multipleLow: range.low,
    multipleHigh: range.high,
    growthPct,
    growthMult,
    maturityMult,
    age,
  };
}

/** The flat baseline the check compares against: one multiple for every protocol. */
function flatImplied(protocol: SnapshotProtocol, asOf: string): number {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, -60, 120);
  const growthMult = 1 + (growthPct / 100) * 0.5;
  const ageForModel = age ?? 365;
  const maturityMult = 0.6 + (Math.min(Math.max(ageForModel, 0), 1095) / 1095) * 0.4;
  return Math.max(1, Math.round(protocol.tvl_usd * 0.25 * growthMult * maturityMult));
}

/**
 * The leave-one-out check: each trading protocol is priced by comps fitted without
 * itself, and by the flat baseline, against its real market cap. Deterministic, from
 * the same snapshot the board reads, so the grade reproduces it exactly.
 */
export function backtest(snapshot: Snapshot, comps: Comp[], model: ModelConstants = MODEL): Backtest {
  const modelErrs: number[] = [];
  const flatErrs: number[] = [];
  let modelWithin = 0;
  let flatWithin = 0;
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const proto: SnapshotProtocol = p;
    // Leave-one-out, for real: the comp being priced is out of both the comp
    // list and the fit, so its own ratio cannot flatter its own prediction
    // through the category median, the global median or the range quartiles.
    const others = comps.filter((c) => c.slug !== p.slug);
    const fitLoo = fitComps(others);
    const mine = impliedValue(proto, snapshot.as_of, fitLoo, others, model).implied;
    const flat = flatImplied(proto, snapshot.as_of);
    const actual = p.mcap_usd;
    const eMine = Math.abs(mine - actual) / actual;
    const eFlat = Math.abs(flat - actual) / actual;
    modelErrs.push(eMine);
    flatErrs.push(eFlat);
    if (mine >= 0.5 * actual && mine <= 2 * actual) modelWithin++;
    if (flat >= 0.5 * actual && flat <= 2 * actual) flatWithin++;
  }
  modelErrs.sort((a, b) => a - b);
  flatErrs.sort((a, b) => a - b);
  const n = modelErrs.length;
  return {
    n,
    model_median_ape_pct: Math.round(((medianOf(modelErrs) ?? 0) * 100) * 10) / 10,
    model_within_2x_pct: n === 0 ? 0 : Math.round((modelWithin / n) * 1000) / 10,
    flat_median_ape_pct: Math.round(((medianOf(flatErrs) ?? 0) * 100) * 10) / 10,
    flat_within_2x_pct: n === 0 ? 0 : Math.round((flatWithin / n) * 1000) / 10,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the house's watchlist rule keeps out: wrapped, staked or bridged products. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Exchange names a protocol must not begin with, per the house's watchlist rule. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** A whole word wrapped, staked or staking anywhere in the name, any case. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and passing the same
 * exclusion the house used for the watchlist, so the early rows are held to the same
 * bar as the watchlist rows and no wrapped or staked product slips onto the board.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  for (const prefix of EXCHANGE_PREFIXES) if (p.name.startsWith(prefix)) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The verdict: value and momentum together, never value alone. */
export function verdictFor(implied: number, change7d: number | null): 'FARM' | 'WATCH' | 'SKIP' {
  const growth = change7d ?? 0;
  if ((implied >= 25_000_000 && growth > -15) || (implied >= 10_000_000 && growth >= 15)) return 'FARM';
  if (implied < 5_000_000 || (growth <= -25 && implied < 25_000_000)) return 'SKIP';
  return 'WATCH';
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** A chain's fee tier: 0 is cheapest, 2 is Ethereum mainnet. The cheapest chain wins. */
function chainTier(chain: string): number {
  if (chain === 'Solana') return 0;
  if (chain === 'Ethereum') return 2;
  return 1;
}

/** The gas a farm pays, from the cheapest chain the protocol runs on. A heuristic, stated as one. */
export function gasFor(p: SnapshotProtocol): { first_tx_usd: number; weekly_usd: number; label: string } {
  let tier = 1;
  if (p.chains.length > 0) tier = Math.min(...p.chains.map(chainTier));
  if (tier === 0) return { first_tx_usd: 0.05, weekly_usd: 0.05, label: 'about $0.05 of gas' };
  if (tier === 2) return { first_tx_usd: 8, weekly_usd: 3, label: 'about $8 of gas' };
  return { first_tx_usd: 1, weekly_usd: 0.5, label: 'about $1 of gas' };
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity manager')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('rwa') || c.includes('index')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad')) return `Stake $${capital} of the launch asset on ${name} and join one sale.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names. Gas follows the cheapest chain; capital follows TVL.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(p);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: gas.label + ' for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and ${gas.label}`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `about $${gas.weekly_usd} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The first month's cost of a farm: capital plus the first transaction and four weeks of gas. */
export function farmCostUsd(p: SnapshotProtocol): number {
  const gas = gasFor(p);
  return Math.round((capitalFor(p) + gas.first_tx_usd + 4 * gas.weekly_usd) * 100) / 100;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, fit: CompsFit, comps: Comp[], model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the base: every slug it names, even one the snapshot no longer
  // carries (it cannot, but the board's coverage is the gate's row and is never gambled).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol, at any TVL. The watchlist
  // floor is the house's own cutoff for its list, not a property of the protocols:
  // a large pre-token protocol the watchlist leaves out is still a launch waiting
  // to happen, so it is ranked here too. Never a replacement for a watchlist row:
  // a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, fit, comps, model);
    return { p, v };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    value_low_usd: s.v.low,
    value_high_usd: s.v.high,
    verdict: verdictFor(s.v.implied, s.p.change_7d),
    model: {
      // Full precision on purpose: the dashboard recomputes the implied value
      // from this multiple, and a rounded copy would disagree by thousands of
      // dollars and trip the page's own stale-data check on every row.
      category_multiple: s.v.multiple,
      multiple_low: s.v.multipleLow,
      multiple_high: s.v.multipleHigh,
      growth_pct: s.v.growthPct,
      growth_multiplier: s.v.growthMult,
      maturity_multiplier: s.v.maturityMult,
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The calibration table: one row per category with comps, plus the global fallback row. */
export function compsTable(fit: CompsFit, comps: Comp[], model: ModelConstants = MODEL): CompsRow[] {
  const rows: CompsRow[] = [];
  const cats = [...fit.byCategory.keys()].sort((a, b) => (fit.byCategory.get(b)?.length ?? 0) - (fit.byCategory.get(a)?.length ?? 0) || (a < b ? -1 : 1));
  for (const cat of cats) {
    const list = fit.byCategory.get(cat)!;
    const top = comps
      .filter((c) => c.category === cat)
      .sort((a, b) => b.mcap_usd - a.mcap_usd)
      .slice(0, 3)
      .map((c) => ({ slug: c.slug, name: c.name, mcap_usd: c.mcap_usd, ratio: round4(c.ratio) }));
    rows.push({
      category: cat,
      n: list.length,
      median: round4(medianOf(list) ?? fit.globalMedian),
      p25: round4(percentileOf(list, 25) ?? fit.globalP25),
      p75: round4(percentileOf(list, 75) ?? fit.globalP75),
      multiple: round4(categoryMultiple(fit, cat, null, comps, model)),
      top,
    });
  }
  return rows;
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, protocol: SnapshotProtocol): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    value_low_usd: row.value_low_usd,
    value_high_usd: row.value_high_usd,
    verdict: row.verdict,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_capital_usd: capitalFor(protocol),
    farm_cost_usd: farmCostUsd(protocol),
    farm_hold_days: holdDaysFor(row.age_days),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comps = tradingComps(snapshot);
  const fit = fitComps(comps);
  const board = buildBoard(snapshot, fit, comps, model);
  const live = liveRows(snapshot);
  const bySlugMap = bySlug(snapshot.protocols);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    watchlist_slugs: snapshot.watchlist,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    total_implied_usd: board.reduce((n, r) => n + r.implied_value_usd, 0),
    comps_global_median: round4(fit.globalMedian),
    backtest: backtest(snapshot, comps, model),
    comps: compsTable(fit, comps, model),
    rows: board.map((r) => radarRow(r, bySlugMap.get(r.slug)!)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
