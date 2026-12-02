import { useRef } from 'react';
import { ARCHETYPES } from '../sim/categories.js';

const STEP = 5;
const snap = (v) => Math.round(v / STEP) * STEP;

// Three shopper types sharing 100%. Drag either divider, or focus it and use the arrow keys.
export function MixBar({ value, onChange }) {
  const track = useRef(null);
  const a = value.quick_trip;
  const b = value.quick_trip + value.stock_up;

  const set = (na, nb) => {
    const q = Math.max(0, Math.min(na, nb));
    const s = Math.max(0, nb - q);
    onChange({ quick_trip: q, stock_up: s, browser: 100 - q - s });
  };

  const move = (which, pct) => {
    if (which === 0) set(Math.min(snap(pct), b), b);
    else set(a, Math.max(snap(pct), a));
  };

  const drag = (which) => (event) => {
    event.preventDefault();
    const el = track.current;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      move(which, Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
  };

  const keys = (which) => (e) => {
    const cur = which === 0 ? a : b;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); move(which, cur - STEP); }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); move(which, cur + STEP); }
  };

  const parts = [
    ['quick_trip', value.quick_trip],
    ['stock_up', value.stock_up],
    ['browser', value.browser],
  ];

  return (
    <div className="mix">
      <div className="mix-track" ref={track}>
        {parts.map(([k, v]) => (
          <div key={k} className="mix-seg" style={{ flexBasis: `${v}%`, background: ARCHETYPES[k].color }} />
        ))}
        {[a, b].map((pos, i) => (
          <button
            key={i}
            type="button"
            className="mix-handle"
            style={{ left: `${pos}%` }}
            role="slider"
            aria-label={i === 0 ? 'Quick trip and stock-up split' : 'Stock-up and browser split'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pos}
            onPointerDown={drag(i)}
            onKeyDown={keys(i)}
          />
        ))}
      </div>
      <ul className="mix-legend">
        {parts.map(([k, v]) => (
          <li key={k}>
            <span className="dot" style={{ background: ARCHETYPES[k].color }} />
            <span>{ARCHETYPES[k].label}</span>
            <span className="num">{v}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
