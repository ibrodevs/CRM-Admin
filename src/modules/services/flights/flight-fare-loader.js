import { fareRuleSections } from './fare-rules.js';

// One request per offer, at most two supplier preflights at a time. No booking
// methods are called here. The cache belongs to the open fare panel only.
export function createFlightFareLoader(api, onChange, onOfferUpdated) {
  const records = new Map(), pending = new Map(), queue = [], controllers = new Set();
  let active = 0, disposed = false;
  const publish = (id, record) => { if (!disposed) { records.set(id, record); onChange(Object.fromEntries(records)); } };
  const drain = () => {
    while (!disposed && active < 2 && queue.length) {
      const { tier, resolve, reject } = queue.shift();
      const controller = new AbortController(); controllers.add(controller); active++;
      (async () => {
        try {
          const data = await api.fareRules(tier.id, controller.signal);
          const raw = data.offer || tier.offer.backendOffer || tier.offer;
          const offer = { ...raw, fare_rules: data.fare_rules ?? null };
          const record = { status: 'loaded', rules: data.fare_rules ?? null, hasRules: fareRuleSections(data.fare_rules).length > 0, offer };
          publish(tier.id, record);
          // Keep the potentially large UPT response in the panel cache rather
          // than copying every visible alternative into persisted search drafts.
          if (!disposed && data.offer) onOfferUpdated?.(data.offer);
          resolve(record);
        } catch (error) {
          publish(tier.id, { status: 'error', error, ...(error.offer ? { offer: error.offer } : {}) });
          if (!disposed && error.offer) onOfferUpdated?.(error.offer);
          reject(error);
        } finally {
          controllers.delete(controller); pending.delete(tier.id); active--; drain();
        }
      })();
    }
  };
  return {
    load(tier, { retry = false } = {}) {
      if (disposed) return Promise.reject(new DOMException('Panel closed', 'AbortError'));
      if (pending.has(tier.id)) return pending.get(tier.id);
      const cached = records.get(tier.id);
      if (!retry && cached?.status === 'loaded') return Promise.resolve(cached);
      if (!retry && cached?.status === 'error') return Promise.reject(cached.error);
      const promise = new Promise((resolve, reject) => queue.push({ tier, resolve, reject }));
      pending.set(tier.id, promise); publish(tier.id, { ...cached, status: 'loading', error: null }); drain();
      return promise;
    },
    dispose() {
      disposed = true;
      controllers.forEach(controller => controller.abort());
      queue.splice(0).forEach(({ reject }) => reject(new DOMException('Panel closed', 'AbortError')));
      pending.clear();
    },
  };
}
