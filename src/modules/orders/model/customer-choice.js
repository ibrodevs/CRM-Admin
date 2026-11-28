// A newly created row can be absent from the registry snapshot. Use its returned ID.
export function orderCustomerFromSelection(value, clients = [], companies = []) {
  if (value.mode === 'person') {
    const known = clients.find(row => String(row.id) === String(value.id));
    if (known) return known;
    const raw = value.person || {};
    const person = raw.person_detail || raw.source || raw;
    return { id: value.id, name: value.label, phone: person.phone || '', email: person.email || '',
      dob: person.birth_date || '', citizenship: person.citizenship || '', source: person };
  }
  return companies.find(row => String(row.id) === String(value.id))
    || { ...value.company, id: value.id, name: value.label, source: value.company };
}
