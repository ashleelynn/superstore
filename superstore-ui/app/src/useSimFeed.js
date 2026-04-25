import { useEffect, useRef, useState } from 'react';

// Plays back a precomputed replay from /sim_frames.json (built by
// `python3 -m genagents.precompute_static`). No backend required — the
// JSON ships with the UI in app/public/.
//
// Phases surfaced to the UI:
//   loading → fetching plans (brief, with synthetic ramp)
//   playing → walking through frames
//   done    → playback finished; frame == totalFrames
//
// Pass `intervalMs = null` to pause playback.
const LOAD_HOLD_MS = 1500;

export function useSimFeed(intervalMs = 40) {
  const [state, setState] = useState({
    agents: [], t: 0, frame: 0, totalFrames: 0,
    connected: false, loaded: false, done: false, loadProgress: 0,
  });
  const dataRef = useRef(null);
  const idxRef = useRef(0);
  const fetchStartRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    fetchStartRef.current = performance.now();
    fetch('/sim_frames.json', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        // Hold on the loading phase a beat so the "Loading shopper plans"
        // step is visible even when the JSON is cached.
        const elapsed = performance.now() - fetchStartRef.current;
        const wait = Math.max(0, LOAD_HOLD_MS - elapsed);
        setTimeout(() => {
          if (cancelled) return;
          dataRef.current = data;
          idxRef.current = 0;
          setState((s) => ({
            ...s,
            loaded: true,
            connected: true,
            totalFrames: data.total_frames,
            openHour: data.open_hour,
            closeHour: data.close_hour,
            fps: data.fps,
            totalAgents: Array.isArray(data.agents) ? data.agents.length : 0,
            loadProgress: 1,
          }));
        }, wait);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Synthetic loading-phase progress ramp (0 → 1 over LOAD_HOLD_MS).
  useEffect(() => {
    if (state.loaded) return;
    let raf;
    const tick = () => {
      const p = Math.min(0.95, (performance.now() - fetchStartRef.current) / LOAD_HOLD_MS);
      setState((s) => (s.loaded ? s : { ...s, loadProgress: p }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.loaded]);

  // Frame playback.
  useEffect(() => {
    if (intervalMs == null) return;
    const tick = () => {
      const data = dataRef.current;
      if (!data) return;
      const i = idxRef.current;
      if (i >= data.frames.length) {
        setState((s) => (s.done ? s : {
          ...s,
          agents: [],
          frame: data.total_frames,
          t: data.total_frames,
          done: true,
        }));
        return;
      }
      const fr = data.frames[i];
      const meta = data.agents;
      const agents = fr.a.map(([idx, x, y]) => {
        const m = meta[idx] || {};
        return {
          id: m.id ?? idx,
          path: [{ x, y }, { x, y }],
          speed: 1,
          phase: 0,
          color: m.color || '#0A1410',
          name: m.name,
          archetype: m.archetype,
        };
      });
      setState((s) => ({
        ...s,
        agents,
        t: fr.f,
        frame: fr.f,
        totalFrames: data.total_frames,
        cycle: 0,
        hour: fr.h,
        openHour: data.open_hour,
        closeHour: data.close_hour,
        fps: data.fps,
        totalAgents: data.agents.length,
        connected: true,
        loaded: true,
      }));
      idxRef.current = i + 1;
    };
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return state;
}
