const LABELS = { refund: 'Возврат', refunds: 'Возврат', exchange: 'Обмен', changes: 'Изменения', cancellation: 'Отмена', penalties: 'Штрафы', baggage: 'Багаж', carry_on: 'Ручная кладь', no_show: 'Неявка', rules: 'Правила тарифа', fare_rules: 'Правила тарифа', upt: 'Условия применения тарифа', text: 'Правила тарифа', description: 'Описание', conditions: 'Условия', rule: 'Правило', category: 'Категория', name: 'Название', title: 'Раздел', passenger: 'Пассажир', segment: 'Сегмент', value: 'Условие' };
const CATEGORIES = {0:'Применение тарифа',1:'Категории пассажиров',2:'Дни и время',4:'Ограничения перелётов',5:'Бронирование и выписка',6:'Минимальное пребывание',7:'Максимальное пребывание',8:'Остановки',9:'Пересадки',10:'Комбинации тарифов',12:'Доплаты',14:'Ограничения поездки',15:'Ограничения продажи',16:'Штрафы, возврат и обмен',18:'Передаточные надписи',19:'Детские скидки',23:'Прочие условия',31:'Добровольный обмен',33:'Добровольный возврат'};
const ruleTitle = value => { const title = plainText(value); const match = title.match(/^FR\d+CAT(\d+)$/i); return match ? `${CATEGORIES[Number(match[1])] || 'Условия тарифа'} · категория ${Number(match[1])}` : title; };
const technical = /^(token|selection_token|request_id|session_id|offer_id|status|success|command|context|code|error|messages|type|elapsed|currency|price|amount)$/i;
const plainText = (value) => String(value).replace(/<br\s*\/?\s*>|<\/p\s*>/gi, '\n').replace(/<\/?[a-z][a-z0-9]*(?:\s[^<>]*|\s*)>/gi, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();

// Supplier responses can be plain text, named rule groups, or nested UPT sections.
// Never show transport metadata or serialize raw supplier JSON to the operator.
export function fareRuleSections(value) {
  const sections = [];
  const walk = (node, title = 'Правила тарифа', depth = 0) => {
    if (node == null || depth > 10) return;
    if (typeof node !== 'object') {
      const text = plainText(typeof node === 'boolean' ? (node ? 'Да' : 'Нет') : node);
      if (text) sections.push({ title, text });
      return;
    }
    if (Array.isArray(node)) { node.forEach((item) => walk(item, title, depth + 1)); return; }
    if (node.segment && node.remarks) {
      const segment = node.segment;
      const from = segment.locationBegin?.name || segment.locationBegin?.code;
      const to = segment.locationEnd?.name || segment.locationEnd?.code;
      const date = String(segment.travelDate || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3.$2.$1');
      const route = [[from, to].filter(Boolean).join(' → '), date].filter(Boolean).join(' · ');
      const start = sections.length;
      walk(node.remarks, title, depth + 1);
      sections.slice(start).forEach((section) => { if (route) section.route = route; });
      return;
    }
    const heading = node.title || node.name || node.header;
    const content = node.text ?? node.body ?? node.content ?? node.description;
    if (heading && content != null) { walk(content, ruleTitle(heading), depth + 1); return; }
    Object.entries(node).forEach(([key, item]) => {
      if (technical.test(key)) return;
      const label = LABELS[key.toLowerCase()] || (/^(respond|response|data|result|items|parameters)$/i.test(key) ? title : key.replace(/_/g, ' '));
      walk(item, label, depth + 1);
    });
  };
  walk(value);
  return sections.filter((item, index) => sections.findIndex((other) => other.title === item.title && other.text === item.text && other.route === item.route) === index);
}
