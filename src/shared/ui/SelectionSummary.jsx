import { currencySymbol } from '../lib/money.js';
export function SelectionSummary({ amount, currency, caption = 'Итого', count, children }) {
  const known=amount!==null && amount!==undefined && amount!=='' && Number.isFinite(Number(amount));
  return <div className="selection-summary"><span>{caption}{count!=null ? ` · услуг: ${count}` : ''}</span><strong>{known ? `${Number(amount).toLocaleString('ru-RU',{maximumFractionDigits:2})} ${currencySymbol(currency)}` : 'Цена уточняется'}</strong>{children&&<small>{children}</small>}</div>;
}
