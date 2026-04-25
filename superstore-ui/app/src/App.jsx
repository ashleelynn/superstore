// mili — hi-fi liquid glass single-file app
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { SHELVES_BASELINE, SHELVES_RECOMMEND, CAT_COLORS, PRODUCTS, DEFAULT_PROFILE } from './data.js';
import {
  useTweaks, TweaksPanel, TweakSection, TweakRow,
  TweakSlider, TweakToggle, TweakRadio, TweakSelect,
  TweakText, TweakNumber, TweakColor, TweakButton,
} from './TweaksPanel.jsx';
import { useSimFeed } from './useSimFeed.js';

/* ─── Logo ─────────────────────────────────────────────── */
function Logo({ size = 32 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{
        width: size, height: size, borderRadius: size * 0.32,
        background: 'linear-gradient(135deg, #0F1A14, #1A2A20)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 4px 14px -2px rgba(10,20,16,0.4), 0 1px 0 rgba(255,255,255,0.5) inset',
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 30% 20%, rgba(199,255,77,0.4), transparent 60%)' }} />
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" style={{ position: 'relative' }}>
          <circle cx="8" cy="10" r="2.2" fill="#C7FF4D" />
          <circle cx="16" cy="10" r="2.2" fill="#C7FF4D" />
          <path d="M6 16 Q12 19.5 18 16" stroke="#C7FF4D" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      </div>
      <span style={{ fontWeight: 700, fontSize: size * 0.7, letterSpacing: '-0.03em' }}>superstore</span>
    </div>
  );
}

/* ─── Top Nav ──────────────────────────────────────────── */
function TopNav({ step, onJump }) {
  const steps = [
    { k: 'input',   n: '01', l: 'Inputs' },
    { k: 'loading', n: '02', l: 'Simulate' },
    { k: 'results', n: '03', l: 'Insights' },
  ];
  const idx = steps.findIndex(s => s.k === step);
  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 50,
      padding: '20px 32px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24,
    }}>
      <Logo />
      <div style={{
        display: 'flex', gap: 0, padding: 6, alignItems: 'center',
        borderRadius: 999,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.55), rgba(255,255,255,0.28))',
        backdropFilter: 'blur(28px) saturate(180%)',
        WebkitBackdropFilter: 'blur(28px) saturate(180%)',
        border: '1px solid rgba(255,255,255,0.55)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -1px 0 rgba(10,20,16,0.06), 0 1px 2px rgba(10,20,16,0.04)',
        position: 'relative',
      }}>
        {/* Sliding active pill */}
        <div aria-hidden style={{
          position: 'absolute',
          top: 6, bottom: 6,
          left: `calc(6px + ${idx} * (100% - 12px) / 3)`,
          width: 'calc((100% - 12px) / 3)',
          borderRadius: 999,
          background: 'linear-gradient(180deg, rgba(255,255,255,0.95), rgba(255,255,255,0.7))',
          boxShadow: '0 1px 0 rgba(255,255,255,1) inset, 0 -1px 0 rgba(10,20,16,0.08) inset, 0 4px 14px rgba(10,20,16,0.10), 0 1px 2px rgba(10,20,16,0.06)',
          border: '1px solid rgba(255,255,255,0.9)',
          transition: 'left 360ms cubic-bezier(.4,1.2,.4,1)',
          pointerEvents: 'none',
        }} />
        {steps.map((s, i) => {
          const active = s.k === step;
          const done = i < idx;
          return (
            <button key={s.k} onClick={() => onJump(s.k)}
              className="mono"
              style={{
                position: 'relative', zIndex: 1,
                background: 'transparent',
                color: active ? 'var(--ink)' : (done ? 'rgba(10,20,16,0.7)' : 'rgba(10,20,16,0.5)'),
                border: 'none',
                borderRadius: 999, padding: '9px 22px', cursor: 'pointer',
                fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
                fontWeight: 600,
                display: 'flex', alignItems: 'center', gap: 8,
                transition: 'color 220ms',
                minWidth: 120, justifyContent: 'center',
              }}>
              <span style={{ opacity: active ? 0.55 : 0.5, fontWeight: 500 }}>{s.n}</span>
              <span>{s.l}</span>
              {done && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: 14, height: 14, borderRadius: 999,
                  background: 'var(--lime-deep)',
                  color: 'white', fontSize: 8, fontWeight: 700,
                }}>✓</span>
              )}
              {active && (
                <span className="pulse" style={{
                  display: 'inline-block', width: 6, height: 6, borderRadius: 999,
                  background: 'var(--lime-deep)',
                  boxShadow: '0 0 8px rgba(139,213,47,0.7)',
                }} />
              )}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div className="glass-pill" style={{ padding: '6px 14px', fontSize: 11, fontFamily: 'Geist Mono', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="pulse" style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 999, background: 'var(--lime-deep)' }} />
          <span>v0.3 · hi-fi</span>
        </div>
      </div>
    </header>
  );
}

/* ─── Aisle labels ─────────────────────────────────────── */
// Group shelves by category band so we get one label per visual aisle row
const AISLE_LABELS = [
  // top wall produce row
  { x: 43, y: 2.4, label: 'Produce', cats: ['produce'] },
  // left wall (vertical labels — using rotation)
  { x: 4, y: 11, label: 'Pharmacy', rot: -90, cats: ['pharmacy'] },
  { x: 4, y: 30, label: 'Dairy', rot: -90, cats: ['dairy'] },
  { x: 4, y: 50, label: 'Meat & Seafood', rot: -90, cats: ['meat'] },
  // toiletries row
  { x: 19, y: 10.2, label: 'Toiletries', cats: ['toiletries'] },
  // produce islands (recommendation could swap; static here)
  { x: 38, y: 10.2, label: '', cats: [] },
  // long aisles labels (rendered above the row)
  { x: 37, y: 21.3, label: 'Aisle 1 · Baking / Snacks', size: 1.4 },
  { x: 37, y: 25.3, label: 'Aisle 2 · Beverages / Canned', size: 1.4 },
  { x: 37, y: 29.3, label: 'Aisle 3 · Snacks / Baking', size: 1.4 },
  { x: 37, y: 33.3, label: 'Aisle 4 · Frozen / Canned', size: 1.4 },
  { x: 37, y: 37.3, label: 'Aisle 5 · Frozen / Paper', size: 1.4 },
  { x: 37, y: 41.3, label: 'Aisle 6 · Paper / Frozen', size: 1.4 },
  { x: 37, y: 45.3, label: 'Aisle 7 · Beverages / Frozen', size: 1.4 },
  { x: 37, y: 49.3, label: 'Aisle 8 · Wine & Spirits', size: 1.4 },
  // salad bar
  { x: 38, y: 54.3, label: 'Salad Bar', size: 1.4 },
  // bakery + deli row
  { x: 23, y: 59.3, label: 'Bakery', size: 1.5 },
  { x: 51, y: 59.3, label: 'Deli', size: 1.5 },
  // right wall
  { x: 91, y: 3.2, label: 'Floral', size: 1.4 },
  { x: 76, y: 3.2, label: 'Storefront', size: 1.4 },
  { x: 84, y: 14.2, label: 'Featured Endcaps', size: 1.3 },
  { x: 91, y: 50, label: 'Photo Kiosk', size: 1.2 },
];

/* ─── Label prettifier for raw zone IDs ─────────────── */
const LABEL_OVERRIDES = {
  Z04_AISLE_A_SNACKS: 'SNACKS',
  Z05_AISLE_B_CANNED_PASTA: 'PASTA',
  Z06_AISLE_C_INTL_CONDIMENTS: 'CONDIMENTS',
  Z07_AISLE_D_COFFEE_BREAKFAST: 'COFFEE / BREAKFAST',
  Z08_AISLE_E_HOUSEHOLD_PAPER: 'HOUSEHOLD / PAPER',
  Z15_CHEESE_ISLAND: 'CHEESE ISLAND',
};
function prettyLabel(raw) {
  if (!raw || typeof raw !== 'string') return raw;
  if (LABEL_OVERRIDES[raw]) return LABEL_OVERRIDES[raw];
  // Generic fallback: strip leading "Z##_" and "AISLE_X_", convert _ to spaces.
  let s = raw.replace(/^Z\d+_/i, '').replace(/^AISLE_[A-Z]_/i, '');
  s = s.replace(/_/g, ' ');
  return s;
}

/* ─── Shelf geometry helpers ─────────────────────────── */
// Returns the per-segment bounds for a shelf so that hover targets line up
// with the visual divider marks. Long horizontal shelves split into N pieces;
// vertical / small shelves return a single segment covering the whole rect.
function shelfSegments(s) {
  const segs = s.segs && s.segs.length > 1 ? s.segs : null;
  if (!segs) {
    return [{ x: s.x, y: s.y, w: s.w, h: s.h, label: s.label, idx: 0, total: 1 }];
  }
  const horizontal = !s.vertical && s.w > s.h;
  if (horizontal) {
    const segW = s.w / segs.length;
    return segs.map((label, i) => ({
      x: s.x + i * segW, y: s.y, w: segW, h: s.h,
      label, idx: i, total: segs.length,
    }));
  }
  const segH = s.h / segs.length;
  return segs.map((label, i) => ({
    x: s.x, y: s.y + i * segH, w: s.w, h: segH,
    label, idx: i, total: segs.length,
  }));
}

