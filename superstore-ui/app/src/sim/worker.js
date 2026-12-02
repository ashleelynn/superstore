import { BLUEPRINTS, PERSONAS, PRODUCTS } from '../data/index.js';
import { prepareStore } from './engine.js';
import { optimize, previewCrowd } from './optimizer.js';

const stores = new Map();

self.onmessage = ({ data }) => {
  const { id, blueprintId, mix } = data;
  let store = stores.get(blueprintId);
  if (!store) {
    store = prepareStore(BLUEPRINTS.find((b) => b.id === blueprintId), PRODUCTS);
    stores.set(blueprintId, store);
  }
  self.postMessage({ id, type: 'preview', agents: previewCrowd(store, PERSONAS, mix) });
  let last = 0;
  const result = optimize(store, PERSONAS, mix, (p) => {
    const now = performance.now();
    if (now - last > 60 || p.done === p.total) {
      last = now;
      self.postMessage({ id, type: 'progress', done: p.done, total: p.total });
    }
  });
  self.postMessage({ id, type: 'result', result });
};
