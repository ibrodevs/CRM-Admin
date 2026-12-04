import { matchesPeopleQuery } from './people-picker-context.js';
const text = value => String(value ?? '').trim();
export const normalizePeopleSearch = value => text(value).toLocaleLowerCase('ru').replace(/ё/g, 'е');

// A participant/employee ID is never a person ID. Preserve both identities.
export function peopleOption(row, { participant = false } = {}) {
  const detail = row.person_detail || row.personSource || (typeof row.person === 'object' ? row.person : null);
  const snapshot = row.guest_snapshot || {};
  const personId = detail?.id || (typeof row.person === 'string' ? row.person : null) || row.personId || row.person_id || (!participant && !row.serverId ? row.id : null);
  const person = detail || { ...row, id: personId,
    full_name: row.person_name || row.full_name || row.name || snapshot.full_name || snapshot.name,
    birth_date: row.person_birth_date || row.birth_date || row.dob || snapshot.birth_date,
    phone: row.person_phone || row.phone || snapshot.phone,
    email: row.person_email || row.email || snapshot.email,
  };
  const name = person.full_name || [person.surname, person.given_name, person.middle_name].filter(Boolean).join(' ') || row.name || 'Без имени';
  const department = row.department;
  return {
    selectionSource: row.selectionSource || row.source_context,
    id: text(personId || (row.id ? `participant:${row.id}` : '')),
    personId: personId ? text(personId) : null,
    participantId: participant ? row.serverId || row.id : null,
    name, person, source: row,
    birthDate: person.birth_date || '', phone: person.phone || '', email: person.email || '',
    departmentId: text(typeof department === 'object' ? department?.id : department),
    departmentName: (typeof department === 'object' ? department?.name : row.department_name) || '',
    policyContext:row.policy_context || null,category:row.category || '',position: row.position || '', personnelNumber: row.personnel_number || '',
  };
}

export function uniquePeople(rows) {
  return [...new Map(rows.filter(row => row?.id).map(row => [row.id, row])).values()];
}

export function filterPeople(rows, query = '', departmentId = '') {
  return rows.filter(row => (!departmentId || row.departmentId === departmentId)
    && matchesPeopleQuery([row.name, row.person?.latin_surname, row.person?.latin_given_name, row.person?.latin_middle_name, row.phone,String(row.phone || '').replace(/\D/g,''), row.email, row.departmentName, row.position, row.personnelNumber, row.person?.id].filter(Boolean).join(' '), query));
}

export function selectPeople(current, rows, { max = Infinity, excluded = [], deselect = false } = {}) {
  const next = new Map(current.map(row => [row.id, row]));
  for (const row of rows) {
    if (deselect) next.delete(row.id);
    else if (!excluded.includes(row.id) && (next.has(row.id) || next.size < max)) next.set(row.id, row);
  }
  return [...next.values()];
}