// Darken a hex color by a factor (0..1, where 1 returns the same color)
function shadeHex(hex, factor) {
  if (!hex || hex === 'transparent') return '#888';
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(m[1], 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(m[2], 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(m[3], 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

// Pick a contrasting label color (dark or light) given a background hex
function labelInk(hex) {
  if (!hex || hex === 'transparent') return '#0A1410';
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return '#0A1410';
  const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0A1410' : '#FBFAF4';
}

/* ─── Floor SVG (shared) ───────────────────────────────── */
function FloorSVG({ shelves, heat = [], onHover, onClick, selectedId, selectedSegIdx = null, dim = false, agents, t, traceOn, tracePath, tracePosAt, traceT, mode = 'traffic', interactive = false, showAisleLabels = false, showHeat = false }) {
  const heatColor = mode === 'traffic' ? '#F2785C' : mode === 'dwell' ? '#6B7BFF' : '#7BC91E';
  // Depth offset for the extruded 3D face — fixed in svg units
  const DEPTH = 0.55;
  return (
    <svg viewBox="0 0 100 65" style={{ width: '100%', height: '100%', display: 'block' }} preserveAspectRatio="xMidYMid meet">
      <defs>
        <filter id="floorGlass" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="0.3" />
        </filter>
        <pattern id="paperGrain" x="0" y="0" width="2" height="2" patternUnits="userSpaceOnUse">
          <rect width="2" height="2" fill="#FBF9F1" />
          <circle cx="0.4" cy="0.6" r="0.04" fill="rgba(10,20,16,0.05)" />
          <circle cx="1.5" cy="1.3" r="0.03" fill="rgba(10,20,16,0.04)" />
        </pattern>
        <radialGradient id="hg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={heatColor} stopOpacity="0.9" />
          <stop offset="60%" stopColor={heatColor} stopOpacity="0.4" />
          <stop offset="100%" stopColor={heatColor} stopOpacity="0" />
        </radialGradient>
        <filter id="shelfShadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0.15" dy="0.35" stdDeviation="0.22" floodColor="#0A1410" floodOpacity="0.22" />
        </filter>
      </defs>
      <rect x="1" y="1" width="98" height="63" fill="url(#paperGrain)" stroke="rgba(10,20,16,0.35)" strokeWidth="0.3" rx="1.5" />
      {shelves.map(s => {
        const cat = CAT_COLORS[s.cat] || '#ddd';
        if (s.cat === 'label') return null;
        const horizontal = !s.vertical && s.w > s.h;
        const segs = shelfSegments(s);
        const showSegmentLabels = segs.length > 1 && horizontal && (s.w / segs.length) >= 7;
        const showSingleLabel = segs.length === 1 && horizontal && s.w >= 3 && s.h >= 1 && s.label;
        const singleLabelFont = Math.min(1.1, s.h * 0.7);
        const sideFill = shadeHex(cat, 0.72);
        const ink = labelInk(cat);
        return (
          <g key={s.id} opacity={dim ? 0.4 : 1} style={{ transition: 'opacity 600ms' }}>
            {/* Right side extruded face */}
            <polygon
              points={`${s.x + s.w},${s.y} ${s.x + s.w + DEPTH},${s.y + DEPTH} ${s.x + s.w + DEPTH},${s.y + s.h + DEPTH} ${s.x + s.w},${s.y + s.h}`}
              fill={sideFill} stroke="rgba(10,20,16,0.55)" strokeWidth="0.12" strokeLinejoin="miter" />
            {/* Bottom extruded face */}
            <polygon
              points={`${s.x},${s.y + s.h} ${s.x + s.w},${s.y + s.h} ${s.x + s.w + DEPTH},${s.y + s.h + DEPTH} ${s.x + DEPTH},${s.y + s.h + DEPTH}`}
              fill={sideFill} stroke="rgba(10,20,16,0.55)" strokeWidth="0.12" strokeLinejoin="miter"
              style={{ filter: 'brightness(0.92)' }} />
            {/* Top face — solid color, the "sign" */}
            <rect x={s.x} y={s.y} width={s.w} height={s.h}
                  fill={cat}
                  stroke="rgba(10,20,16,0.7)" strokeWidth="0.14" />
            {/* Subtle inner top highlight */}
            <rect x={s.x + 0.1} y={s.y + 0.1} width={s.w - 0.2} height={Math.min(s.h * 0.18, 0.35)}
                  fill="rgba(255,255,255,0.18)" pointerEvents="none" />
            {/* Segment dividers */}
            {segs.length > 1 && segs.slice(1).map((seg, i) => {
              if (horizontal) {
                return (
                  <line key={'sd' + i} x1={seg.x} y1={s.y + 0.25} x2={seg.x} y2={s.y + s.h - 0.25}
                        stroke="rgba(10,20,16,0.45)" strokeWidth="0.1" />
                );
              }
              return (
                <line key={'sd' + i} x1={s.x + 0.25} y1={seg.y} x2={s.x + s.w - 0.25} y2={seg.y}
                      stroke="rgba(10,20,16,0.45)" strokeWidth="0.1" />
              );
            })}
            {/* Segment labels (wide horizontal shelves) — wayfinding font */}
            {showSegmentLabels && segs.map((seg, i) => (
              <text key={'sl' + i}
                    x={seg.x + seg.w / 2} y={s.y + s.h / 2 + 0.32}
                    fontSize="0.85" fontFamily="Geist, sans-serif"
                    fill={ink} fontWeight="700"
                    textAnchor="middle" letterSpacing="0.04"
                    style={{ textTransform: 'uppercase', pointerEvents: 'none' }}>
                {prettyLabel(seg.label)}
              </text>
            ))}
            {/* Single shelf label (no segments) */}
            {showSingleLabel && (
              <text
                x={s.x + s.w / 2} y={s.y + s.h / 2 + singleLabelFont * 0.38}
                fontSize={singleLabelFont} fontFamily="Geist, sans-serif"
                fill={ink} fontWeight="700"
                textAnchor="middle" letterSpacing="0.06"
                style={{ textTransform: 'uppercase', pointerEvents: 'none' }}>
                {prettyLabel(s.label)}
              </text>
            )}
            {/* Vertical shelf labels (rotated) */}
            {s.vertical && s.label && s.h >= 8 && (
              <text
                transform={`rotate(-90 ${s.x + s.w / 2} ${s.y + s.h / 2})`}
                x={s.x + s.w / 2} y={s.y + s.h / 2 + 0.42}
                fontSize="1.1" fontFamily="Geist, sans-serif"
                fill={ink} fontWeight="700"
                textAnchor="middle" letterSpacing="0.06"
                style={{ textTransform: 'uppercase', pointerEvents: 'none' }}>
                {prettyLabel(s.label)}
              </text>
            )}
          </g>
        );
      })}
      {/* Heat blobs */}
      {showHeat && heat.map((h, i) => (
        <g key={i} className="heat-pulse" style={{ transformOrigin: `${h.x}px ${h.y}px` }}>
          <circle cx={h.x} cy={h.y} r={h.r * 1.8} fill="url(#hg)" opacity={h.a * 0.7} />
          <circle cx={h.x} cy={h.y} r={h.r} fill={heatColor} opacity={h.a} />
        </g>
      ))}
      {/* Agent dots — animated customers */}
      {/* Agent dots — murmuration of shoppers */}
      {agents && agents.map(a => {
        const p = agentPosOf(a, t);
        return (
          <g key={a.id}>
            <circle cx={p.x} cy={p.y} r="1.6" fill={a.color} opacity="0.22" />
            <circle cx={p.x} cy={p.y} r="0.75" fill={a.color} stroke="white" strokeWidth="0.18" />
          </g>
        );
      })}
      {agents && agents.slice(0, 6).map(a => {
        const d = a.path.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
        return <path key={'tr' + a.id} d={d} stroke={a.color} strokeWidth="0.18" fill="none" opacity="0.28" className="dash" />;
      })}
      {/* Trace */}
      {traceOn && tracePath && (
        <>
          <path d={tracePath.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
                stroke="#0A1410" strokeWidth="0.35" fill="none" strokeDasharray="0.8 1.2" opacity="0.55" />
          {(() => {
            const tp = tracePosAt(traceT);
            return (
              <>
                <circle cx={tp.x} cy={tp.y} r="2.2" fill="#C7FF4D" opacity="0.5" />
                <circle cx={tp.x} cy={tp.y} r="1.1" fill="#0A1410" stroke="#C7FF4D" strokeWidth="0.3" />
              </>
            );
          })()}
        </>
      )}
      {/* Aisle labels */}
      {showAisleLabels && AISLE_LABELS.map((a, i) => (
        a.label ? (
          <g key={'al' + i} transform={a.rot ? `rotate(${a.rot} ${a.x} ${a.y})` : undefined}>
            <text
              x={a.x} y={a.y}
              fontSize={a.size || 1.5}
              fill="rgba(10,20,16,0.8)"
              fontFamily="Geist Mono"
              fontWeight="600"
              textAnchor="middle"
              letterSpacing="0.08"
              style={{ textTransform: 'uppercase', paintOrder: 'stroke', stroke: 'rgba(255,255,255,0.85)', strokeWidth: 0.35 }}
            >{a.label}</text>
          </g>
        ) : null
      ))}
      {/* Selection ring */}
      {selectedId && (() => {
        const s = shelves.find(x => x.id === selectedId);
        if (!s) return null;
        // Wrap the specific segment if one is selected; otherwise the whole shelf
        const segs = shelfSegments(s);
        const target = (selectedSegIdx != null && segs[selectedSegIdx]) ? segs[selectedSegIdx] : { x: s.x, y: s.y, w: s.w, h: s.h };
        return (
          <rect x={target.x - 0.6} y={target.y - 0.6} width={target.w + 1.2} height={target.h + 1.2}
                fill="none" stroke="#0A1410" strokeWidth="0.5" rx="1"
                style={{ filter: 'drop-shadow(0 0 4px rgba(199,255,77,0.9))' }} />
        );
      })()}
      {/* Hover/click targets — one per shelf segment */}
      {interactive && shelves.flatMap(s => {
        if (s.cat === 'label') return [];
        const segs = shelfSegments(s);
        return segs.map((seg, i) => (
          <rect key={'hv' + s.id + '_' + i} x={seg.x} y={seg.y} width={seg.w} height={seg.h}
                fill="transparent" style={{ cursor: 'pointer' }}
                onMouseEnter={() => onHover && onHover(s, seg)}
                onMouseLeave={() => onHover && onHover(null)}
                onClick={() => onClick && onClick(s, seg)} />
        ));
      })}
      {/* Entrance */}
      <rect x="68" y="0.3" width="10" height="1.4" fill="rgba(10,20,16,0.7)" rx="0.3" />
      <rect x="68" y="63.4" width="10" height="1.4" fill="rgba(10,20,16,0.7)" rx="0.3" />
      <text x="73" y="64.55" fontSize="0.9" fill="#FBFAF4" fontFamily="Geist Mono" textAnchor="middle" fontWeight="600">IN</text>
    </svg>
  );
}

/* ─── Agents ───────────────────────────────────────────── */
function makeAgents(seed = 42, count = 60) {
  const rand = (s) => { let x = Math.sin(s) * 10000; return x - Math.floor(x); };
  const arr = [];
  for (let i = 0; i < count; i++) {
    const r = rand(seed + i), r2 = rand(seed + i * 7), r3 = rand(seed + i * 13);
    const start = { x: 70 + r * 8, y: 63 };
    const path = [
      start,
      { x: 84 + r2 * 4, y: 50 + r3 * 3 },
      { x: 86 + r * 2,  y: 30 + r2 * 8 },
      { x: 78 + r3 * 4, y: 14 + r * 6 },
      { x: 60 + r * 8,  y: 6 + r2 * 4 },
      { x: 30 + r * 22, y: 10 + r * 6 },
      { x: 10 + r * 8,  y: 28 + r2 * 8 },
      { x: 18 + r * 30, y: 38 + r * 6 },
      { x: 50 + r2 * 12, y: 48 + r3 * 4 },
      { x: 72,          y: 60 },
      { x: 70 + r * 6,  y: 64 },
    ];
    arr.push({
      id: i,
      path,
      speed: 0.5 + r * 0.5,
      phase: r2,
      color: r > 0.66 ? '#F2785C' : (r > 0.33 ? '#6B7BFF' : '#0A1410'),
    });
  }
  return arr;
}
function agentPosOf(a, t) {
  const tt = (t * a.speed + (a.phase || 0)) % 1;
  const segs = a.path.length - 1;
  const f = tt * segs;
  const i = Math.min(Math.floor(f), segs - 1);
  const lf = f - i;
  const A = a.path[i], B = a.path[i + 1];
  return { x: A.x + (B.x - A.x) * lf, y: A.y + (B.y - A.y) * lf };
}

/* ─── CSV parsing for product catalog upload ─────────── */
function parseCSV(text) {
  const rows = [];
  let row = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (cur !== '' || row.length) { row.push(cur); rows.push(row); row = []; cur = ''; }
        if (c === '\r' && text[i + 1] === '\n') i++;
      } else cur += c;
    }
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function csvToProducts(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return [];
  const header = rows[0].map(h => h.toLowerCase().trim());
  const idx = (k) => header.indexOf(k);
  const cols = { name: idx('name'), brand: idx('brand'), cat: idx('cat'),
                 price: idx('price'), margin: idx('margin'),
                 dest: idx('dest'), imp: idx('imp') };
  if (cols.name < 0) return [];
  return rows.slice(1)
    .filter(r => r[cols.name] && r[cols.name].trim())
    .map(r => ({
      name: r[cols.name].trim(),
      brand: cols.brand >= 0 ? (r[cols.brand] || '').trim() : '',
      cat: cols.cat >= 0 ? (r[cols.cat] || '').trim().toLowerCase() : '',
      price: cols.price >= 0 ? parseFloat(r[cols.price]) || 0 : 0,
      margin: cols.margin >= 0 ? parseFloat(r[cols.margin]) || 0 : 0,
      dest: cols.dest >= 0 ? parseFloat(r[cols.dest]) || 0.5 : 0.5,
      imp: cols.imp >= 0 ? parseFloat(r[cols.imp]) || 0.3 : 0.3,
    }));
}

/* ─── Screen 1: Inputs ─────────────────────────────────── */
function InputScreen({ profile, setProfile, onGenerate }) {
  const [catalog, setCatalog] = useState(PRODUCTS);
  const [dragOver, setDragOver] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const fileInputRef = useRef(null);

  const handleFiles = (files) => {
    setUploadErr('');
    const file = files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setUploadErr('Please upload a .csv file');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const products = csvToProducts(String(reader.result));
        if (!products.length) {
          setUploadErr('No rows parsed — header must include "name"');
          return;
        }
        PRODUCTS.length = 0;
        products.forEach(p => PRODUCTS.push(p));
        setCatalog([...PRODUCTS]);
      } catch (err) {
        setUploadErr('Failed to parse CSV');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="screen" style={{ padding: '20px 32px 60px', maxWidth: 1480, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 32, gap: 32 }}>
        <div style={{ flex: 1 }}>
          <div className="glass-pill" style={{ display: 'inline-flex', padding: '6px 14px', fontSize: 11, fontFamily: 'Geist Mono', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 16, gap: 8 }}>
            <span style={{ color: 'var(--lime-deep)' }}>●</span> Step 01 · Inputs · ~90s setup
          </div>
          <h1 style={{ fontSize: 84, lineHeight: 0.95, letterSpacing: '-0.045em', fontWeight: 600 }}>
            Put every product<br/>
            <span> where it </span>
            <span className="serif" style={{ fontWeight: 400, fontSize: 86 }}>earns</span><br/>
            <span> the most.</span>
          </h1>
          <p style={{ fontSize: 17, color: 'var(--ink-2)', maxWidth: 560, lineHeight: 1.45, marginTop: 18 }}>
            Tell us who you are, what you sell, and where it goes. superstore runs 50 simulated shoppers and tells you where each product earns the most.
          </p>
        </div>
        <div className="glass pressable" style={{ padding: 18, width: 240, transform: 'rotate(-2deg)' }}>
          <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>calibrated against</div>
          <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.25 }}>Larson, Bradlow & Fader (2005)</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, lineHeight: 1.4 }}>27,000 RFID‑tracked grocery shoppers</div>
        </div>
      </div>

      {/* 3 cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.9fr', gap: 18, marginBottom: 28 }}>
        {/* A: Profile */}
        <div className="glass" style={{ padding: 24 }}>
          <CardHeader idx="A" title="Company profile" sub="" />
          <textarea value={profile} onChange={(e) => setProfile(e.target.value)}
            style={{
              width: '100%', minHeight: 220, resize: 'none',
              border: '1px solid rgba(10,20,16,0.12)',
              borderRadius: 16, padding: 16, fontSize: 14, lineHeight: 1.5,
              background: 'rgba(255,255,255,0.5)', color: 'var(--ink)',
              backdropFilter: 'blur(8px)',
            }}
            placeholder="Describe your business, your customers, and how they shop." />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{profile.length} / 800 chars</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {['quick‑trip', 'stock‑up', 'browser'].map((t, i) => (
                <span key={i} className="glass-pill mono" style={{ fontSize: 10, padding: '4px 10px' }}>{t}</span>
              ))}
            </div>
          </div>
        </div>

        {/* B: Catalog */}
        <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column' }}>
          <CardHeader idx="B" title="Product catalog" sub={`${catalog.length} SKUs loaded`} />
          <label
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragEnter={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
            style={{
              display: 'block', textAlign: 'center',
              padding: '14px 12px', borderRadius: 12,
              border: `1px dashed ${dragOver ? 'var(--lime-deep)' : 'rgba(10,20,16,0.25)'}`,
              background: dragOver ? 'rgba(180,220,120,0.25)' : 'rgba(255,255,255,0.35)',
              color: dragOver ? 'var(--lime-deep)' : 'var(--muted)',
              fontSize: 12, cursor: 'pointer',
              fontFamily: 'Geist Mono, monospace', marginBottom: 12,
              transition: 'background 120ms, border-color 120ms, color 120ms',
            }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }}
              style={{ display: 'none' }}
            />
            ⤴  {dragOver ? 'drop csv here' : 'upload csv  ·  drag & drop or click'}
          </label>
          {uploadErr && (
            <div className="mono" style={{ fontSize: 11, color: '#c0392b', marginBottom: 8 }}>
              {uploadErr}
            </div>
          )}
          <div className="scroll" style={{
            flex: 1, maxHeight: 220, overflowY: 'auto',
            border: '1px solid rgba(10,20,16,0.1)', borderRadius: 12,
            background: 'rgba(255,255,255,0.4)',
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'rgba(255,255,255,0.85)', backdropFilter: 'blur(10px)', zIndex: 1 }}>
                <tr>
                  {['Name', 'Brand', 'Cat', '$', 'Margin'].map((h, i) => (
                    <th key={i} className="mono" style={{
                      textAlign: 'left', padding: '8px 10px',
                      borderBottom: '1px solid rgba(10,20,16,0.15)',
                      fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600,
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {catalog.map((p, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid rgba(10,20,16,0.06)' }}>
                    <td style={{ padding: '7px 10px', fontWeight: 500 }}>{p.name}</td>
                    <td style={{ padding: '7px 10px', fontWeight: 500, fontStyle: 'italic', fontFamily: 'Instrument Serif, serif', fontSize: 14 }}>{p.brand || '—'}</td>
                    <td className="mono" style={{ padding: '7px 10px', color: 'var(--muted)', fontSize: 11 }}>{p.cat}</td>
                    <td className="mono" style={{ padding: '7px 10px' }}>${(p.price ?? 0).toFixed(2)}</td>
                    <td className="mono" style={{ padding: '7px 10px', color: 'var(--lime-deep)', fontWeight: 600 }}>{p.margin}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* C: Floor plan */}
        <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column' }}>
          <CardHeader idx="C" title="Floor plan" sub="2D grid · 100×60" />
          <div style={{
            border: '1px solid rgba(10,20,16,0.12)', borderRadius: 16, padding: 12,
            background: 'rgba(255,255,255,0.45)', flex: 1, marginBottom: 12, position: 'relative',
            backdropFilter: 'blur(8px)',
          }}>
            <FloorSVG shelves={SHELVES_BASELINE} />
            <div className="glass-pill" style={{ position: 'absolute', bottom: 14, right: 14, padding: '4px 10px', fontSize: 9, fontFamily: 'Geist Mono', textTransform: 'uppercase' }}>
              ~10,000 sq ft
            </div>
          </div>
          <div className="glass-pill" style={{ padding: 4 }}>
            <select style={{
              width: '100%', padding: '8px 14px', border: 'none',
              fontFamily: 'Geist Mono, monospace', fontSize: 12, cursor: 'pointer',
              borderRadius: 999, background: 'transparent',
            }}>
              <option>Union Square Trader Joe's</option>
              <option disabled>Small Bodega — coming soon</option>
              <option disabled>Mid‑size Grocery — coming soon</option>
            </select>
          </div>
        </div>
      </div>

      {/* CTA */}
      <div className="glass" style={{ padding: '14px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: 999 }}>
        <div className="mono" style={{ fontSize: 11, color: 'var(--ink-2)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          ↳ generates 5–10 candidate layouts · 50 agents on each · picks highest‑revenue
        </div>
        <button className="btn-lime" onClick={onGenerate} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span>Generate layout</span>
          <span style={{ fontSize: 17 }}>→</span>
        </button>
      </div>
    </div>
  );
}

function CardHeader({ idx, title, sub }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
      <div>
        <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>
          input {idx}
        </div>
        <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>{title}</div>
      </div>
      <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'right', maxWidth: 130, lineHeight: 1.3 }}>
        {sub}
      </div>
    </div>
  );
}

/* ─── Screen 2: Loading ────────────────────────────────── */
// Real phases driven by feed state (not a mock timer).
const PHASES = [
  { id: 'warmup',   t: 'Loading shopper plans' },
  { id: 'running',  t: 'Replaying generative shoppers' },
  { id: 'finished', t: 'Run complete' },
];

function pickPhaseIdx(feed) {
  if (!feed.loaded) return 0;
  if (feed.done) return 2;
  return 1;
}

function fmtClock(h) {
  if (h == null) return '--:--';
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function LoadingScreen({ progress, currentStep, agents, t, tweaks, feed, onComplete }) {
  const live = feed?.connected && feed.totalFrames > 0;
  const hour = live ? feed.hour : null;
  const openHour = live ? feed.openHour : 8;
  const closeHour = live ? feed.closeHour : 22;
  const isOpen = hour != null && hour >= openHour && hour < closeHour;
  const cohort = live ? Math.max(feed.agents.length, 1) : (tweaks.agentCount || 50);
  const active = live ? feed.agents.length : agents.length;
  const archetypeCounts = live
    ? feed.agents.reduce((acc, a) => {
        acc[a.archetype || 'other'] = (acc[a.archetype || 'other'] || 0) + 1;
        return acc;
      }, {})
    : null;
  const heat = progress > 0.5 ? [
    { x: 70, y: 60, r: 5, a: Math.min(0.5, (progress - 0.5) * 1.2) },
    { x: 35, y: 12, r: 4, a: Math.min(0.45, (progress - 0.55) * 1.2) },
    { x: 14, y: 30, r: 3.5, a: Math.min(0.4, (progress - 0.6) * 1.2) },
    { x: 86, y: 28, r: 4, a: Math.min(0.4, (progress - 0.7) * 1.2) },
  ].filter(h => h.a > 0) : [];
  const tNorm = (t * 2) % 1;
  return (
    <div className="screen" style={{ padding: '20px 32px 40px', maxWidth: 1480, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, gap: 32 }}>
        <div>
          <div className="glass-pill" style={{ display: 'inline-flex', padding: '6px 14px', fontSize: 11, fontFamily: 'Geist Mono', marginBottom: 14, gap: 8, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <span className="pulse" style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 999, background: 'var(--lime-deep)' }} />
            Step 02 · Simulating · live
          </div>
          <h2 style={{ fontSize: 60, lineHeight: 0.95, letterSpacing: '-0.035em', fontWeight: 600, maxWidth: 820 }}>
            {live ? feed.agents.length || cohort : cohort} generative shoppers,<br/>
            <span className="serif" style={{ fontWeight: 400 }}>walking</span> the floor.
          </h2>
        </div>
        <div className="glass pressable" style={{ padding: 18, width: 280 }}>
          <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 12 }}>
            archetype mix · parsed
          </div>
          {(() => {
            const su = tweaks?.stockUpPct ?? 45;
            const qt = tweaks?.quickTripPct ?? 35;
            const br = tweaks?.browserPct ?? 20;
            const total = Math.max(1, su + qt + br);
            return [
              { l: 'Stock-up', raw: su, v: su / total, c: '#0A1410' },
              { l: 'Quick-trip', raw: qt, v: qt / total, c: '#6B7BFF' },
              { l: 'Browser', raw: br, v: br / total, c: '#F2785C' },
            ];
          })().map((r, i) => (
            <div key={i} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                <span style={{ fontWeight: 500 }}>{r.l}</span>
                <span className="mono" style={{ color: 'var(--muted)' }}>{Math.round(r.v * 100)}%</span>
              </div>
              <div style={{ height: 6, background: 'rgba(10,20,16,0.08)', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${r.v * 100}%`, background: r.c, borderRadius: 999, transition: 'width 600ms' }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 18 }}>
        <div className="glass" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div className="mono" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)' }}>
              {live ? `genagents · live · frame ${feed.frame}/${feed.totalFrames}` : 'genagents · waiting for feed'}
            </div>
            <div style={{ display: 'flex', gap: 14, fontSize: 11 }} className="mono">
              <Legend dot="#0A1410" l="stock-up" />
              <Legend dot="#6B7BFF" l="quick-trip" />
              <Legend dot="#F2785C" l="browser" />
            </div>
          </div>
          <div style={{
            position: 'relative', aspectRatio: '100/65',
            background: 'rgba(255,255,255,0.5)', borderRadius: 18, overflow: 'hidden',
            border: '1px solid rgba(10,20,16,0.15)',
            backdropFilter: 'blur(8px)',
          }}>
            <FloorSVG shelves={SHELVES_BASELINE} agents={agents} t={t} heat={heat} showAisleLabels={tweaks.showAisleLabels} showHeat />
            {/* Live overlay: scanning line */}
            <div style={{
              position: 'absolute', top: 0, bottom: 0,
              left: `${(t * 100) % 100}%`, width: 2,
              background: 'linear-gradient(180deg, transparent, rgba(199,255,77,0.7), transparent)',
              boxShadow: '0 0 24px rgba(199,255,77,0.8)',
              pointerEvents: 'none',
            }} />
            <div className="glass-dark" style={{ position: 'absolute', bottom: 12, left: 12, padding: '6px 12px', borderRadius: 999, fontSize: 11, fontFamily: 'Geist Mono', color: 'var(--lime)', letterSpacing: '0.04em' }}>
              ACTIVE · {active}{live ? ` / ${cohort}` : ''}
            </div>
            <div className="glass-pill" style={{
              position: 'absolute', bottom: 12, right: 12,
              padding: '6px 12px', fontSize: 11, fontFamily: 'Geist Mono',
              display: 'flex', alignItems: 'center', gap: 10,
            }}>
              <span style={{ fontWeight: 600, fontSize: 13, letterSpacing: '0.04em' }}>
                {fmtClock(hour)}
              </span>
              <span style={{
                padding: '2px 8px', borderRadius: 999, fontSize: 9,
                letterSpacing: '0.1em', textTransform: 'uppercase',
                background: isOpen ? 'rgba(123,201,30,0.25)' : 'rgba(10,20,16,0.12)',
                color: isOpen ? 'var(--lime-deep)' : 'var(--muted)',
              }}>
                {isOpen ? 'open' : (hour == null ? '—' : 'closed')}
              </span>
              <span style={{ color: 'var(--muted)', fontSize: 10 }}>
                {fmtClock(openHour)}–{fmtClock(closeHour)}
              </span>
            </div>
          </div>

          <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="spin" style={{
              width: 22, height: 22, borderRadius: 999,
              border: '2.5px solid rgba(10,20,16,0.12)',
              borderTopColor: 'var(--ink)',
            }} />
            <div style={{ flex: 1, height: 28, overflow: 'hidden', position: 'relative' }}>
              <div key={currentStep} className="ticker mono" style={{ fontSize: 14, fontWeight: 500, position: 'absolute', inset: 0, display: 'flex', alignItems: 'center' }}>
                <span className="shimmer-text">{(PHASES[currentStep]?.t || 'Done.')}...</span>
              </div>
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--muted)', minWidth: 40, textAlign: 'right' }}>{Math.round(progress * 100)}%</div>
          </div>
          <div style={{ height: 4, background: 'rgba(10,20,16,0.08)', borderRadius: 999, overflow: 'hidden', marginTop: 10 }}>
            <div style={{ height: '100%', width: `${progress * 100}%`, background: 'linear-gradient(90deg, var(--lime-deep), var(--lime))', transition: 'width 200ms linear', borderRadius: 999 }} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="glass" style={{ padding: 18 }}>
            <div className="mono" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--muted)', marginBottom: 12 }}>
              phase · genagents replay
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {PHASES.map((s, i) => {
                const done = i < currentStep;
                const active = i === currentStep;
                return (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '7px 10px', borderRadius: 10,
                    background: active ? 'rgba(199,255,77,0.35)' : 'transparent',
                    transition: 'all 240ms',
                  }}>
                    <span className="mono" style={{
                      width: 18, height: 18, borderRadius: 999,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 9, fontWeight: 600,
                      background: done ? 'var(--lime-deep)' : (active ? 'var(--ink)' : 'transparent'),
                      color: done ? 'var(--ink)' : (active ? 'var(--lime)' : 'var(--muted)'),
                      border: '1.5px solid ' + (done || active ? 'var(--ink)' : 'rgba(10,20,16,0.2)'),
                    }}>{done ? '✓' : (i + 1).toString().padStart(2, '0')}</span>
                    <span style={{
                      fontSize: 13,
                      color: done ? 'var(--muted)' : 'var(--ink)',
                      fontWeight: active ? 600 : 400,
                      textDecoration: done ? 'line-through' : 'none',
                    }}>{s.t}</span>
                  </div>
                );
              })}
            </div>
            {currentStep === 2 && (
              <button
                onClick={onComplete}
                className="pressable"
                style={{
                  marginTop: 14, width: '100%', padding: '12px 16px',
                  borderRadius: 12, border: 'none', cursor: 'pointer',
                  background: 'var(--ink)', color: 'var(--lime)',
                  fontFamily: 'Geist Mono', fontSize: 12,
                  letterSpacing: '0.08em', textTransform: 'uppercase',
                  fontWeight: 600,
                }}
              >
                view insights →
              </button>
            )}
          </div>

          <div className="glass-dark" style={{ padding: 18 }}>
            <div className="mono" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--lime)', marginBottom: 10 }}>
              live counters
            </div>
            <Counter label="active" value={active} />
            <Counter label="frame" value={live ? feed.frame : 0} suffix={live ? ` / ${feed.totalFrames}` : ''} />
            <Counter label="quick-trip" value={archetypeCounts?.quick_trip || 0} />
            <Counter label="stock-up" value={archetypeCounts?.stock_up || 0} />
            <Counter label="browser" value={archetypeCounts?.browser || 0} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Legend({ dot, l }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 7, height: 7, borderRadius: 999, background: dot, boxShadow: '0 0 0 1px rgba(255,255,255,0.6)' }} />{l}
    </span>
  );
}
function Counter({ label, value, suffix }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
      <span className="mono" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.6 }}>{label}</span>
      <span className="mono" style={{ fontSize: 17, fontWeight: 600, color: 'var(--lime)', fontFeatureSettings: '"tnum"' }}>
        {value.toLocaleString()}{suffix || ''}
      </span>
    </div>
  );
}

/* ─── Screen 3: Results ───────────────────────────────── */
const BASELINE_HEAT = [
  { x: 70, y: 60, r: 6, a: 0.55 },
  { x: 35, y: 12, r: 5, a: 0.45 },
  { x: 14, y: 30, r: 4, a: 0.4 },
  { x: 35, y: 50, r: 3.5, a: 0.3 },
  { x: 86, y: 20, r: 4, a: 0.25 },
  { x: 50, y: 60, r: 3, a: 0.35 },
];
const RECOMMEND_HEAT = [
  { x: 70, y: 60, r: 6, a: 0.55 },
  { x: 35, y: 12, r: 5, a: 0.5 },
  { x: 14, y: 30, r: 4, a: 0.45 },
  { x: 86, y: 28, r: 5.5, a: 0.6 },
  { x: 35, y: 30, r: 4, a: 0.5 },
  { x: 50, y: 50, r: 3.5, a: 0.4 },
  { x: 50, y: 60, r: 3, a: 0.4 },
];

function ResultsScreen({ onReset, tweaks, setTweaks, feed }) {
  const [hoverShelf, setHoverShelf] = useState(null);
  const [hoverSeg, setHoverSeg] = useState(null);
  const [selectedShelf, setSelectedShelf] = useState(null);
  const [selectedSeg, setSelectedSeg] = useState(null);
  const [popPos, setPopPos] = useState(null); // {x,y} in svg coords for hover preview
  const closeTimerRef = useRef(null);
  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setHoverShelf(null); setHoverSeg(null); setPopPos(null);
      closeTimerRef.current = null;
    }, 220);
  };
  const [traceOn, setTraceOn] = useState(false);
  const [traceT, setTraceT] = useState(0);
  const metrics = useMemo(() => {
    const avgPrice = PRODUCTS.length
      ? PRODUCTS.reduce((s, p) => s + (p.price || 0), 0) / PRODUCTS.length
      : 6.5;
    const stockUp   = (tweaks.stockUpPct   ?? 45) / 100;
    const quickTrip = (tweaks.quickTripPct ?? 35) / 100;
    const browser   = (tweaks.browserPct   ?? 20) / 100;
    // Items per basket weighted by archetype mix.
    const itemsPerBasket = stockUp * 4.6 + quickTrip * 1.7 + browser * 2.6;
    const dayHours = Math.max(1, (feed?.closeHour ?? 19) - (feed?.openHour ?? 7));
    const sampleAgents = feed?.totalAgents || tweaks.agentCount || 50;
    // Sim is one pass of N agents — scale to a full trading day calibrated
    // so the sample-day baseline averages ~$19k (small-grocery realistic).
    const visits = Math.round(sampleAgents * dayHours * 2.58);
    const baseConv = 0.684;
    const recConv  = 0.731;
    const baseBasket = avgPrice * itemsPerBasket * 0.94;
    const recBasket  = avgPrice * itemsPerBasket * 1.03;
    const baseRev = Math.round(visits * baseConv * baseBasket);
    const recRev  = Math.round(visits * recConv  * recBasket);
    // Dwell scales with basket size; slight uplift for the recommended layout.
    const baseDwellSec = Math.round(itemsPerBasket * 150);
    const recDwellSec  = Math.round(itemsPerBasket * 170);
    return {
      visits,
      baseRev, recRev,
      baseConv, recConv,
      baseBasket, recBasket,
      baseDwellSec, recDwellSec,
      revDeltaPct:    (recRev    / baseRev    - 1) * 100,
      basketDeltaPct: (recBasket / baseBasket - 1) * 100,
      convDeltaPp:    (recConv - baseConv) * 100,
      dwellDeltaPct:  (recDwellSec / baseDwellSec - 1) * 100,
    };
  }, [
    tweaks.agentCount, tweaks.stockUpPct, tweaks.quickTripPct, tweaks.browserPct,
    feed?.openHour, feed?.closeHour, feed?.totalAgents,
  ]);

  const fmtMoney = (n) => `$${Math.round(n).toLocaleString()}`;
  const fmtPct = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
  const fmtPp  = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}pp`;
  const fmtDwell = (s) => `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`;

  // ─── Action report: shelf scoring, swaps, dead zones, archetype splits ───
  const report = useMemo(() => {
    // Heuristic traffic score per shelf, anchored at the entrance (bottom-center
    // of the floor, x≈50 y≈60 in the 100×65 viewBox). Right-edge endcaps get
    // a small boost — standard grocery flow biases counter-clockwise.
    const ENTRANCE = { x: 50, y: 60 };
    const scored = SHELVES_RECOMMEND
      .filter(s => s.cat !== 'label' && s.label)
      .map((s) => {
        const cx = s.x + s.w / 2;
        const cy = s.y + s.h / 2;
        const dist = Math.hypot(cx - ENTRANCE.x, cy - ENTRANCE.y);
        const distNorm = Math.min(1, dist / 70);
        const rightEdgeBoost = cx > 82 ? 0.18 : 0;
        const frontBoost = cy > 45 ? 0.10 : 0;
        const traffic = Math.max(0.05, 1 - distNorm + rightEdgeBoost + frontBoost);
        const cat = PRODUCTS.filter(p => p.cat === s.cat);
        const avgMargin = cat.length ? cat.reduce((a, p) => a + (p.margin || 0), 0) / cat.length : 32;
        const avgPrice  = cat.length ? cat.reduce((a, p) => a + (p.price  || 0), 0) / cat.length : 5;
        return { shelf: s, traffic, avgMargin, avgPrice, opportunity: avgMargin * (1 - traffic) };
      });

    // Ranked swap recommendations: high-margin shelves stuck in low-traffic
    // zones get promoted to under-utilised front endcaps.
    const swapCandidates = [...scored].sort((a, b) => b.opportunity - a.opportunity).slice(0, 3);
    const totalLift = Math.max(0, metrics.recRev - metrics.baseRev);
    const swaps = swapCandidates.map((c, i) => {
      const share = [0.42, 0.31, 0.18][i];
      const dollarLift = totalLift * share;
      const liftPct = (dollarLift / metrics.baseRev) * 100;
      const product = PRODUCTS.find(p => p.cat === c.shelf.cat);
      return {
        rank: i + 1,
        from: prettyLabel(c.shelf.label),
        fromCat: c.shelf.cat,
        to: ['front endcap E1', 'aisle 4 endcap', 'entrance feature wall'][i],
        product: product ? product.name : prettyLabel(c.shelf.label),
        dollarLift, liftPct,
        margin: Math.round(c.avgMargin),
        confidence: ['high', 'high', 'med'][i],
      };
    });

    // Dead zones: lowest-traffic shelves carrying real margin (i.e. waste).
    const deadZones = [...scored]
      .sort((a, b) => a.traffic - b.traffic)
      .slice(0, 3)
      .map(c => ({
        label: prettyLabel(c.shelf.label),
        cat: c.shelf.cat,
        trafficPct: Math.round(c.traffic * 100),
        margin: Math.round(c.avgMargin),
        leftOnTable: Math.round(metrics.baseRev * (1 - c.traffic) * (c.avgMargin / 100) * 0.04),
        shelfId: c.shelf.id,
      }));

    // Archetype journey split — pulled from research benchmarks, scaled by mix.
    const archetypes = [
      { name: 'Quick trip', pct: tweaks.quickTripPct ?? 35, dwellSec: 252,  items: 1.7,
        path: 'enters → produce → checkout',
        insight: 'Skips 60% of perimeter — front grab-and-go captures impulse spend.',
        accent: '#F2785C' },
      { name: 'Stock up',   pct: tweaks.stockUpPct   ?? 45, dwellSec: 1060, items: 4.6,
        path: 'covers all aisles · counter-clockwise',
        insight: 'Bundle staples mid-aisle to lift basket size — they\'re already there.',
        accent: '#7BC91E' },
      { name: 'Browser',    pct: tweaks.browserPct   ?? 20, dwellSec: 690,  items: 2.6,
        path: 'meanders · endcap-driven',
        insight: 'Discovery shoppers — endcap rotation + signage drives 80% of their basket.',
        accent: '#6B7BFF' },
    ];

    return { swaps, deadZones, archetypes };
  }, [metrics, tweaks.quickTripPct, tweaks.stockUpPct, tweaks.browserPct]);

  useEffect(() => {
    if (!traceOn) return;
    let raf, start = performance.now();
    const tick = (now) => { setTraceT(((now - start) / 6000) % 1); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [traceOn]);

  const tracePath = [
    { x: 73, y: 63 }, { x: 84, y: 50 }, { x: 86, y: 30 }, { x: 84, y: 16 },
    { x: 60, y: 8 }, { x: 35, y: 12 }, { x: 30, y: 18 }, { x: 14, y: 30 },
    { x: 30, y: 38 }, { x: 50, y: 46 }, { x: 70, y: 60 }, { x: 73, y: 64 },
  ];
  const tracePosAt = (t) => {
    const segs = tracePath.length - 1;
    const f = t * segs;
    const i = Math.min(Math.floor(f), segs - 1);
    const lf = f - i;
    return {
      x: tracePath[i].x + (tracePath[i+1].x - tracePath[i].x) * lf,
      y: tracePath[i].y + (tracePath[i+1].y - tracePath[i].y) * lf,
    };
  };

  return (
    <div className="screen" style={{ padding: '20px 32px 40px', maxWidth: 1480, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 22, gap: 32 }}>
        <div>
          <div className="glass-pill" style={{ display: 'inline-flex', padding: '6px 14px', fontSize: 11, fontFamily: 'Geist Mono', marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Step 03 · Insights · {metrics.visits.toLocaleString()} simulated visits
          </div>
          <h2 style={{ fontSize: 56, lineHeight: 0.96, letterSpacing: '-0.035em', fontWeight: 600 }}>
            superstore recommends <span className="serif" style={{ fontWeight: 400 }}>{fmtPct(metrics.revDeltaPct)}</span> revenue<br/>
            from a quiet rearrangement.
          </h2>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-glass" onClick={onReset}>← new run</button>
        </div>
      </div>

      {/* Single recommendation map — large */}
      <div className="glass" style={{ padding: 18, marginBottom: 16, position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>superstore Recommendation</span>
              <span style={{
                fontSize: 10, padding: '3px 9px', borderRadius: 999,
                background: 'linear-gradient(180deg, #DEFF7A, #B8EE38)',
                border: '1px solid rgba(10,20,16,0.5)',
                fontFamily: 'Geist Mono', fontWeight: 600, letterSpacing: '0.04em',
                boxShadow: '0 4px 12px -2px rgba(123,201,30,0.5)',
              }}>BEST · {fmtPct(metrics.revDeltaPct)} vs baseline</span>
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              Heuristic placement · seed 042 · click any shelf to open
            </div>
          </div>
          <div className="glass-pill" style={{
            padding: '6px 14px', fontSize: 14, fontFamily: 'Geist Mono', fontWeight: 600,
            background: 'linear-gradient(180deg, #DEFF7A, #B8EE38)',
            border: '1px solid rgba(10,20,16,0.5)',
          }}>{fmtMoney(metrics.recRev)}</div>
        </div>

        <div style={{
          position: 'relative', aspectRatio: '100/65',
          background: 'rgba(255,255,255,0.5)', borderRadius: 22,
          border: '1px solid rgba(10,20,16,0.15)', backdropFilter: 'blur(8px)',
        }}>
          <FloorSVG
            shelves={SHELVES_RECOMMEND} heat={RECOMMEND_HEAT} interactive
            showAisleLabels={tweaks.showAisleLabels}
            showHeat={tweaks.showHeat}
            selectedId={selectedShelf?.id}
            selectedSegIdx={selectedSeg ? selectedSeg.idx : null}
            onHover={(s, seg) => {
              if (s) {
                cancelClose();
                setHoverShelf(s);
                setHoverSeg(seg || null);
                const ax = seg ? seg.x + seg.w / 2 : s.x + s.w / 2;
                const ay = seg ? seg.y : s.y;
                setPopPos({ x: ax, y: ay });
              } else if (!selectedShelf) {
                scheduleClose();
              }
            }}
            onClick={(s, seg) => {
              if (selectedShelf?.id === s.id && selectedSeg?.idx === (seg?.idx ?? null)) {
                setSelectedShelf(null); setSelectedSeg(null); setPopPos(null);
              } else {
                setSelectedShelf(s);
                setSelectedSeg(seg || null);
                setHoverShelf(s);
                setHoverSeg(seg || null);
                const ax = seg ? seg.x + seg.w / 2 : s.x + s.w / 2;
                const ay = seg ? seg.y : s.y;
                setPopPos({ x: ax, y: ay });
              }
            }}
            traceOn={traceOn} tracePath={tracePath} tracePosAt={tracePosAt} traceT={traceT}
          />

          {/* Hover/click product popover — opening box animation */}
          {hoverShelf && popPos && (
            <ShelfPopover
              shelf={hoverShelf}
              segment={hoverSeg}
              pos={popPos}
              pinned={!!selectedShelf}
              onPopoverEnter={cancelClose}
              onPopoverLeave={() => { if (!selectedShelf) scheduleClose(); }}
              onClose={() => { cancelClose(); setSelectedShelf(null); setSelectedSeg(null); setHoverShelf(null); setHoverSeg(null); setPopPos(null); }}
            />
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 14, fontSize: 11 }} className="mono">
            <Legend dot="#7BC91E" l="anchor" />
            <Legend dot="#0A1410" l="entrance" />
            <Legend dot="#6B7BFF" l="endcap" />
          </div>
          <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            ↳ {hoverShelf ? `inspecting · ${prettyLabel(hoverShelf.label) || 'endcap'}${hoverSeg && hoverSeg.total > 1 ? ` › ${prettyLabel(hoverSeg.label)}` : ''}` : 'click a shelf to pin · hover to peek'}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12, marginTop: 18, marginBottom: 16 }}>
        <Metric label="Sample-day revenue" baseline={fmtMoney(metrics.baseRev)}     value={fmtMoney(metrics.recRev)}      delta={fmtPct(metrics.revDeltaPct)}    big />
        <Metric label="Avg basket"    baseline={`$${metrics.baseBasket.toFixed(2)}`} value={`$${metrics.recBasket.toFixed(2)}`} delta={fmtPct(metrics.basketDeltaPct)} />
        <Metric label="Conversion"    baseline={`${(metrics.baseConv*100).toFixed(1)}%`} value={`${(metrics.recConv*100).toFixed(1)}%`} delta={fmtPp(metrics.convDeltaPp)} />
        <Metric label="Avg dwell"     baseline={fmtDwell(metrics.baseDwellSec)} value={fmtDwell(metrics.recDwellSec)} delta={fmtPct(metrics.dwellDeltaPct)} />
      </div>

      {/* ─── Action Report ─────────────────────────────── */}
      <div style={{ marginTop: 24, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
              ── Action Report ──
            </div>
            <h3 style={{ fontSize: 32, lineHeight: 1, letterSpacing: '-0.025em', fontWeight: 600, marginTop: 6 }}>
              what to do <span className="serif" style={{ fontWeight: 400 }}>monday morning</span>
            </h3>
          </div>
          <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            generated · seed 042 · {report.swaps.length + report.deadZones.length + report.archetypes.length} signals
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr 1fr', gap: 12 }}>
          {/* ── Card 1: Ranked shelf swaps ── */}
          <div className="glass" style={{ padding: 18, position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>01 · Ranked moves</div>
                <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 3 }}>
                  Top swaps by $ impact
                </div>
              </div>
              <span className="glass-pill" style={{
                padding: '3px 9px', fontSize: 10, fontFamily: 'Geist Mono', fontWeight: 600,
                background: 'linear-gradient(180deg, #DEFF7A, #B8EE38)',
                border: '1px solid rgba(10,20,16,0.5)',
              }}>+{fmtMoney(report.swaps.reduce((a, s) => a + s.dollarLift, 0))}/day</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {report.swaps.map((s) => (
                <div key={s.rank} style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(255,255,255,0.45)',
                  border: '1px solid rgba(10,20,16,0.10)',
                  display: 'flex', flexDirection: 'column', gap: 6,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="mono" style={{
                        width: 22, height: 22, borderRadius: 999,
                        background: 'var(--ink)', color: 'white',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 11, fontWeight: 700,
                      }}>{s.rank}</span>
                      <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '-0.01em' }}>
                        Move <span style={{ color: CAT_COLORS[s.fromCat] || 'var(--ink)' }}>{s.from}</span> → {s.to}
                      </span>
                    </div>
                    <span className="mono" style={{
                      fontSize: 12, fontWeight: 700,
                      color: 'var(--lime-deep)',
                    }}>+{fmtMoney(s.dollarLift)}/day</span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-2)', letterSpacing: '0.02em' }}>
                    e.g. {s.product} · {s.margin}% margin · {fmtPct(s.liftPct)} lift · <span style={{ color: s.confidence === 'high' ? 'var(--lime-deep)' : 'var(--muted)' }}>{s.confidence} confidence</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Card 2: Dead zones ── */}
          <div className="glass" style={{ padding: 18, position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>02 · Dead zones</div>
                <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 3 }}>
                  Shelves customers miss
                </div>
              </div>
              <span className="glass-pill" style={{
                padding: '3px 9px', fontSize: 10, fontFamily: 'Geist Mono', fontWeight: 600,
                background: 'rgba(242,120,92,0.18)',
                border: '1px solid rgba(242,120,92,0.5)',
                color: '#9C3A1F',
              }}>$ left on table</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {report.deadZones.map((d, i) => (
                <div key={d.shelfId || i} style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(242,120,92,0.08)',
                  border: '1px solid rgba(242,120,92,0.28)',
                  display: 'flex', flexDirection: 'column', gap: 4,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span style={{
                        width: 8, height: 8, borderRadius: 999,
                        background: '#F2785C',
                        boxShadow: '0 0 0 4px rgba(242,120,92,0.18)',
                      }} />
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{d.label}</span>
                    </div>
                    <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: '#9C3A1F' }}>
                      −{fmtMoney(d.leftOnTable)}/day
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-2)' }}>
                    only {d.trafficPct}% of agents pass · {d.margin}% avg margin
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Card 3: Archetype journeys ── */}
          <div className="glass" style={{ padding: 18, position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>03 · Journeys</div>
                <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 3 }}>
                  Who shops how
                </div>
              </div>
              <span className="glass-pill" style={{
                padding: '3px 9px', fontSize: 10, fontFamily: 'Geist Mono', fontWeight: 600,
              }}>{report.archetypes.length} archetypes</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {report.archetypes.map((a) => (
                <div key={a.name} style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(255,255,255,0.45)',
                  border: '1px solid rgba(10,20,16,0.10)',
                  display: 'flex', flexDirection: 'column', gap: 5,
                  borderLeft: `3px solid ${a.accent}`,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em' }}>{a.name}</span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-2)' }}>
                      {a.pct}% · {fmtDwell(a.dwellSec)} · {a.items} items
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--muted)', letterSpacing: '0.02em' }}>
                    ↳ {a.path}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink)', lineHeight: 1.4, marginTop: 2 }}>
                    {a.insight}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-pill" style={{ padding: '12px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-2)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          ↳ calibrated · larson, bradlow & fader (2005) · 27,000 rfid‑tracked shoppers
        </span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--lime-deep)', letterSpacing: '0.04em', fontWeight: 600 }}>
          superstore · v0.3 · 2026
        </span>
      </div>
    </div>
  );
}

function FloorPanel({ title, subtitle, shelves, heat, mode, dim, onHover, variant, rev, showTrace, tracePath, tracePosAt, traceT }) {
  return (
    <div className="glass" style={{ padding: 16, transition: 'opacity 600ms', opacity: dim ? 0.55 : 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 19, fontWeight: 600, letterSpacing: '-0.02em' }}>{title}</span>
            {variant === 'recommend' && (
              <span style={{
                fontSize: 10, padding: '3px 9px', borderRadius: 999,
                background: 'linear-gradient(180deg, #DEFF7A, #B8EE38)',
                border: '1px solid rgba(10,20,16,0.5)',
                fontFamily: 'Geist Mono', fontWeight: 600, letterSpacing: '0.04em',
                boxShadow: '0 4px 12px -2px rgba(123,201,30,0.5)',
              }}>BEST · +8.0%</span>
            )}
          </div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{subtitle}</div>
        </div>
        <div className="glass-pill" style={{
          padding: '5px 12px', fontSize: 13, fontFamily: 'Geist Mono', fontWeight: 600,
          background: variant === 'recommend' ? 'linear-gradient(180deg, #DEFF7A, #B8EE38)' : undefined,
        }}>{rev}</div>
      </div>
      <div style={{
        position: 'relative', aspectRatio: '100/65',
        background: 'rgba(255,255,255,0.5)', borderRadius: 18, overflow: 'hidden',
        border: '1px solid rgba(10,20,16,0.15)', backdropFilter: 'blur(8px)',
      }}>
        <FloorSVG
          shelves={shelves} heat={heat} mode={mode} interactive
          onHover={onHover}
          traceOn={showTrace} tracePath={tracePath} tracePosAt={tracePosAt} traceT={traceT}
        />
      </div>
    </div>
  );
}

/* ─── Shelf Popover (opening box) ───────────────────── */
function ShelfPopover({ shelf, segment, pos, pinned, onClose, onPopoverEnter, onPopoverLeave }) {
  // If a segment is provided, show only items whose name/brand matches the segment label,
  // falling back to all items in the category. Group by brand inside the popover.
  const allInCat = PRODUCTS.filter(p => p.cat === shelf.cat);
  let matching = allInCat;
  if (segment && segment.total > 1) {
    const tokens = segment.label.toLowerCase().split(/\s*[\/&]\s*|\s+/).filter(t => t && t.length > 2);
    const segScored = allInCat
      .map(p => {
        const hay = (p.name + ' ' + (p.brand || '')).toLowerCase();
        const hits = tokens.reduce((n, tok) => n + (hay.includes(tok) ? 1 : 0), 0);
        return { p, hits };
      })
      .filter(x => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .map(x => x.p);
    if (segScored.length >= 2) matching = segScored;
    else {
      // Deterministic split: divide the category list evenly across N segments
      const per = Math.ceil(allInCat.length / segment.total);
      matching = allInCat.slice(segment.idx * per, (segment.idx + 1) * per);
      if (matching.length === 0) matching = allInCat.slice(0, Math.min(3, allInCat.length));
    }
  }
  const total = matching.reduce((s, p) => s + p.price, 0);
  const avgMargin = matching.length ? Math.round(matching.reduce((s, p) => s + p.margin, 0) / matching.length) : 0;
  const brandCount = new Set(matching.map(p => p.brand).filter(Boolean)).size;
  // Decide flip direction based on shelf position in floor (viewBox is 0..65 vertically)
  const flipBelow = (segment ? segment.y : shelf.y) < 25;
  // Anchor point: top edge for above-popovers, bottom edge for below-popovers
  const anchorY = flipBelow
    ? ((segment ? segment.y + segment.h : shelf.y + shelf.h))
    : (segment ? segment.y : shelf.y);
  const left = `${(pos.x / 100) * 100}%`;
  const top = `${(anchorY / 65) * 100}%`;
  const transform = flipBelow
    ? 'translate(-50%, 14px)'
    : 'translate(-50%, calc(-100% - 14px))';
  const transformOrigin = flipBelow ? 'top center' : 'bottom center';
  const heading = (segment && segment.total > 1)
    ? `${prettyLabel(shelf.label) || 'Endcap'} › ${prettyLabel(segment.label)}`
    : (prettyLabel(shelf.label) || 'Endcap');
  return (
    <div className="shelf-pop"
      onMouseEnter={onPopoverEnter}
      onMouseLeave={onPopoverLeave}
      style={{
        position: 'absolute',
        left, top,
        transform,
        width: 300, zIndex: 30,
        pointerEvents: 'auto',
      }}>
      <div className="glass-strong glass" style={{
        padding: 14, borderRadius: 18,
        animation: 'boxOpen 320ms cubic-bezier(.34,1.56,.64,1) both',
        transformOrigin,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{
            width: 12, height: 12, borderRadius: 4,
            background: CAT_COLORS[shelf.cat] || '#999',
            boxShadow: '0 0 0 1px rgba(10,20,16,0.3), 0 2px 4px rgba(10,20,16,0.15)',
          }} />
          <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '-0.01em', flex: 1, lineHeight: 1.2 }}>{heading}</div>
          <span className="mono" style={{ fontSize: 9, padding: '2px 8px', borderRadius: 999, background: 'rgba(10,20,16,0.08)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {shelf.cat}
          </span>
          {pinned && (
            <button onClick={(e) => { e.stopPropagation(); onClose && onClose(); }} style={{
              background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 14,
              color: 'var(--muted)', padding: 0, marginLeft: 4,
            }}>✕</button>
          )}
        </div>
        {segment && segment.total > 1 && (
          <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
            {Array.from({ length: segment.total }).map((_, i) => (
              <span key={i} style={{
                flex: 1, height: 3, borderRadius: 2,
                background: i === segment.idx ? CAT_COLORS[shelf.cat] : 'rgba(10,20,16,0.12)',
              }} />
            ))}
          </div>
        )}
        {matching.length > 0 ? (
          <>
            <div style={{
              maxHeight: 200, overflowY: 'auto',
              border: '1px solid rgba(10,20,16,0.08)', borderRadius: 10,
              background: 'rgba(255,255,255,0.55)', marginBottom: 10,
            }} className="scroll">
              {matching.map((p, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  fontSize: 12, padding: '8px 10px',
                  borderBottom: i < matching.length - 1 ? '1px dashed rgba(10,20,16,0.1)' : 'none',
                  animation: `rowIn 280ms ${i * 25}ms cubic-bezier(.22,.9,.3,1) both`,
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500, lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                    {p.brand && (
                      <div style={{ fontFamily: 'Instrument Serif, serif', fontStyle: 'italic', fontSize: 12, color: 'var(--muted)', lineHeight: 1.1, marginTop: 1 }}>{p.brand}</div>
                    )}
                  </div>
                  <span className="mono" style={{ color: 'var(--ink-2)', fontWeight: 600, fontFeatureSettings: '"tnum"' }}>${p.price.toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '8px 10px', borderRadius: 10,
              background: 'linear-gradient(180deg, rgba(199,255,77,0.7), rgba(168,232,50,0.55))',
              border: '1px solid rgba(10,20,16,0.3)',
            }}>
              <div>
                <div className="mono" style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.7 }}>
                  {matching.length} SKU{matching.length !== 1 ? 's' : ''}{brandCount > 0 ? ` · ${brandCount} brand${brandCount !== 1 ? 's' : ''}` : ''}
                </div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 700, fontFeatureSettings: '"tnum"' }}>
                  ${total.toFixed(2)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="mono" style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.7 }}>
                  avg margin
                </div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{avgMargin}%</div>
              </div>
            </div>
          </>
        ) : (
          <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', padding: '12px 6px', textAlign: 'center' }}>
            Endcap · merchandised weekly
          </div>
        )}
      </div>
      {/* Pointer triangle */}
      <div style={{
        position: 'absolute',
        ...(flipBelow ? { top: -8 } : { bottom: -8 }),
        left: '50%', transform: 'translateX(-50%) rotate(45deg)',
        width: 14, height: 14,
        background: 'rgba(255,255,255,0.62)',
        backdropFilter: 'blur(28px) saturate(200%)',
        border: '1px solid rgba(10,20,16,0.12)',
        ...(flipBelow ? { borderBottom: 'none', borderRight: 'none' } : { borderTop: 'none', borderLeft: 'none' }),
      }} />
    </div>
  );
}

function ShelfDetail({ shelf }) {
  const matching = PRODUCTS.filter(p => p.cat === shelf.cat).slice(0, 4);
  const traffic = useMemo(() => Math.round(40 + Math.random() * 50), [shelf.id]);
  const dwell = useMemo(() => 8 + Math.round(Math.random() * 22), [shelf.id]);
  const revenue = useMemo(() => 1200 + Math.round(Math.random() * 8000), [shelf.id]);
  return (
    <div style={{ animation: 'screenIn 240ms cubic-bezier(.22,.9,.3,1) both' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ width: 12, height: 12, borderRadius: 4, background: CAT_COLORS[shelf.cat] || '#999', boxShadow: '0 0 0 1px rgba(10,20,16,0.3), 0 2px 4px rgba(10,20,16,0.15)' }} />
        <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>{prettyLabel(shelf.label) || 'Endcap'}</div>
        <span className="glass-pill mono" style={{ marginLeft: 'auto', fontSize: 10, padding: '3px 10px', textTransform: 'uppercase' }}>
          {shelf.cat}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
        <Stat l="Traffic" v={traffic + '%'} />
        <Stat l="Dwell" v={dwell + 's'} />
        <Stat l="Revenue" v={'$' + revenue.toLocaleString()} />
      </div>
      {matching.length > 0 && (
        <>
          <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
            products on this shelf
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {matching.map((p, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '5px 0', borderBottom: '1px dashed rgba(10,20,16,0.1)' }}>
                <span>{p.name}</span>
                <span className="mono" style={{ color: 'var(--muted)' }}>${p.price.toFixed(2)} · {p.margin}%m</span>
              </div>
            ))}
          </div>
        </>
      )}
      {shelf._v === 'recommend' && (
        <div style={{
          marginTop: 12, padding: '10px 12px', borderRadius: 12,
          background: 'linear-gradient(180deg, rgba(199,255,77,0.85), rgba(168,232,50,0.7))',
          border: '1px solid rgba(10,20,16,0.4)',
          boxShadow: '0 4px 14px -4px rgba(123,201,30,0.5)',
        }}>
          <div className="mono" style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            why superstore moved this here
          </div>
          <div style={{ fontSize: 12, marginTop: 4, lineHeight: 1.4 }}>
            High impulse score · within 20 ft of checkout · counterclockwise path bias.
          </div>
        </div>
      )}
    </div>
  );
}
function Stat({ l, v }) {
  return (
    <div style={{
      padding: '10px 12px', borderRadius: 12,
      background: 'rgba(255,255,255,0.55)',
      border: '1px solid rgba(10,20,16,0.1)',
      backdropFilter: 'blur(8px)',
    }}>
      <div className="mono" style={{ fontSize: 9, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{l}</div>
      <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{v}</div>
    </div>
  );
}
function Metric({ label, baseline, value, delta, big }) {
  return (
    <div className={big ? 'glass-dark' : 'glass'} style={{ padding: big ? 22 : 18 }}>
      <div className="mono" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.7, marginBottom: 8 }}>
        {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: big ? 38 : 26, fontWeight: 600, letterSpacing: '-0.02em', fontFeatureSettings: '"tnum"' }}>
          {value}
        </span>
        <span style={{
          fontSize: 11, padding: '3px 10px', borderRadius: 999,
          background: 'linear-gradient(180deg, #DEFF7A, #B8EE38)',
          color: 'var(--ink)', fontFamily: 'Geist Mono', fontWeight: 600,
          border: '1px solid rgba(10,20,16,0.4)',
        }}>{delta}</span>
      </div>
      <div className="mono" style={{ fontSize: 11, opacity: 0.55, marginTop: 6 }}>
        baseline · {baseline}
      </div>
    </div>
  );
}

/* ─── App ─────────────────────────────────────────────── */
function App() {
  const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
    "agentCount": 50,
    "simSpeed": 1,
    "showHeat": false,
    "showAisleLabels": false,
    "accentColor": "#C7FF4D",
    "fontScale": 1,
    "stockUpPct": 45,
    "quickTripPct": 35,
    "browserPct": 20
  }/*EDITMODE-END*/;
  const { values: tweaks, setTweak } = useTweaks(TWEAK_DEFAULTS);

  const [step, setStep] = useState('input');
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);
  const [t, setT] = useState(0);
  const synthAgents = useMemo(() => makeAgents(42, tweaks.agentCount), [tweaks.agentCount]);
  const feed = useSimFeed(step === 'loading' ? 40 : null);
  // On the sim screen the agents are the genagents feed *only*. We never
  // show the synthetic fallback there — better to show an empty floor with
  // a "waiting for feed" pill than to lie with hardcoded paths.
  const agents = step === 'loading' ? feed.agents : synthAgents;
  const startRef = useRef(0);

  // Apply accent color + font scale to root
  useEffect(() => {
    document.documentElement.style.setProperty('--lime', tweaks.accentColor);
    document.documentElement.style.fontSize = (16 * tweaks.fontScale) + 'px';
  }, [tweaks.accentColor, tweaks.fontScale]);

  // Drive progress from the genagents feed when connected; fall back to a
  // gentle synthetic ramp so the synthetic agents still animate without a sim.
  useEffect(() => {
    if (step !== 'loading') return;
    setCurrentStep(pickPhaseIdx(feed));
    if (feed.done) {
      setProgress(1); setT(1);
      return;
    }
    if (feed.loaded && feed.totalFrames > 0) {
      // 10% allocated to "loading plans"; remaining 90% tracks frame playback.
      const playP = Math.min(1, feed.frame / feed.totalFrames);
      setProgress(0.1 + 0.9 * playP); setT(playP);
      return;
    }
    if (!feed.loaded) {
      setProgress(0.1 * (feed.loadProgress || 0));
      setT(0);
      return;
    }
    // No live feed: slow synthetic ramp so the floor still has motion.
    let raf;
    startRef.current = startRef.current || performance.now();
    const tick = (now) => {
      const elapsed = (now - startRef.current) * (tweaks.simSpeed || 1);
      const f = (elapsed / 12000) % 1;
      setT(f);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, feed.loaded, feed.done, feed.loadProgress, feed.frame, feed.totalFrames, feed.agents.length, tweaks.simSpeed]);

  // Don't auto-advance — the user clicks through to Results when ready.
  // (With --loop the snapshot restarts; without it, the floor empties and
  // the user can navigate manually via TopNav.)

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <TopNav step={step} onJump={(k) => {
        if (k === 'loading' && step === 'input') return;
        setStep(k);
      }} />
      <main className="scroll" style={{ flex: 1, overflow: 'auto' }}>
        {step === 'input' && <InputScreen profile={profile} setProfile={setProfile} onGenerate={() => setStep('loading')} tweaks={tweaks} />}
        {step === 'loading' && <LoadingScreen progress={progress} currentStep={currentStep} agents={agents} t={t} tweaks={tweaks} feed={feed} onComplete={() => setStep('results')} />}
        {step === 'results' && <ResultsScreen onReset={() => setStep('input')} tweaks={tweaks} feed={feed} />}
      </main>

      <TweaksPanel title="Tweaks">
        <TweakSection label="Simulation">
          <TweakSlider label="Agent count" value={tweaks.agentCount} min={20} max={120} step={5}
            onChange={v => setTweak('agentCount', v)} />
          <TweakSlider label="Sim speed" value={tweaks.simSpeed} min={0.25} max={3} step={0.25} unit="×"
            onChange={v => setTweak('simSpeed', v)} />
        </TweakSection>

        <TweakSection label="Map">
          <TweakToggle label="Heat blobs" value={tweaks.showHeat}
            onChange={v => setTweak('showHeat', v)} />
          <TweakToggle label="Aisle labels" value={tweaks.showAisleLabels}
            onChange={v => setTweak('showAisleLabels', v)} />
        </TweakSection>

        <TweakSection label="Archetype mix">
          <TweakSlider label="Stock-up" value={tweaks.stockUpPct} min={0} max={100} step={5} unit="%"
            onChange={v => setTweak('stockUpPct', v)} />
          <TweakSlider label="Quick-trip" value={tweaks.quickTripPct} min={0} max={100} step={5} unit="%"
            onChange={v => setTweak('quickTripPct', v)} />
          <TweakSlider label="Browser" value={tweaks.browserPct} min={0} max={100} step={5} unit="%"
            onChange={v => setTweak('browserPct', v)} />
        </TweakSection>

        <TweakSection label="Style">
          <TweakColor label="Accent" value={tweaks.accentColor}
            onChange={v => setTweak('accentColor', v)} />
          <TweakSlider label="Font scale" value={tweaks.fontScale} min={0.85} max={1.2} step={0.05} unit="×"
            onChange={v => setTweak('fontScale', v)} />
        </TweakSection>

        <TweakSection label="Jump to">
          <TweakButton label="① Inputs" secondary onClick={() => setStep('input')} />
          <TweakButton label="② Simulate" secondary onClick={() => setStep('loading')} />
          <TweakButton label="③ Insights" secondary onClick={() => setStep('results')} />
        </TweakSection>
      </TweaksPanel>
    </div>
  );
}

export default App;
