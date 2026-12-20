const isoDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : '';
export function proposalTravellers(rows = []) {
  const result = new Map();
  for (const row of rows.filter(item=>item.person_id || item.personId)) {
    const id = String(row.person_id || row.personId), person = row.person || {};
    if (!result.has(id)) result.set(id, { person_id:id,name:row.name || person.full_name || '',birth_date:isoDate(row.birth_date || row.birthDate || person.birth_date),source:row.selectionSource || row.source_context || (row.source?.type ? row.source : {type:'person'}) });
  }
  return [...result.values()];
}
export function travellerPeople(rows = []) {
  return rows.map(row => ({ id: row.person_id, personId: row.person_id, person: row.person_id, name: row.name,
    dob: row.birth_date || '', birthDate: row.birth_date || '', full_name: row.name, birth_date: row.birth_date || '',
    selectionSource: row.source, source_context: row.source }));
}
export function proposalPassengerCounts(rows = [], date) {
  const counts = { adt: 0, chd: 0, infNoSeat: 0, infSeat: 0, special: {}, subsidized: {} };
  const travel = new Date(`${date}T00:00:00Z`);
  if (rows.length && (!isoDate(date) || !Number.isFinite(travel.getTime()) || travel.toISOString().slice(0, 10) !== date)) throw new Error('Укажите корректную дату поездки');
  for (const row of rows) {
    if (!isoDate(row.birth_date)) throw new Error(`Укажите дату рождения: ${row.name || 'командируемый'}`);
    const birth = new Date(`${row.birth_date}T00:00:00Z`);
    if (!Number.isFinite(birth.getTime()) || birth > travel || birth.toISOString().slice(0,10) !== row.birth_date) throw new Error(`Проверьте дату рождения: ${row.name || 'командируемый'}`);
    const age = travel.getUTCFullYear() - birth.getUTCFullYear() - (travel.getUTCMonth() < birth.getUTCMonth() || (travel.getUTCMonth() === birth.getUTCMonth() && travel.getUTCDate() < birth.getUTCDate()) ? 1 : 0);
    counts[age < 2 ? 'infNoSeat' : age < 12 ? 'chd' : 'adt']++;
  }
  return counts;
}

export const sameTravellerRoster = (left = [],right = []) => JSON.stringify(left.map(row=>[row.person_id,row.birth_date||'']).sort()) === JSON.stringify(right.map(row=>[row.person_id,row.birth_date||'']).sort());


export function proposalTravellerIssues(rows = [], date) {
  const travel = new Date(`${date}T00:00:00Z`);
  if (!isoDate(date) || !Number.isFinite(travel.getTime()) || travel.toISOString().slice(0,10) !== date) return [];
  return rows.flatMap(person => {
    try { proposalPassengerCounts([person], date); return []; }
    catch (error) { return person.person_id ? [{ person, message: error.message }] : []; }
  });
}

export function refreshProposalPerson(draft, person) {
  const travellers = (draft.travellers || []).map(row => String(row.person_id) === String(person.id)
    ? { ...row, name: person.full_name || [person.surname, person.given_name, person.middle_name].filter(Boolean).join(' '), birth_date: person.birth_date || '' } : row);
  const changed = !sameTravellerRoster(draft.travellers, travellers);
  return { ...draft, travellers, groups: (draft.groups || []).map(group => ({ ...group, options: group.options.map(option => changed
    ? { ...option, checked_at: null, mark_checked: false, clear_check: true } : option) })) };
}
