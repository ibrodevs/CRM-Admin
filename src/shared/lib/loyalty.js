export function validateLoyaltyCards(cards = []) {
  if (cards.some(card => card.status !== 'archived' && (!String(card.provider || '').trim() || !String(card.number || '').trim()))) {
    throw new Error('Укажите программу и номер каждой бонусной карты');
  }
}

export async function saveLoyaltyCards(api, personId, cards = []) {
  validateLoyaltyCards(cards);
  for (const card of cards.filter(row => row.id && row._changed)) {
    await api.updatePersonLoyaltyCard(personId, card.id, {
      program_type: card.program_type || 'airline', provider: card.provider.trim(), number: card.number.trim(),
      status: card.status || 'active', valid_until: card.valid_until || null, metadata: card.metadata || {},
    });
  }
  const added = cards.filter(card => !card.id);
  if (!added.length) return;
  const response = await api.personLoyaltyCards(personId);
  const existing = [...(Array.isArray(response) ? response : response.results || [])];
  for (const card of added) {
    if (existing.some(row => row.provider === card.provider.trim() && row.number === card.number.trim())) continue;
    const saved = await api.addPersonLoyaltyCard(personId, {
      program_type: card.program_type || 'airline', provider: card.provider.trim(),
      number: card.number.trim(), status: 'active', auto_apply: false, metadata: card.metadata || {},
    });
    existing.push(saved);
  }
}
