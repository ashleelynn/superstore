import { useEffect, useState } from 'react';

// Polls the live-sim bridge at /api/sim_state.
//
// Backend payload (see superstore-ui/sim_bridge.py):
//   {
//     "t": <sim minutes>,
//     "agents": [{"id": 12, "x": 47.3, "y": 22.1, "color": "#27ae60"}, ...]
//   }
//
// We adapt each agent into the shape FloorSVG/agentPosOf expects in App.jsx:
// a 2-point `path` so any time `t` resolves to the same (x, y).
//
// Pass `intervalMs = null` to disable polling (e.g. when not on the sim screen).
export function useSimFeed(intervalMs = 250) {
  const [state, setState] = useState({
    agents: [], t: 0, frame: 0, totalFrames: 0, connected: false,
  });

  useEffect(() => {
    if (intervalMs == null) return;
    let cancelled = false;

    const tick = async () => {
      try {
        const r = await fetch('/api/sim_state', { cache: 'no-store' });
        if (!r.ok) throw new Error(`sim_state ${r.status}`);
        const data = await r.json();
        if (cancelled) return;
        const agents = (data.agents || []).map((a) => ({
          id: a.id,
          path: [{ x: a.x, y: a.y }, { x: a.x, y: a.y }],
          speed: 1,
          phase: 0,
          color: a.color || '#0A1410',
          name: a.name,
          archetype: a.archetype,
        }));
        setState({
          agents,
          t: data.t || 0,
          frame: data.frame || 0,
          totalFrames: data.total_frames || 0,
          cycle: data.cycle || 0,
          hour: data.hour ?? null,
          openHour: data.open_hour ?? null,
          closeHour: data.close_hour ?? null,
          connected: true,
        });
      } catch {
        if (!cancelled) setState((s) => ({ ...s, connected: false }));
      }
    };

    tick();
    const id = setInterval(tick, intervalMs);
    return () => { cancelled = true; clearInterval(id); };
  }, [intervalMs]);

  return state;
}
