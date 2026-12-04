import { baggageLabel } from './flight-service-details.js';
import { fareRuleSections } from './fare-rules.js';

const boolean = value => value === true || value === 'true' ? true : value === false || value === 'false' ? false : null;
const fields = [
  { k: 'Багаж', icon: 'luggage', keys: ['baggage'], absent: 'Не включён' },
  { k: 'Ручная кладь', icon: 'briefcase', keys: ['hand_baggage', 'cabin_baggage', 'carry_on'], absent: 'Не включена' },
  { k: 'Возврат', icon: 'refund', keys: ['refundable'], yes: 'Разрешён', no: 'Невозвратный' },
  { k: 'Обмен', icon: 'swap', keys: ['changeable', 'exchangeable'], yes: 'Разрешён', no: 'Не разрешён' },
];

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
    // Only an explicit, consistent allowance is suitable for a short label.
    // Conditional refund/change clauses remain linked, never inferred booleans.
    const ruleWeights = field.k === 'Ручная кладь' ? details.flatMap(section => { const included = section.text.split(/(?:^|\n)\s*INCLUDED\s*[-:]/i)[1]?.split(/(?:^|\n)\s*(?:AT\s+CHARGE|NOT\s+INCLUDED|EXCLUDED)\s*[-:]/i)[0] || ''; return [...included.matchAll(/(?:CABIN|HAND)\s+BAGGAGE\s+(?:UP\s+TO|ALLOWANCE[:\s]*)\s*(\d+(?:[.,]\d+)?)\s*(KG|KGS|КГ)\b/gi)].map(match => Number(match[1].replace(',', '.'))); }) : [];
    const fromRules = ruleWeights.length > 0 && ruleWeights.every(weight => weight === ruleWeights[0]);
    const unknown = values.every(value => value.tone === 'unknown');
    // UPT clauses can vary by segment, time and passenger category. Link to the
    // actual clauses instead of guessing a boolean or a fee from free text.
    return { k: field.k, icon: field.icon, v: unknown && fromRules ? `${ruleWeights[0]} кг · по правилам` : unknown && details.length ? 'По условиям тарифа' : same ? values[0].v : 'По сегментам', tone: same ? values[0].tone : 'mixed', ...(same ? {} : { segments: values }), ...(details.length ? { details } : {}) };
  });
}
