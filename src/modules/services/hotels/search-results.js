import { searchFailure } from '../search/search-failure.js';
import { resultsOf } from '../../../shared/api/client.js';

export function hotelSearchFailure(status) {
  const codes = (status.provider_runs || []).map(run => run.error_code);
  if (codes.includes('TEST_HOTEL_REQUIRED')) return 'В тестовом режиме доступны только тестовые отели. Выберите Hilton Cologne или другой тестовый отель из подсказок.';
  if (codes.some(code => ['LOCATION_REQUIRED', 'SEARCH_CRITERIA_INVALID'].includes(code))) return 'Локация не найдена у поставщика. Выберите отель из подсказок или укажите его точное название.';
  if (codes.includes('TIMEOUT')) return 'Поставщик не успел вернуть результат. Повторите поиск позднее.';
  return searchFailure(status);
}

const pause = (signal, ms) => new Promise(resolve => {
  if (signal?.aborted) return resolve();
  const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
  const timer = setTimeout(done, ms); signal?.addEventListener('abort', done, { once: true });
});

// Pause the UI wait without losing the server search. Resume polls the same ID,
// never starts another supplier search, including after a page refresh.
export async function pollHotelSearch(id, api, { signal, onProgress, attempts = 60, wait = pause } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (signal?.aborted) return null;
    const status = await api.searchStatus(id, signal);
    if (signal?.aborted) return null;
    if (status.status === 'cancelled' || status.status === 'expired') throw Object.assign(new Error(status.status === 'expired' ? 'Срок поиска истёк. Выполните новый поиск.' : 'Поиск отменён.'), { terminal: true });
    const payload = await api.offers(id, { page_size: 100 }, signal);
    const rows = [...resultsOf(payload)];
    for (let page = 2; rows.length < payload.count; page++) {
      if (signal?.aborted) return null;
      const batch = resultsOf(await api.offers(id, { page_size: 100, page }, signal));
      if (!batch.length) break;
      rows.push(...batch);
    }
    if (signal?.aborted) return null;
    onProgress?.(rows, status);
    if (['completed', 'partial', 'failed'].includes(status.status)) {
      if (status.status === 'failed' && !rows.length) throw Object.assign(new Error(hotelSearchFailure(status)), { terminal: true });
      return { rows, pending: false };
    }
    await wait(signal, 1000);
  }
  return signal?.aborted ? null : { pending: true };
}
