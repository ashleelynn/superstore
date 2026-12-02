import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BLUEPRINTS, PERSONAS, PRODUCTS } from './data/index.js';
import { prepareStore } from './sim/engine.js';
import { baselineLayout } from './sim/optimizer.js';
import { ARCHETYPES, CATEGORIES } from './sim/categories.js';
import { StoreView } from './components/StoreView.jsx';
import { MixBar } from './components/MixBar.jsx';
import { SlideButton, ArrowIcon, PlusMinusIcon } from './components/SlideButton.jsx';

const MIN_RUN_MS = 2600;
const DEAD_REACH = 0.05;
const MAX_CHANGES = 3;
const MAX_DEAD = 2;
const SHOPPERS_PER_TEST = 400;
const NO_INSETS = { left: 0, bottom: 0 };

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n, f = (x) => x.toFixed(1)) => {
  const s = f(Math.abs(n));
  if (Number(s) === 0) return '±0';
  return `${n >= 0 ? '+' : '−'}${s}`;
};
const toPct = (mix) => {
  const q = Math.round(mix.quick_trip * 20) * 5;
  const s = Math.round(mix.stock_up * 20) * 5;
  return { quick_trip: q, stock_up: s, browser: 100 - q - s };
};
const tint = (hex) => `${hex}2e`;

