import { useState } from 'react';
import { communicationsApi } from '../api/communicationsApi.js';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';

export function ThreadTransferDrawer({ threadId, users, onClose, onTransferred }) {
  const toast = useToast();
  const [error, setError] = useState('');
  const [assignee, setAssignee] = useState(''), [reason, setReason] = useState(''), [busy, setBusy] = useState(false);
  const transfer = async () => {
    setBusy(true); setError('');
    try { onTransferred(await communicationsApi.transfer(threadId, { assignee, reason: reason.trim() })); toast('Диалог передан сотруднику. История сохранена.', 'ok'); }
    catch (err) { setError(err.message || 'Не удалось передать диалог'); toast(err.message || 'Не удалось передать диалог', 'err'); }
    finally { setBusy(false); }
  };
  return <Drawer open title="Передача диалога" onClose={busy ? () => {} : onClose} footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Отмена</Button><Button disabled={busy || !assignee || !reason.trim()} onClick={transfer}>{busy ? 'Передаём…' : 'Передать диалог'}</Button></>}>
    {error && <div role="alert" className="err-text">{error}</div>}
    <div style={{ display: 'grid', gap: 16 }}><Field label="Новый ответственный" required><Select value={assignee} disabled={busy} placeholder="Выберите сотрудника" options={users.map(user => ({ value: user.id, label: user.name || user.full_name || user.email }))} onChange={event => setAssignee(event.target.value)} /></Field><Field label="Комментарий для передачи" required><textarea className="input" rows={4} maxLength={4000} disabled={busy} value={reason} onChange={event => setReason(event.target.value)} /></Field></div>
  </Drawer>;
}
