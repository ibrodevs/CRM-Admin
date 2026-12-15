import { useEffect, useState } from 'react';
import { suppliersApi } from '../api/suppliersApi.js';
import { documentsApi } from '../../documents/api.js';
import { ordersApi } from '../../orders/api.js';
import { toUiOrder } from '../../orders/model.js';
import { useAuth } from '../../../shared/auth/auth-context.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { formatMoney } from '../../../shared/lib/money.js';

export function SupplierWorkspace({ supplierId, onNavigate, onOpenOrder }) {
  const toast = useToast(), { user } = useAuth();
  const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [revision, setRevision] = useState(0), [kind, setKind] = useState('contract');
  const has = code => user?.is_superuser || user?.permissions?.includes(code);
  useEffect(() => {
    const controller = new AbortController(); setError(''); setData(null);
    suppliersApi.workspace(supplierId, controller.signal).then(setData).catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [supplierId, revision]);
  const upload = async event => {
    const file = event.target.files?.[0]; if (!file) return;
    setBusy(true);
    try { await documentsApi.upload(file, { title: file.name, kind, supplier: supplierId, metadata: { supplier_id: supplierId } }); setRevision(n => n + 1); toast('Документ поставщика загружен', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
    finally { setBusy(false); event.target.value = ''; }
  };
  const openOrder = async id => {
    if (!onOpenOrder) return;
    try { onOpenOrder(toUiOrder(await ordersApi.detail(id))); } catch (err) { toast(err.message, 'err'); }
  };
  if (error) return <div role="alert">{error}<Button onClick={() => setRevision(n => n + 1)}>Повторить</Button></div>;
  if (!data) return <p role="status">Загрузка работы с поставщиком…</p>;
  return <div style={{ display: 'grid', gap: 20 }}>
    {data.finance && <section><h3>Взаиморасчёты</h3>{Object.entries(data.finance).length ? <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Валюта</th><th>Начислено</th><th>Оплачено</th><th>Задолженность</th><th>Просрочено</th></tr></thead><tbody>{Object.entries(data.finance).map(([currency, row]) => <tr key={currency}><td>{currency}</td>{['accrued', 'paid', 'debt', 'overdue'].map(key => <td key={key}>{formatMoney(row[key], currency)}</td>)}</tr>)}</tbody></table></div> : <p>Начислений поставщику пока нет</p>}{onNavigate && <Button variant="secondary" onClick={() => onNavigate(`accounting/supplier/${supplierId}`)}>Правила, реестр и акт сверки</Button>}</section>}
    <section><h3>Услуги поставщика · {data.services_count}</h3>{data.services.length ? <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Заказ</th><th>Услуга</th><th>Статус</th>{data.finance && <th>Закупочная стоимость</th>}</tr></thead><tbody>{data.services.map(row => <tr key={row.id}><td>{onOpenOrder ? <Button variant="ghost" onClick={() => openOrder(row.order)}>№ {row.order_number}</Button> : row.order_number}</td><td>{row.title}</td><td>{row.status}</td>{data.finance && <td>{row.supplier_cost != null ? formatMoney(row.supplier_cost, row.currency) : 'Не указана'}</td>}</tr>)}</tbody></table></div> : <p>Связанных услуг нет</p>}{data.services_count > 100 && <p>Показаны последние 100 услуг. Полный реестр доступен в заказах.</p>}</section>
    <section><h3>Документы поставщика</h3><div style={{ display: 'grid', gap: 10 }}>{data.documents.map(doc => <div className="kv-row" key={doc.id}><span>{doc.title} · v{doc.current_version}</span><Button variant="secondary" size="sm" onClick={() => window.open(documentsApi.downloadUrl(doc.id), '_blank', 'noopener')}>Скачать</Button></div>)}</div>{!data.documents.length && <p>Документов нет</p>}{has('documents.upload') && <div style={{ display: 'grid', gap: 12, marginTop: 16, maxWidth: 480 }}><Field label="Вид документа"><Select value={kind} options={[{ value: 'contract', label: 'Договор' }, { value: 'supplier_confirmation', label: 'Подтверждение поставщика' }, { value: 'other', label: 'Прочий документ' }]} onChange={event => setKind(event.target.value)} /></Field><label className="btn btn-secondary">{busy ? 'Загрузка…' : 'Загрузить документ'}<input type="file" hidden disabled={busy} onChange={upload} /></label></div>}</section>
    <section><h3>История работы</h3>{data.history.length ? data.history.map(row => <div key={row.id} style={{ marginBottom: 8 }}>{new Date(row.occurred_at).toLocaleString('ru-RU')} · {row.actor} · {row.action}</div>) : <p>Событий пока нет</p>}</section>
  </div>;
}
