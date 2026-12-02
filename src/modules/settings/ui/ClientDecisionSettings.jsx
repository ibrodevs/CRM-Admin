import { useEffect, useState } from 'react';
import { apiPath, apiRequest } from '../../../shared/api/client.js';
import { get } from '../../../shared/api/operations.js';
import { useWorkspace } from '../../../shared/workspace/context.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Select } from '../../../shared/ui/Select.jsx';

export function OrderWorkflowSettings({ onClose }) {
  const workspace = useWorkspace();
  const [config, setConfig] = useState(null);
  const [selected, setSelected] = useState('new');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const controller = new AbortController(); get('order-workflow/', controller.signal).then(setConfig).catch(e => { if (e.name !== 'AbortError') setError(e.message); }); return () => controller.abort(); }, []);
  const updateStatus = (code, change) => setConfig(c => ({ ...c, statuses: c.statuses.map(s => s.code === code ? { ...s, ...change } : s) }));
  const save = async () => {
    setBusy(true); setError('');
    try { setConfig(await apiRequest(apiPath('order-workflow/'), { method: 'PUT', body: config })); await workspace.reload(); onClose(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const source = config?.statuses.find(s => s.code === selected);
  return <Drawer open title="Статусы и переходы заказов" onClose={busy ? () => {} : onClose} footer={<Button disabled={!config || busy} onClick={save}>Сохранить настройки</Button>}>
    <p className="hint">Системные статусы нельзя удалять. Для защищённых статусов фиксированы переходы и сохраняются проверки оплаты, завершения и отмены.</p>
    {error && <p role="alert">{error}</p>}
    {!config && !error && <p role="status">Загрузка…</p>}
    {config && <>
      {config.statuses.map(s => <div key={s.code} className="card card-pad" style={{ marginBottom: 12 }}>
        <Field label={`Название статуса: ${s.name}`}><Input value={s.name} maxLength={80} disabled={busy} onChange={e => updateStatus(s.code, { name: e.target.value })} /></Field>
        <Field label={`Цвет: ${s.name}`}><Input type="color" value={s.color} disabled={busy} onChange={e => updateStatus(s.code, { color: e.target.value })} /></Field>
        <span className="hint">{s.protected ? 'Защищённый системный' : s.system ? 'Системный' : 'Собственный'}</span>
        {!s.system && <Button variant="ghost" disabled={busy} onClick={() => { setConfig(c => ({ ...c, statuses: c.statuses.filter(row => row.code !== s.code), transitions: Object.fromEntries(Object.entries(c.transitions).filter(([code]) => code !== s.code).map(([code, targets]) => [code, targets.filter(t => t !== s.code)])) })); if (selected === s.code) setSelected('new'); }}>Удалить статус</Button>}
      </div>)}
      <Button variant="secondary" disabled={busy || config.statuses.length >= 100} onClick={() => { const code = `custom_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`; setConfig(c => ({ ...c, statuses: [...c.statuses, { code, name: `Новый статус ${c.statuses.length + 1}`, color: '#2563eb' }], transitions: { ...c.transitions, [code]: [] } })); }}>Добавить статус</Button>
      <h3>Допустимые переходы</h3>
      <Field label="Из статуса"><Select value={selected} onChange={e => setSelected(e.target.value)} options={config.statuses.map(s => ({ value: s.code, label: s.name }))} /></Field>
      {source?.protected && <p className="hint">Переходы этого статуса защищены.</p>}
      {config.statuses.filter(s => s.code !== selected).map(s => <label key={s.code} style={{ display: 'flex', gap: 8, margin: '10px 0' }}><Checkbox aria-label={`Разрешить переход в ${s.name}`} on={config.transitions[selected]?.includes(s.code)} disabled={busy || source?.protected} onChange={on => setConfig(c => ({ ...c, transitions: { ...c.transitions, [selected]: on ? [...c.transitions[selected], s.code] : c.transitions[selected].filter(t => t !== s.code) } }))} />{s.name}</label>)}
    </>}
  </Drawer>;
}

export function OrderAccessSettings({ users, onSaved, onClose }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const save = async (user, scope) => {
    setBusy(user.id); setError('');
    try { await apiRequest(apiPath(`users/${user.id}/order-visibility/`), { method: 'PUT', body: { order_visibility: scope } }); onSaved(); }
    catch (e) { setError(e.message); } finally { setBusy(null); }
  };
  return <Drawer open title="Область доступа к заказам" onClose={busy ? () => {} : onClose}>
    <p className="hint">По умолчанию оператор видит созданные им и назначенные ему заказы. Расширение до отдела использует согласованное подразделение оргструктуры. Администраторы, менеджеры и бухгалтеры сохраняют доступ своей роли.</p>
    {error && <p role="alert">{error}</p>}
    {users.map(user => <Field key={user.id} label={user.full_name || user.email}><Select value={user.order_visibility || 'own'} disabled={!!busy} onChange={e => save(user, e.target.value)} options={[{ value: 'own', label: 'Свои и назначенные' }, { value: 'department', label: 'Отдел' }, { value: 'tenant', label: 'Вся организация' }]} /></Field>)}
  </Drawer>;
}
