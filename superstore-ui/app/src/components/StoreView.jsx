import { useEffect, useRef, useState } from 'react';
import { StoreScene } from '../scene/StoreScene.js';

export function StoreView({ store, theme, crowd, heat, selected, changed, insets, onHover, onSelect, onCrowdStats }) {
  const host = useRef(null);
  const scene = useRef(null);
  const handlers = useRef({});
  handlers.current = { onHover, onSelect, onCrowdStats };
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let s;
    try {
      s = new StoreScene(host.current, {
        onHover: (h) => handlers.current.onHover?.(h),
        onSelect: (z) => handlers.current.onSelect?.(z),
        onCrowdStats: (st) => handlers.current.onCrowdStats?.(st),
      });
    } catch {
      setFailed(true);
      return undefined;
    }
    scene.current = s;
    return () => {
      s.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => { scene.current?.setStore(store); }, [store]);
  useEffect(() => { scene.current?.setTheme(theme); }, [theme, store]);
  useEffect(() => { scene.current?.setCrowd(crowd); }, [crowd, store]);
  useEffect(() => { scene.current?.setHeat(heat); }, [heat, store]);
  useEffect(() => { scene.current?.setSelected(selected); }, [selected, store]);
  useEffect(() => { scene.current?.setChanged(changed); }, [changed, store]);
  useEffect(() => { scene.current?.setInsets(insets); }, [insets]);

  return (
    <div className="scene" ref={host} role="img" aria-label="3D view of the store floor">
      {failed && <p className="scene-fallback">The 3D view needs WebGL, which this browser has turned off.</p>}
    </div>
  );
}
