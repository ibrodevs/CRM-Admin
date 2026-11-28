export function validateLoyaltyCards(cards = []) {
  if (cards.some(card => !card.id && (!String(card.provider || '').trim() || !String(card.number || '').trim()))) {
    throw new Error('Укажите программу и номер каждой бонусной карты');
  }
}

export async function saveLoyaltyCards(api, personId, cards = []) {
  validateLoyaltyCards(cards);
  const added = cards.filter(card => !card.id);
  if (!added.length) return;
  const response = await api.personLoyaltyCards(personId);
  const existing = [...(Array.isArray(response) ? response : response.results || [])];
  for (const card of added) {
    if (existing.some(row => row.provider === card.provider.trim() && row.number === card.number.trim())) continue;
    const saved = await api.addPersonLoyaltyCard(personId, {
      program_type: card.program_type || 'airline', provider: card.provider.trim(),
      number: card.number.trim(), status: 'active', auto_apply: false,
    });
    existing.push(saved);
  }
}