function useWorker(onMessage) {
  const worker = useRef(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;
  const spawn = useCallback(() => {
    worker.current?.terminate();
    const w = new Worker(new URL('./sim/worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => handler.current(e.data);
    worker.current = w;
    return w;
  }, []);
  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
  return { post: (msg) => (worker.current || spawn()).postMessage(msg), reset: spawn };
}

const scrollToSimulator = () => document.getElementById('simulator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export default function App() {
  const [blueprintId, setBlueprintId] = useState(BLUEPRINTS[0].id);
  const blueprint = useMemo(() => BLUEPRINTS.find((b) => b.id === blueprintId), [blueprintId]);
  const store = useMemo(() => prepareStore(blueprint, PRODUCTS), [blueprint]);
  const today = useMemo(() => baselineLayout(store), [store]);
  const [mix, setMix] = useState(() => toPct(BLUEPRINTS[0].mix));

  const [stage, setStage] = useState('setup');
  const [preview, setPreview] = useState(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [view, setView] = useState('recommended');
  const [heatOn, setHeatOn] = useState(false);
  const [selected, setSelected] = useState([]);
  const [hover, setHover] = useState(null);
  const [stats, setStats] = useState(null);
  const runRef = useRef({ id: 0, started: 0 });

  const { post, reset } = useWorker((msg) => {
    if (msg.id !== runRef.current.id) return;
    if (msg.type === 'preview') setPreview(msg.agents);
    else if (msg.type === 'progress') setProgress(msg.done / msg.total);
    else if (msg.type === 'result') {
      const wait = Math.max(0, MIN_RUN_MS - (performance.now() - runRef.current.started));
      setTimeout(() => {
        if (msg.id !== runRef.current.id) return;
        setResult(msg.result);
        setView(msg.result.changes.length ? 'recommended' : 'today');
        setSelected([]);
        setStage('results');
      }, wait);
    }
  });

  const pickStore = (id) => {
    if (id === blueprintId) return;
    setBlueprintId(id);
    setMix(toPct(BLUEPRINTS.find((b) => b.id === id).mix));
    setResult(null);
    setSelected([]);
    setHover(null);
  };

  const run = () => {
    const id = runRef.current.id + 1;
    runRef.current = { id, started: performance.now() };
    setStage('running');
    setPreview(null);
    setProgress(0);
    setStats(null);
    setResult(null);
    setSelected([]);
    setHeatOn(false);
    post({ id, blueprintId, mix: { quick_trip: mix.quick_trip / 100, stock_up: mix.stock_up / 100, browser: mix.browser / 100 } });
  };

  const cancel = () => {
    runRef.current = { id: runRef.current.id + 1, started: 0 };
    reset();
    setStage('setup');
    setPreview(null);
  };

  const backToSetup = () => {
    setStage('setup');
    setSelected([]);
    setHeatOn(false);
  };

  const shown = stage === 'results' ? (view === 'recommended' ? result.recommended : result.baseline) : null;
  const theme = shown ? shown.layout.theme : today.theme;
  const crowd = stage === 'running' ? preview : shown ? shown.agents : null;
  const heat = shown && heatOn ? shown.heat : null;
  const changed = useMemo(() => (stage === 'results' && result ? result.changes.flatMap((c) => c.zones) : []), [stage, result]);

  const onSelect = (zone) => {
    if (zone < 0) setSelected([]);
    else setSelected((cur) => (cur.length === 1 && cur[0] === zone ? [] : [zone]));
  };

  return (
    <div className="page">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="superstore home">
          <img src="/logo.png" alt="" width="36" height="36" />
          <span className="brand-name">superstore</span>
        </a>
        <span className="event-badge">
          <VercelLogo />
          NYU Stern EEG Vercel Hackathon
        </span>
      </header>

      <Hero />

      <section className="workspace" id="simulator" aria-label="Simulator">
        <div className="workspace-card">
          <aside className="panel">
            <div className="panel-body" key={stage}>
              {stage === 'setup' && (
                <Setup
                  blueprintId={blueprintId}
                  onPick={pickStore}
                  mix={mix}
                  onMix={setMix}
                  onRun={run}
                  hasResult={!!result && result.storeId === blueprintId}
                  onShowResult={() => setStage('results')}
                />
              )}
              {stage === 'running' && <Running blueprint={blueprint} progress={progress} stats={stats} onCancel={cancel} />}
              {stage === 'results' && result && (
                <Results
                  blueprint={blueprint}
                  store={store}
                  result={result}
                  selected={selected}
                  onSelect={(zones) => { setSelected(zones); if (zones.length) setView('recommended'); }}
                  onSelectDead={(zones) => { setSelected(zones); setView('today'); }}
                  onBack={backToSetup}
                />
              )}
            </div>
          </aside>

          <div className="stage">
            <StoreView
              store={store}
              theme={theme}
              crowd={crowd}
              heat={heat}
              selected={selected}
              changed={changed}
              insets={NO_INSETS}
              onHover={setHover}
              onSelect={onSelect}
              onCrowdStats={stage === 'running' ? setStats : undefined}
            />
            <p className="scene-hint">Drag to rotate · pinch to zoom</p>
            {stage === 'results' && result && (
              <div className="toolbar" role="toolbar" aria-label="Map view">
                {result.changes.length > 0 && [['today', 'Today'], ['recommended', 'Recommended']].map(([k, label]) => (
                  <button key={k} type="button" aria-pressed={view === k} className={view === k ? 'is-on' : ''} onClick={() => setView(k)}>
                    {label}
                  </button>
                ))}
                {result.changes.length > 0 && <span className="toolbar-gap" aria-hidden="true" />}
                <button type="button" className={`tool ${heatOn ? 'is-on' : ''}`} aria-pressed={heatOn} aria-label="Foot traffic" onClick={() => setHeatOn((v) => !v)}>
                  <HeatIcon />
                  <span className="tool-label">Foot traffic</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {hover && <ZoneTip hover={hover} store={store} theme={theme} shown={shown} />}
    </div>
  );
}

const HOW_STEPS = [
  {
    tone: 'sky',
    title: 'Pick a store',
    body: 'Start from one of five floor plans, from a corner bodega to a full supermarket, and set who shops there.',
  },
  {
    tone: 'lavender',
    title: 'Shoppers walk it',
    body: `${SHOPPERS_PER_TEST} shoppers each follow their own AI-written list, step by step. They buy what they came for, and what catches their eye.`,
  },
  {
    tone: 'blush',
    title: 'Get the plan',
    body: 'Dozens of layouts are tested on the same crowd. Only changes that still pay on a fresh crowd make the list.',
  },
];

function Hero() {
  const [howOpen, setHowOpen] = useState(false);
  const howRef = useRef(null);
  const toggleHow = () => {
    const next = !howOpen;
    setHowOpen(next);
    if (next) setTimeout(() => howRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 120);
  };

  return (
    <>
      <section className="hero" id="top">
        <div>
          <h1>Put every product where it <span className="mark">sells.</span></h1>
          <p className="lead">
            Pick a store and who shops there. A crowd of AI shoppers walks every aisle, and superstore shows you what to move.
          </p>
          <div className="hero-actions">
            <SlideButton variant="dark" icon={<ArrowIcon />} onClick={scrollToSimulator}>Try the simulator</SlideButton>
            <SlideButton variant="light" icon={<PlusMinusIcon open={howOpen} />} onClick={toggleHow} aria-expanded={howOpen} aria-controls="how">
              How it works
            </SlideButton>
          </div>
          <dl className="facts">
            <div><dt className="num">{BLUEPRINTS.length}</dt><dd>sample stores</dd></div>
            <div><dt className="num">{SHOPPERS_PER_TEST}</dt><dd>shoppers per test</dd></div>
            <div><dt className="num">{PERSONAS.length}</dt><dd>AI-written personas</dd></div>
          </dl>
        </div>
        <button type="button" className="hero-card" onClick={scrollToSimulator}>
          <img className="hero-bag" src="/bag.png" alt="" width="451" height="599" />
          <span className="hero-card-label">Discover</span>
          <span className="hero-card-title">Your store's best layout</span>
          <SlideButton as="span" variant="light" icon={<ArrowIcon />} className="hero-card-cta">Open simulator</SlideButton>
        </button>
      </section>

      <section id="how" ref={howRef} className={`how ${howOpen ? 'is-open' : ''}`} aria-label="How it works" inert={howOpen ? undefined : ''}>
        <div className="how-clip">
          <ol className="how-grid">
            {HOW_STEPS.map((s, i) => (
              <li key={s.title} className={`how-card how-card--${s.tone}`}>
                <span className="how-step num">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

function StoreThumb({ bp }) {
  const color = (z) => (z.cat ? CATEGORIES[z.cat].color : '#d9d6e6');
  return (
    <svg className="thumb" viewBox={`0 0 ${bp.cols} ${bp.rows}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect x="0" y="0" width={bp.cols} height={bp.rows} rx={Math.min(bp.rows, bp.cols) * 0.08} fill="#fff" />
      {bp.zones.flatMap((z, i) => z.boxes.map(([r0, c0, r1, c1], k) => (
        <rect key={`${i}-${k}`} x={c0} y={r0} width={c1 - c0} height={r1 - r0} rx="0.6" fill={color(z)} />
      )))}
    </svg>
  );
}

function Setup({ blueprintId, onPick, mix, onMix, onRun, hasResult, onShowResult }) {
  return (
    <>
      <div className="panel-head">
        <h2 className="title">New simulation</h2>
        <p className="lead-sm">Choose a store and who shops there.</p>
      </div>

      <section aria-labelledby="store-h">
        <div className="section-head"><h3 id="store-h" className="label">Store</h3></div>
        <div className="stores" role="radiogroup" aria-labelledby="store-h">
          {BLUEPRINTS.map((bp) => (
            <button
              key={bp.id}
              type="button"
              role="radio"
              aria-checked={bp.id === blueprintId}
              className={`store-option ${bp.id === blueprintId ? 'is-on' : ''}`}
              onClick={() => onPick(bp.id)}
            >
              <StoreThumb bp={bp} />
              <span className="store-text">
                <span className="store-name">{bp.name}</span>
                <span className="store-meta">{bp.kind} · {bp.sqft.toLocaleString()} sq ft</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="mix-h">
        <div className="section-head"><h3 id="mix-h" className="label">Shoppers</h3></div>
        <MixBar value={mix} onChange={onMix} />
      </section>

      <div className="panel-foot">
        <SlideButton variant="dark" icon={<ArrowIcon />} className="slide-btn--block" onClick={onRun}>Run simulation</SlideButton>
        {hasResult && <button type="button" className="btn-text" onClick={onShowResult}>Back to last result</button>}
      </div>
    </>
  );
}

function Running({ blueprint, progress, stats, onCancel }) {
  const pct = Math.round(progress * 100);
  return (
    <>
      <div className="panel-head">
        <h2 className="title">Walking the floor</h2>
        <p className="lead-sm">Shoppers follow their own lists through {blueprint.name}, while other layouts are tested on the same crowd.</p>
      </div>

      <div>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Layouts tested">
          <div className="progress-fill" style={{ transform: `scaleX(${Math.max(0.02, progress)})` }} />
        </div>
        <div className="progress-row"><span>Testing layouts</span><span className="num">{pct}%</span></div>
      </div>

      <dl className="stat-grid">
        <div className="stat"><dt>In store</dt><dd className="num">{stats ? stats.inStore : '–'}</dd></div>
        <div className="stat"><dt>Items</dt><dd className="num">{stats ? stats.items : '–'}</dd></div>
        <div className="stat"><dt>Spent</dt><dd className="num">{stats ? money.format(stats.spent) : '–'}</dd></div>
      </dl>

      <ul className="legend">
        {Object.entries(ARCHETYPES).map(([k, a]) => (
          <li key={k}><span className="dot" style={{ background: a.color }} />{a.label}</li>
        ))}
      </ul>

      <div className="panel-foot">
        <button type="button" className="btn btn-light btn-block" onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}

function changeCopy(ch, store) {
  const zone = (i) => store.zones[i].label;
  const cat = (c) => CATEGORIES[c]?.label || 'Mixed';
  if (ch.type === 'feature') {
    return {
      title: `${zone(ch.zones[0])} → ${cat(ch.to)}`,
      detail: ch.from === ch.to ? `Swap in the ${cat(ch.to).toLowerCase()} items shoppers grab on impulse` : `Replaces ${cat(ch.from).toLowerCase()} best-sellers`,
      colors: [CATEGORIES[ch.to]?.color],
    };
  }
  if (ch.type === 'rack') {
    return { title: `${zone(ch.zones[0])} → impulse picks`, detail: 'Ten top impulse buys under $6', colors: [CATEGORIES[ch.to]?.color] };
  }
  return {
    title: ch.moves.length ? `Re-shelve ${ch.moves.length} aisles` : 'Re-sort shelf stock',
    detail: ch.moves.length ? ch.moves.map((m) => `${zone(m.zone)} → ${CATEGORIES[m.to].short}`).join(' · ') : 'Best sellers to the busiest shelves',
    colors: ch.moves.slice(0, 3).map((m) => CATEGORIES[m.to].color),
  };
}

function Results({ blueprint, store, result, selected, onSelect, onSelectDead, onBack }) {
  const [showAll, setShowAll] = useState({ changes: false, dead: false });
  const b = result.baseline.summary;
  const r = result.recommended.summary;
  const lift = r.revenuePer100 / b.revenuePer100 - 1;
  const weekly = ((r.revenuePer100 - b.revenuePer100) / 100) * blueprint.dailyShoppers * 7;
  const improved = result.changes.length > 0;
  // Changes interact, so their solo values don't add up; show each one's share of the total.
  const positive = result.changes.reduce((s, c) => s + Math.max(0, c.impact), 0);
  const shareOf = (c) => (positive ? (Math.max(0, c.impact) / positive) * weekly : 0);
  const dead = result.baseline.zones
    .map((z, i) => ({ ...z, i }))
    .filter((z) => z.reach < DEAD_REACH && store.zones[z.i].kind !== 'queue')
    .sort((x, y) => x.reach - y.reach);
  const changes = showAll.changes ? result.changes : result.changes.slice(0, MAX_CHANGES);
  const deadShown = showAll.dead ? dead : dead.slice(0, MAX_DEAD);
  const isSel = (zones) => zones.length === selected.length && zones.every((z) => selected.includes(z));
  const more = (key, n) => n > 0 && (
    <button type="button" className="btn-text more" onClick={() => setShowAll((s) => ({ ...s, [key]: true }))}>
      Show {n} more
    </button>
  );

  return (
    <>
      <div className="result-head">
        <p className="eyebrow">{blueprint.name}</p>
        {improved ? (
          <>
            <p className="big num">{signed(lift * 100)}%<small>revenue</small></p>
            <p className="sub">About {money.format(weekly)} more a week at {blueprint.dailyShoppers.toLocaleString()} shoppers a day.</p>
          </>
        ) : (
          <>
            <p className="big is-text">Already well laid out</p>
            <p className="sub">No change beat today's layout by enough to be worth the work.</p>
          </>
        )}
      </div>

      <dl className="stat-grid">
        <Stat label="Basket" value={cents.format(r.basket)} delta={improved ? `${signed((r.basket / b.basket - 1) * 100)}%` : null} />
        <Stat label="Items / trip" value={r.itemsPerTrip.toFixed(1)} delta={improved ? signed(r.itemsPerTrip - b.itemsPerTrip) : null} />
        <Stat label="Impulse" value={`${Math.round(r.impulseShare * 100)}%`} delta={improved ? `${signed((r.impulseShare - b.impulseShare) * 100, (x) => x.toFixed(0))} pt` : null} />
      </dl>

      {improved && (
        <section aria-labelledby="changes-h">
          <div className="section-head"><h3 id="changes-h" className="label">What to change</h3></div>
          <ol className="rows">
            {changes.map((ch, i) => {
              const copy = changeCopy(ch, store);
              const share = shareOf(ch);
              return (
                <li key={i}>
                  <button type="button" className={`row ${isSel(ch.zones) ? 'is-on' : ''}`} onClick={() => onSelect(isSel(ch.zones) ? [] : ch.zones)}>
                    <span className="tile" style={{ background: tint(copy.colors[0]) }} aria-hidden="true">
                      {copy.colors.map((c, k) => <i key={k} style={{ background: c }} />)}
                    </span>
                    <span className="row-text">
                      <span className="row-title">{copy.title}</span>
                      <span className="row-sub">{copy.detail}</span>
                    </span>
                    <span className="row-value num">{share >= 1 ? `+${money.format(share)}` : '≈ $0'}<small>/wk</small></span>
                  </button>
                </li>
              );
            })}
          </ol>
          {more('changes', result.changes.length - changes.length)}
        </section>
      )}

      {dead.length > 0 && (
        <section aria-labelledby="dead-h">
          <div className="section-head"><h3 id="dead-h" className="label">Dead zones</h3></div>
          <ul className="rows">
            {deadShown.map((z) => (
              <li key={z.i}>
                <button type="button" className={`row ${isSel([z.i]) ? 'is-on' : ''}`} onClick={() => onSelectDead(isSel([z.i]) ? [] : [z.i])}>
                  <span className="tile is-dead num" aria-hidden="true">{Math.round(z.reach * 100)}%</span>
                  <span className="row-text">
                    <span className="row-title">{store.zones[z.i].label}</span>
                    <span className="row-sub">Shoppers almost never walk past</span>
                  </span>
                  <span />
                </button>
              </li>
            ))}
          </ul>
          {more('dead', dead.length - deadShown.length)}
        </section>
      )}

      <p className="footnote">Measured on {result.shoppers} fresh shoppers after testing {result.layoutsTried} layouts.</p>

      <div className="panel-foot">
        <button type="button" className="btn btn-light btn-block" onClick={onBack}>New simulation</button>
      </div>
    </>
  );
}

function Stat({ label, value, delta }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd className="num">{value}</dd>
      {delta && <dd className={`delta num ${delta.startsWith('−') ? 'is-down' : ''}`}>{delta}</dd>}
    </div>
  );
}

function ZoneTip({ hover, store, theme, shown }) {
  const z = store.zones[hover.zone];
  const cat = theme[hover.zone] && CATEGORIES[theme[hover.zone]];
  const stats = shown?.zones[hover.zone];
  return (
    <div className="zone-tip" style={{ transform: `translate(${hover.x + 16}px, ${hover.y + 16}px)` }} role="tooltip">
      <p className="zone-tip-title">
        {cat && <span className="dot" style={{ background: cat.color }} />}
        {z.label}
      </p>
      <p className="zone-tip-sub">{cat ? cat.label : 'Empty'}</p>
      {stats && (
        <p className="zone-tip-stats num">
          {cents.format(stats.revenue / 100)} per shopper · {Math.round(stats.reach * 100)}% pass
        </p>
      )}
    </div>
  );
}

function VercelLogo() {
  return (
    <svg className="vercel-logo" viewBox="0 0 76 65" aria-label="Vercel" role="img">
      <path d="M37.5274 0L75.0548 65H0L37.5274 0Z" fill="currentColor" />
    </svg>
  );
}

function HeatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12h3l3-7 4 14 3-7h5" />
    </svg>
  );
}
