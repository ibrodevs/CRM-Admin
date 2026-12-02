import { optionsOf } from './interactive.js';

export function publicationErrors(draft, now = Date.now()) {
  if (!draft) return ['Дождитесь загрузки КП'];
  const errors = [];
  const options = optionsOf(draft);
  if (!draft.travellers?.length) errors.push('Выберите хотя бы одного командируемого');
  if (!draft.title?.trim()) errors.push('Укажите название предложения');
  if (!options.length) errors.push('Добавьте варианты услуг через подбор или вручную. Выбор разделов ещё не добавляет предложения.');
  for (const group of draft.groups || []) {
    if (!group.options?.length && options.length) errors.push(`Добавьте варианты в раздел «${group.title || 'Услуги'}» или уберите этот раздел`);
  }
  if (options.some(option => !option.title?.trim())) errors.push('Укажите название каждого варианта услуги');
  if (options.some(option => option.price === '' || option.price == null || !Number.isFinite(Number(option.price)) || Number(option.price) < 0)) errors.push('Укажите корректную неотрицательную стоимость каждой услуги');
  if (['both', 'packages'].includes(draft.mode) && !draft.packages?.length) errors.push('Добавьте готовый комплект или выберите способ «Отдельные услуги»');
  if (draft.valid_until && (!Number.isFinite(Date.parse(draft.valid_until)) || Date.parse(draft.valid_until) <= now)) errors.push('Укажите будущий срок действия предложения');
  return errors;
}

export function publishedProposalPath(workspace) {
  return Number.isInteger(workspace?.revision) && workspace.revision > 0 && /^[A-Za-z0-9_-]{30,64}$/.test(workspace.public_token || '')
    ? `/offer/${workspace.public_token}` : '';
}
