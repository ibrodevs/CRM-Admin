import { resultsOf } from '../../../shared/api/client.js';

export function hotelPersonToGuest(person) {
  return { id: person.id, person: person.id,
    name: [person.surname, person.given_name, person.middle_name || person.patronymic].filter(Boolean).join(' ') || person.full_name || 'Гость',
    dob: person.birth_date || '', role: 'Гость', docType: '', docNo: '' };
}

export function hotelGuestSelection(guests, selection, mainGuest) {
  const indices = guests.map((_, index) => index).filter((index) => selection[index]);
  if (indices.includes(mainGuest)) indices.sort((a, b) => a === mainGuest ? -1 : b === mainGuest ? 1 : a - b);
  return indices.map((index) => guests[index]);
}

export async function resolveHotelParticipants(orderId, service, api) {
  const personIds = service.guestPersonIds ?? service.insuredPersonIds ?? service.flightPersonIds;
  if (!Array.isArray(personIds)) return undefined;
  const existing = resultsOf(await api.participants(orderId));
  const ids = [];
  for (const person of [...new Set(personIds)]) {
    let participant = existing.find((item) => String(item.person) === String(person) && item.status !== 'removed');
    if (!participant) {
      const document = service.guestBookingDocuments?.[person];
      participant = await api.addParticipant(orderId, { person, role: 'passenger', ...(document ? { booking_document: document } : {}) });
      existing.push(participant);
    }
    const document = service.guestBookingDocuments?.[person];
    if (document && participant.booking_document !== document && api.updateParticipant) await api.updateParticipant(orderId, participant.id, { booking_document: document });
    ids.push(participant.id);
  }
  return ids;
}

export function hotelRoomAssignments(guests, selection, mainGuest, rooms = [], assigned = {}) {
  const slots = rooms.flatMap((room) => Array.from({ length: room.quantity || 1 }, () => ({
    capacity: Number(room.adults || 0) + (room.children || []).length,
    name: room.roomName || 'Номер',
  })));
  const indices = guests.map((_, i) => i).filter((i) => selection[i]);
  const defaults = slots.flatMap((room, i) => Array(room.capacity).fill(`room:${i}`));
  const byIndex = Object.fromEntries(indices.map((i, n) => [i, assigned[i] ?? defaults[n]]));
  const ordered = [...indices].sort((a, b) => a === mainGuest ? -1 : b === mainGuest ? 1 : a - b);
  return { slots, byIndex, refs: ordered.map((i) => byIndex[i]),
    valid: slots.every((room, n) => indices.filter((i) => byIndex[i] === `room:${n}`).length === room.capacity)
      && indices.length === defaults.length };
}

export function remapHotelDraft(previousIds, guests, draft) {
  const nextIds = guests.map((guest) => String(guest.person || guest.id));
  const index = (old) => nextIds.indexOf(String(previousIds[old]));
  const remap = (values) => Object.fromEntries(Object.entries(values || {}).flatMap(([old, value]) => index(old) < 0 ? [] : [[index(old), value]]));
  return { selection: remap(draft.selection), assignments: remap(draft.assignments), mainGuest: index(draft.mainGuest),
    groups: (draft.groups || []).map((group) => ({ ...group, members: (group.members || []).map(index).filter((id) => id >= 0) })) };
}

// Seed an editable room composition from the chosen roster, rather than two unrelated default guests.
export function hotelRoomsForPeople(people, travelDate) {
  const day = new Date(`${travelDate}T12:00:00`);
  const ages = people.map(person => {
    const raw = person.birth_date || person.dob || '';
    const born = new Date(`${raw}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || !Number.isFinite(born.getTime()) || !Number.isFinite(day.getTime()) || born > day) return null;
    return day.getFullYear()-born.getFullYear()-(day.getMonth()<born.getMonth() || day.getMonth()===born.getMonth() && day.getDate()<born.getDate() ? 1 : 0);
  });
  const adults=ages.filter(age=>age===null || age>=18).length;
  const rooms=Array.from({length:Math.max(1,Math.ceil(adults/2))},(_,i)=>({adults:Math.min(2,Math.max(0,adults-i*2)),childrenAges:[]}));
  ages.filter(age=>age!==null && age<18).forEach((age,i)=>rooms[i%rooms.length].childrenAges.push(age));
  return rooms;
}
