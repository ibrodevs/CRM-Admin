import { formatMoney } from '../../../shared/lib/money.js';
import { plural } from '../../../shared/ui/plural.js';
import { readableServiceTitle } from './presentation.js';

// Both registries read the interactive snapshot, not empty legacy variants.
export function proposalListDetails(proposal) {
  const current = proposal.interactive;
  const title = String(current?.title || proposal.purpose || '').trim();
  const route = readableServiceTitle(current?.route || proposal.brief?.route || 'Направление не указано');
  const seen = new Set();
  const lines = [title, route].filter(value => {
    const key = value.replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru');
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
  const total = current?.total;
  const priced = total != null && total !== '' && Number.isFinite(Number(total));
  const count = value => Math.max(0, Number(value) || 0);
  const options = count(current?.option_count), groups = count(current?.group_count);
  const revision = count(current?.revision);
  return {
    title, lines,
    amount: current ? priced ? formatMoney(total, current.currency || proposal.currency) : 'Зависит от выбора' : null,
    sortAmount: current && priced ? Number(total) : null,
    counts: current ? `${options} ${plural(options, ['услуга', 'услуги', 'услуг'])} · ${groups} ${plural(groups, ['раздел', 'раздела', 'разделов'])}` : null,
    status: current?.label || proposal.status,
    revisionLabel: revision > 0 ? `Версия ${revision}` : '',
    unpublished: revision > 0 && Boolean(current?.has_draft),
  };
}
