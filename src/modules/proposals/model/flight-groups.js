import { KP_KINDS } from './interactive.js';

// Separate tickets must be selectable together. Alternatives to the same
// direction remain mutually exclusive within their own standard proposal group.
export function appendSearchOption(payload, item, option, uid) {
  const kind = KP_KINDS[item.kind] ? item.kind : 'other';
  const direction = kind === 'avia' && ['outbound', 'inbound'].includes(item.flight_direction) ? item.flight_direction : null;
  const prefix = direction ? `g-avia-${direction}-` : null;
  const separate = group => /^g-avia-(outbound|inbound)-/.test(group.id);
  let group = payload.groups.find(row => prefix ? row.id.startsWith(prefix) : (row.kind || row.options[0]?.kind) === kind && !separate(row));
  let groups = payload.groups;
  if (!group) {
    group = { id: prefix ? prefix + uid('ticket') : uid('g'), kind, title: direction ? (direction === 'outbound' ? 'Перелёт туда' : 'Перелёт обратно') : KP_KINDS[kind], required: false, options: [] };
    // Replace only an unused default aviation block, never a populated section.
    const empty = direction && groups.find(row => row.kind === 'avia' && !row.options.length && row.title === KP_KINDS.avia && !separate(row));
    groups = empty ? groups.map(row => row.id === empty.id ? group : row) : [...groups, group];
  }
  return { ...payload, groups: groups.map(row => row.id === group.id ? { ...row, options: [...row.options, option] } : row) };
}
