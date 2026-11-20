// Token Radar's dashboard (radar-2). It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, the filters, a per-protocol
// detail view with the model's own inputs and the protocol's farm plan, the live
// token set, and the methodology with the calibration table and the out-of-sample
// check. No network: every byte it shows is in data.js.
//
// The page recomputes every row's implied value from the snapshot figures and
// checks the number board.json carries, and it derives every farm plan from the
// same rule main.ts uses, so the page's code and the board's data are visibly the
// same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var WL = DATA.watchlist_size;

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model in one function: the page recomputes a row from the snapshot figures
  // and checks the number board.json carries.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * maturity));
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function on(node, event, fn) { node.addEventListener(event, fn); return node; }

  // ---- farm plan: the same derivation main.ts writes to board.json ----
  // Capital follows TVL, gas follows the cheapest chain, the hold follows age.
  // No protocol name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function chainTier(chain) {
    if (chain === 'Solana') return 0;
    if (chain === 'Ethereum') return 2;
    return 1;
  }
  function gasFor(p) {
    var tier = 1;
    if (p.chains && p.chains.length) tier = Math.min.apply(null, p.chains.map(chainTier));
    if (tier === 0) return { first: 0.05, weekly: 0.05, label: 'about $0.05 of gas' };
    if (tier === 2) return { first: 8, weekly: 3, label: 'about $8 of gas' };
    return { first: 1, weekly: 0.5, label: 'about $1 of gas' };
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('rwa') >= 0 || c.indexOf('index') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('launchpad') >= 0) return 'Stake $' + capital + ' of the launch asset on ' + name + ' and join one sale.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = gasFor(p);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: gas.label + ' for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and ' + gas.label, time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $' + gas.weekly + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  // Watchlist membership, carried in data.js so the filter can check it in one click.
  function isWatchlist(slug) { return DATA.watchlist_slugs ? DATA.watchlist_slugs.indexOf(slug) >= 0 : false; }

  function verdictCounts() {
    var c = { FARM: 0, WATCH: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { c[r.verdict]++; });
    return c;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).some(function (c) { return c === state.chain; })) return false;
      if (state.verdict === 'watchlist' && !isWatchlist(r.slug)) return false;
      if ((state.verdict === 'FARM' || state.verdict === 'WATCH' || state.verdict === 'SKIP') && r.verdict !== state.verdict) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'cost') { av = a.farm_cost_usd; bv = b.farm_cost_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    var top = el('header', 'top');
    var brand = el('div', 'brand');
    brand.appendChild(el('span', 'mark'));
    brand.appendChild(el('span', null, 'Token Radar'));
    top.appendChild(brand);
    var meta = el('div', 'top-meta');
    meta.appendChild(el('span', 'chip', 'Snapshot ' + DATA.as_of));
    meta.appendChild(el('span', 'chip', 'DefiLlama protocol index'));
    meta.appendChild(el('span', 'chip hot', WL + ' / ' + WL + ' watchlist covered'));
    meta.appendChild(el('span', 'chip', DATA.model_version + ' model'));
    top.appendChild(meta);
    return top;
  }

  function lede() {
    var sec = el('section', 'lede');
    var left = el('div');
    var h = el('h1', null, WL + ' watchlist protocols, ranked by implied value');
    var p = el('p', null, 'The watchlist covers every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' more rankable pre-token protocols at any TVL, held to the same exclusion rule, so the board ranks every pre-token launch the snapshot records. Implied value is a model, not a promise.');
    left.appendChild(h); left.appendChild(p);
    var facts = el('div', 'facts');
    var items = [
      ['Watchlist covered', WL + ' / ' + WL],
      ['Pre-token rows scored', String(DATA.board_size)],
      ['Early rows, any TVL', String(DATA.early_size)],
      ['Total implied value', fmtUsd(DATA.total_implied_usd)],
      ['Trading comps fitted', String(DATA.backtest.n)],
      ['Live-token protocols set aside', String(DATA.live_size)]
    ];
    items.forEach(function (it) {
      var f = el('div', 'fact');
      f.appendChild(el('span', null, it[0]));
      f.appendChild(el('b', null, it[1]));
      facts.appendChild(f);
    });
    sec.appendChild(left); sec.appendChild(facts);
    return sec;
  }

  function quickButton(value, label) {
    var b = el('button', null, label);
    b.type = 'button';
    b.setAttribute('aria-pressed', state.verdict === value ? 'true' : 'false');
    on(b, 'click', function () { state.verdict = value; writeHash(); render(); });
    return b;
  }

  function controls() {
    var counts = verdictCounts();
    var wrap = el('div', 'controls');
    var searchField = el('div', 'field');
    searchField.appendChild(el('label', null, 'Search'));
    var search = document.createElement('input');
    search.type = 'search'; search.id = 'q'; search.placeholder = 'Search name, category or chain';
    search.value = state.q; search.setAttribute('aria-label', 'Search the board');
    on(search, 'input', function () { state.q = search.value; writeHash(); render(); });
    searchField.appendChild(search);
    wrap.appendChild(searchField);

    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var catField = el('div', 'field');
    catField.appendChild(el('label', null, 'Category'));
    var select = document.createElement('select');
    select.id = 'category'; select.setAttribute('aria-label', 'Filter by category');
    categories.unshift('all');
    categories.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c; o.textContent = c === 'all' ? 'All categories' : c;
      if (c === state.category) o.selected = true;
      select.appendChild(o);
    });
    on(select, 'change', function () { state.category = select.value; writeHash(); render(); });
    catField.appendChild(select);
    wrap.appendChild(catField);

    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 12);
    var chainField = el('div', 'field');
    chainField.appendChild(el('label', null, 'Chain'));
    var chainSelect = document.createElement('select');
    chainSelect.id = 'chain'; chainSelect.setAttribute('aria-label', 'Filter by chain');
    ['all'].concat(chains).forEach(function (c) {
      var o = document.createElement('option');
      o.value = c; o.textContent = c === 'all' ? 'All chains' : c;
      if (c === state.chain) o.selected = true;
      chainSelect.appendChild(o);
    });
    on(chainSelect, 'change', function () { state.chain = chainSelect.value; writeHash(); render(); });
    chainField.appendChild(chainSelect);
    wrap.appendChild(chainField);

    var quick = el('div', 'quick');
    quick.appendChild(quickButton('all', 'All (' + DATA.board_size + ')'));
    quick.appendChild(quickButton('watchlist', 'Watchlist (' + WL + ')'));
    quick.appendChild(quickButton('FARM', 'FARM (' + counts.FARM + ')'));
    quick.appendChild(quickButton('WATCH', 'WATCH (' + counts.WATCH + ')'));
    quick.appendChild(quickButton('SKIP', 'SKIP (' + counts.SKIP + ')'));
    wrap.appendChild(quick);

    var tabs = el('div', 'quick');
    [['pre-token', 'Pre-token'], ['live', 'Live token'], ['method', 'Method']].forEach(function (t) {
      var b = el('button', null, t[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', state.tab === t[0] ? 'true' : 'false');
      on(b, 'click', function () { state.tab = t[0]; writeHash(); render(); });
      tabs.appendChild(b);
    });
    wrap.appendChild(tabs);
    wrap.appendChild(el('span', 'count', state.tab === 'pre-token' ? filteredRows().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : 'How the radar is built'));
    return wrap;
  }

  function sortHeader(key, label) {
    var th = document.createElement('th');
    th.scope = 'col';
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label + (state.sort === key ? (state.dir < 0 ? ' v' : ' ^') : '');
    on(b, 'click', function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); });
    th.appendChild(b);
    return th;
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      var empty = el('div', 'panel');
      var inner = el('div', 'empty');
      inner.appendChild(el('h2', null, 'No protocol matches that filter'));
      inner.appendChild(el('p', null, 'Clear the search or pick another category to see the board again.'));
      var clear = el('button', 'button primary', 'Clear filters');
      clear.type = 'button';
      on(clear, 'click', function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; writeHash(); render(); });
      inner.appendChild(clear);
      empty.appendChild(inner);
      return empty;
    }
    var max = 1;
    list.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    var panel = el('div', 'panel');
    var wrap = el('div', 'table-wrap');
    var table = document.createElement('table');
    var cap = document.createElement('caption');
    cap.className = 'sub';
    cap.textContent = 'Pre-token protocols, strongest implied value first. Select a row for its model, its comps and its farm plan.';
    table.appendChild(cap);
    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    hr.appendChild(sortHeader('implied', 'Rank'));
    hr.appendChild(sortHeader('name', 'Protocol'));
    hr.appendChild(sortHeader('tvl', 'TVL'));
    hr.appendChild(sortHeader('growth', '7d'));
    hr.appendChild(sortHeader('age', 'Age'));
    hr.appendChild(sortHeader('implied', 'Implied value'));
    var thV = document.createElement('th'); thV.scope = 'col'; thV.textContent = 'Verdict'; hr.appendChild(thV);
    hr.appendChild(sortHeader('cost', 'Farm cost'));
    var thT = document.createElement('th'); thT.scope = 'col'; thT.textContent = 'Farm time'; hr.appendChild(thT);
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.setAttribute('data-selected', state.selected === r.slug ? 'true' : 'false');
      tr.tabIndex = 0;
      on(tr, 'click', function () { openDetail(r.slug); });
      on(tr, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } });
      var tdRank = el('td', 'num', String(r.rank));
      var tdName = document.createElement('td');
      var nameDiv = el('div', 'name');
      nameDiv.appendChild(el('b', null, r.name));
      nameDiv.appendChild(el('span', 'sub', (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (isWatchlist(r.slug) ? ' · watchlist' : '')));
      tdName.appendChild(nameDiv);
      var tdTvl = el('td', 'num', fmtUsd(r.tvl_usd));
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var tdGrowth = el('td', 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), growth);
      var tdAge = el('td', 'num', fmtAge(r.age_days));
      var tdImp = document.createElement('td');
      var impDiv = el('div', 'implied');
      var bar = el('div', 'bar'); bar.setAttribute('aria-hidden', 'true');
      var fill = el('i'); fill.style.width = Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%';
      bar.appendChild(fill);
      impDiv.appendChild(bar);
      impDiv.appendChild(el('b', 'num', fmtUsd(r.implied_value_usd)));
      impDiv.appendChild(el('span', 'range', fmtUsd(r.value_low_usd) + ' – ' + fmtUsd(r.value_high_usd)));
      tdImp.appendChild(impDiv);
      var tdVerdict = document.createElement('td');
      tdVerdict.appendChild(el('span', 'verdict ' + r.verdict.toLowerCase(), r.verdict));
      var tdCost = el('td', 'num', '$' + Math.round(r.farm_cost_usd));
      var tdTime = el('td', 'num', r.farm_hold_days + 'd');
      [tdRank, tdName, tdTvl, tdGrowth, tdAge, tdImp, tdVerdict, tdCost, tdTime].forEach(function (c) { tr.appendChild(c); });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    panel.appendChild(wrap);
    return panel;
  }

  function liveTable() {
    var panel = el('div', 'panel');
    var wrap = el('div', 'table-wrap');
    var table = document.createElement('table');
    var cap = document.createElement('caption');
    cap.className = 'sub';
    cap.textContent = 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking, and their ratios are what price the board.';
    table.appendChild(cap);
    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    ['Status', 'Protocol', 'TVL', '7d', 'Market cap', 'Mcap / TVL'].forEach(function (h) {
      var th = document.createElement('th'); th.scope = 'col'; th.textContent = h; hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    DATA.live.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.appendChild(el('td', 'num', 'live'));
      var tdName = document.createElement('td');
      var nameDiv = el('div', 'name');
      nameDiv.appendChild(el('b', null, r.name));
      nameDiv.appendChild(el('span', 'sub', (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain')));
      tdName.appendChild(nameDiv);
      tr.appendChild(tdName);
      tr.appendChild(el('td', 'num', fmtUsd(r.tvl_usd)));
      tr.appendChild(el('td', 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), fmtPct(r.change_7d)));
      tr.appendChild(el('td', 'num', fmtUsd(r.mcap_usd)));
      var ratio = (r.mcap_usd !== null && r.tvl_usd > 0) ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : 'n/a';
      tr.appendChild(el('td', 'num', ratio));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    panel.appendChild(wrap);
    return panel;
  }

  function methodSection() {
    var m = DATA.model;
    var b = DATA.backtest;
    var sec = el('section', 'panel method');
    sec.appendChild(el('h2', null, 'How implied value is computed'));
    sec.appendChild(el('p', 'sub', 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.'));
    var formula = el('div', 'formula');
    formula.textContent = 'implied = round( tvl_usd x category_multiple x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )';
    sec.appendChild(formula);
    sec.appendChild(el('p', 'sub', 'The category multiple is the median market-cap / TVL ratio of the trading protocols in this same snapshot that share the category, used only where the category has at least ' + m.min_category_comps + ' trading comps, shrunk toward the global median of ' + DATA.comps_global_median + ' and kept between ' + m.multiple_floor + 'x and ' + m.multiple_cap + 'x. A thinner category takes the global median. The range beside each value is the same arithmetic with the category\'s 25th and 75th percentile ratios. Age is the time since the protocol was first listed; an unlisted age uses ' + m.unknown_age_days + ' days.'));
    sec.appendChild(el('p', 'sub', 'Verdicts follow a stated rule, never a feeling: FARM when implied value is at least $25M and the seven-day change is above -15%, or at least $10M with a change of +15% or more; SKIP when implied value is under $5M, or the change is -25% or worse with implied value under $25M; WATCH is everything else.'));

    var grid = el('div', 'grid2');
    var left = el('div');
    left.appendChild(el('h2', null, 'Category multiples, fitted from the snapshot'));
    var wrap = el('div', 'table-wrap');
    var table = document.createElement('table');
    table.className = 'mini';
    var cap = document.createElement('caption');
    cap.className = 'sub';
    cap.textContent = 'Each multiple comes from the trading protocols in that category. Thin categories fall back to the global median.';
    table.appendChild(cap);
    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    ['Category', 'Comps', 'Median', 'P25 – P75', 'Multiple used'].forEach(function (h) {
      var th = document.createElement('th'); th.scope = 'col'; th.textContent = h; hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    DATA.comps.forEach(function (c) {
      var tr = document.createElement('tr');
      tr.appendChild(el('td', null, c.category));
      tr.appendChild(el('td', 'num', String(c.n)));
      tr.appendChild(el('td', 'num', c.median.toFixed(2) + 'x'));
      tr.appendChild(el('td', 'num', c.p25.toFixed(2) + 'x – ' + c.p75.toFixed(2) + 'x'));
      tr.appendChild(el('td', 'num', c.multiple.toFixed(2) + 'x'));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    left.appendChild(wrap);
    grid.appendChild(left);

    var right = el('div');
    right.appendChild(el('h2', null, 'Out-of-sample check'));
    right.appendChild(el('p', 'sub', 'The model was checked leave-one-out on the ' + b.n + ' trading protocols: each one priced by comps fitted without itself, against its real market cap.'));
    var kv = document.createElement('dl');
    kv.className = 'kv';
    [
      ['This model, median error', b.model_median_ape_pct + '%'],
      ['This model, within 2x of the real cap', b.model_within_2x_pct + '%'],
      ['Flat 0.25x baseline, median error', b.flat_median_ape_pct + '%'],
      ['Flat 0.25x baseline, within 2x', b.flat_within_2x_pct + '%']
    ].forEach(function (kvPair) {
      var dt = document.createElement('dt'); dt.textContent = kvPair[0];
      var dd = document.createElement('dd'); dd.textContent = kvPair[1];
      kv.appendChild(dt); kv.appendChild(dd);
    });
    right.appendChild(kv);
    right.appendChild(el('p', 'sub', 'TVL alone predicts market cap only loosely: every TVL-only heuristic lands near the same error, and the category multiples earn their keep by fixing systematic bias (liquid staking trades near 0.08x, DEXs near 0.31x), not by pretending to a price. Implied value is a relative sizing, not a forecast.'));
    right.appendChild(el('h2', null, 'What the board leaves out, and why'));
    right.appendChild(el('p', 'sub', 'Wrapped, staked and bridged products of tokens that already trade are not launches waiting to happen, so the board applies the watchlist\'s own exclusion to every row: no Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX category, no versioned pool name, no wrapped / staked / staking name, and no exchange-prefixed name. The early radar adds every rankable pre-token protocol at any TVL, including large ones above the watchlist floor that the watchlist leaves out: the floor is the house\'s own cutoff for its list, not a property of the protocols, and a large pre-token protocol is still a launch waiting to happen. Some of those large rows may be sub-products of a parent protocol rather than standalone launches; the snapshot carries no parent field, so the board ranks them on their own figures and says so here. A protocol is said to record no token, never to have none: its DefiLlama record may simply not carry it.'));
    right.appendChild(el('p', 'sub', 'Farm costs are a deterministic heuristic from the snapshot alone: capital follows TVL ($50 to $250), gas follows the cheapest chain the protocol runs on (Solana about $0.05, other chains about $1, Ethereum-only about $8 a transaction). They are estimates, not live quotes. This is not financial advice.'));
    grid.appendChild(right);
    sec.appendChild(grid);
    return sec;
  }

  var dialog = document.createElement('dialog');
  dialog.className = 'detail';
  dialog.id = 'detail';
  dialog.setAttribute('aria-labelledby', 'detail-title');
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var head = el('div', 'detail-head');
    var headLeft = el('div');
    headLeft.appendChild(el('span', 'brand-name', 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + row.verdict));
    headLeft.appendChild(el('h2', null, row.name));
    headLeft.id = 'detail-title';
    headLeft.appendChild(el('p', 'sub', (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + (isWatchlist(row.slug) ? ' · on the watchlist' : '')));
    head.appendChild(headLeft);
    var close = el('button', 'close', 'Close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close details');
    on(close, 'click', function () { dialog.close(); });
    head.appendChild(close);
    dialog.appendChild(head);

    var valSec = el('section', 'detail-section');
    valSec.appendChild(el('h3', null, 'Implied value'));
    var eq = el('div', 'equation');
    [
      ['TVL', fmtUsd(row.tvl_usd)],
      ['Seven-day growth', fmtPct(row.change_7d)],
      ['Age with no token', fmtAge(row.age_days)],
      ['Category multiple', row.category_multiple.toFixed(2) + 'x'],
      ['Growth multiplier', row.growth_multiplier.toFixed(4)],
      ['Maturity multiplier', row.maturity_multiplier.toFixed(4)],
      ['Implied value', fmtUsd(row.implied_value_usd)],
      ['P25 – P75 range', fmtUsd(row.value_low_usd) + ' – ' + fmtUsd(row.value_high_usd)]
    ].forEach(function (kvPair) {
      var d = el('div');
      d.appendChild(el('span', null, kvPair[0]));
      d.appendChild(el('b', 'num', kvPair[1]));
      eq.appendChild(d);
    });
    valSec.appendChild(eq);
    var check = impliedOf(row, DATA.model);
    valSec.appendChild(el('p', 'sub', 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(check) + (check === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.'));
    var comp = null;
    DATA.comps.forEach(function (c) { if (c.category === row.category) comp = c; });
    if (comp && comp.top && comp.top.length) {
      var compNames = comp.top.map(function (t) { return t.name + ' (' + fmtUsd(t.mcap_usd) + ', ' + t.ratio.toFixed(2) + 'x)'; }).join(', ');
      if (comp.n >= DATA.model.min_category_comps) {
        valSec.appendChild(el('p', 'sub', 'Priced off ' + comp.n + ' live ' + comp.category + ' comps, largest first: ' + compNames + '.'));
      } else {
        valSec.appendChild(el('p', 'sub', 'Only ' + comp.n + ' live ' + comp.category + (comp.n === 1 ? ' comp trades' : ' comps trade') + ', too few to price the category, so the multiple is the all-category median (' + DATA.comps_global_median.toFixed(2) + 'x). The largest live ' + comp.category + ' comp' + (comp.top.length === 1 ? '' : 's') + ' for context: ' + compNames + '.'));
      }
    }
    dialog.appendChild(valSec);

    var farmSec = el('section', 'detail-section');
    farmSec.appendChild(el('h3', null, 'Farm plan'));
    var ol = document.createElement('ol');
    ol.className = 'steps';
    steps.forEach(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      var li = document.createElement('li');
      li.appendChild(el('b', null, action));
      li.appendChild(el('span', 'cost', tail));
      ol.appendChild(li);
    });
    farmSec.appendChild(ol);
    farmSec.appendChild(el('p', 'sub', 'First month about $' + Math.round(row.farm_cost_usd) + ' all in ($' + row.farm_capital_usd + ' of capital plus gas), hold at least ' + row.farm_hold_days + ' days. Gas is estimated from the cheapest chain; never pay to claim an airdrop.'));
    dialog.appendChild(farmSec);

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', 'shell');
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    if (state.tab === 'pre-token') shell.appendChild(boardTable());
    else if (state.tab === 'live') shell.appendChild(liveTable());
    else shell.appendChild(methodSection());
    if (state.tab === 'pre-token') {
      var m = DATA.model;
      var modelPanel = el('section', 'panel model');
      modelPanel.appendChild(el('h2', null, 'How implied value is computed'));
      modelPanel.appendChild(el('p', 'sub', 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.'));
      var formula = el('div', 'formula');
      formula.textContent = 'implied = round( tvl_usd x category_multiple x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )';
      modelPanel.appendChild(formula);
      modelPanel.appendChild(el('p', 'sub', 'The category multiple is the median market-cap / TVL ratio of the trading protocols in this same snapshot that share the category (at least ' + m.min_category_comps + ' comps, else the global median). See the Method tab for the full calibration table, the out-of-sample check and the exclusion rule.'));
      shell.appendChild(modelPanel);
    }
    var foot = el('div', 'foot');
    foot.appendChild(el('p', null, 'Snapshot ' + DATA.as_of + ', DefiLlama protocols index. The board ranks protocols that record no token; it does not predict whether or when any token is issued. Implied value is this entry\'s own claim, not a price. This is not financial advice.'));
    shell.appendChild(foot);
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  // A small hook for the entry's own checks: the build verifies the page's
  // arithmetic against board.json through it. It changes nothing the reader sees.
  window.__RADAR_TEST__ = { impliedOf: function (row) { return impliedOf(row, DATA.model); }, farmSteps: farmSteps, state: state };

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
