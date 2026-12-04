import { baggageLabel } from './flight-service-details.js';
import { fareRuleSections } from './fare-rules.js';

const boolean = value => value === true || value === 'true' ? true : value === false || value === 'false' ? false : null;
const fields = [
  { k: 'Багаж', icon: 'luggage', keys: ['baggage'], absent: 'Не включён' },
  { k: 'Ручная кладь', icon: 'briefcase', keys: ['hand_baggage', 'cabin_baggage', 'carry_on'], absent: 'Не включена' },
  { k: 'Возврат', icon: 'refund', keys: ['refundable'], yes: 'Разрешён', no: 'Невозвратный' },
  { k: 'Обмен', icon: 'swap', keys: ['changeable', 'exchangeable'], yes: 'Разрешён', no: 'Не разрешён' },
];

// Only clear included allowances may become short numeric labels. Keep
// conditional clauses and conflicting routes available as source text.
function ruleAllowances(sections) {
  return sections.flatMap(section => {
    const normalized = section.text.replace(/\u00a0/g, ' ');
    const included = normalized.split(/(?:^|\n)\s*INCLUDED\s*[-:]/i)[1]?.split(/(?:^|\n)\s*(?:AT\s+CHARGE|NOT\s+INCLUDED|EXCLUDED)\s*[-:]/i)[0];
    const dedicated = /^(?:ручн.*клад|hand baggage|cabin baggage|carry.on)/i.test(section.title) && !/(?:\bIF\b|EXCEPT|NOT INCLUDED|NOT PROVIDED|если|не предусмотр|не включ)/i.test(normalized);
    const text = included || (dedicated ? normalized : '');
    const matches = [...text.matchAll(/(?:(?:CABIN|HAND)\s+(?:BAGGAGE|LUGGAGE)|CARRY[ -]?ON|РУЧН[А-ЯЁ]*\s+КЛАД[А-ЯЁ]*)[^.\n]{0,50}?(\d+(?:[.,]\d+)?)\s*(?:KGS?|КГ)(?![A-ZА-ЯЁ])/gi)];
    return matches.map(match => ({weight:Number(match[1].replace(',', '.')),route:section.route || ''})).filter(item => item.weight > 0 && item.weight < 100);
  });
}

// Search providers may supply allowances per segment rather than in the fare.
// Keep unknown conditions distinct from an explicit prohibition.
export function flightFareConditions(source = {}) {
  const fare = source.fare && typeof source.fare === 'object' ? source.fare : {};
  const segments = source.itinerary?.segments?.length ? source.itinerary.segments : [{}];
  const sections = fareRuleSections(source.fare_rules);
  const topics = {
    'Багаж': /багаж|baggage/i,
    'Ручная кладь': /ручн\S*\s+клад|carry.?on|cabin baggage|hand baggage/i,
    'Возврат': /возврат|refund|cancellation|penalt|^16[.\s]/i,
    'Обмен': /обмен|изменен|изменени|exchange|changes|penalt|^16[.\s]|^31[.\s]/i,
  };
  return fields.map(field => {
    const values = segments.map(segment => {
      const candidates = [...field.keys.map(key => segment[key]), ...field.keys.map(key => fare[key])];
      let v = 'Не указано', tone = 'unknown';
      if (field.yes) {
        const allowed = candidates.map(boolean).find(value => value !== null);
        if (allowed !== undefined) { v = allowed ? field.yes : field.no; tone = allowed ? 'green' : 'red'; }
      } else {
        const label = candidates.map(baggageLabel).find(Boolean);
        if (label) { v = label === 'Без багажа' ? field.absent : label; tone = label === 'Без багажа' ? 'red' : label === 'Норма не передана' ? 'unknown' : 'green'; }
      }
      return { v, tone, route: [segment.origin, segment.destination].filter(Boolean).join(' → ') };
    });
    const same = values.every(value => value.v === values[0].v && value.tone === values[0].tone);
    const details = sections.filter(section => topics[field.k].test(section.title) || (field.k === 'Ручная кладь' && topics[field.k].test(section.text)));
    const allowances = field.k === 'Ручная кладь' ? ruleAllowances(details) : [];
    const routes = [...new Set(sections.map(section => section.route).filter(Boolean))];
    const byRoute = new Map();
    allowances.forEach(item => {const weights = byRoute.get(item.route) || new Set();weights.add(item.weight);byRoute.set(item.route,weights);});
    const consistent = allowances.length > 0 && allowances.every(item => item.weight === allowances[0].weight);
    const unknown = values.every(value => value.tone === 'unknown');
    const derived = unknown && consistent && (routes.length <= 1 || routes.every(route => byRoute.has(route)));
    const segmentsFromRules = unknown && !derived && routes.length > 1 && allowances.length ? routes.map(route => {
      const weights = byRoute.get(route);
      return {route,v:weights?.size === 1 ? `До ${[...weights][0]} кг` : weights?.size ? 'Уточните по правилам' : 'Норма не передана',tone:weights?.size === 1 ? 'green' : 'unknown'};
    }) : null;
    const fallback = field.k === 'Ручная кладь' && details.length ? 'Норма в кг не указана' : details.length ? 'По условиям тарифа' : same ? values[0].v : 'По сегментам';
    return { k:field.k, icon:field.icon,
      v:derived ? `До ${allowances[0].weight} кг` : segmentsFromRules ? 'По сегментам' : unknown ? fallback : same ? values[0].v : 'По сегментам',
      tone:derived ? 'green' : segmentsFromRules ? 'mixed' : same ? values[0].tone : 'mixed',
      ...(derived || segmentsFromRules ? {sourceLabel:'Из правил поставщика'} : {}),
      ...(segmentsFromRules ? {segments:segmentsFromRules} : same ? {} : {segments:values}),
      ...(details.length ? {details} : {}),
      ...(field.k === 'Багаж' && values.every(value => value.v === field.absent) ? {note:'Зарегистрированный багаж не включён. Ручная кладь учитывается отдельно.'} : {}),
      ...(field.k === 'Ручная кладь' && unknown && !derived && !segmentsFromRules ? {note:details.length ? 'Правила получены, но однозначная норма ручной клади в кг в них не указана. Уточните её до бронирования.' : 'Поставщик не передал отдельную норму ручной клади.'} : {}),
    };
  });
}
