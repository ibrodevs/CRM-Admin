import { useEffect, useState } from 'react';
import { Button } from '../../../shared/ui/Button.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { workforceApi } from '../api/workforceApi.js';

const labels = { orders: 'Незавершённые заказы', tasks: 'Открытые задачи', services: 'Услуги в работе', sla: 'Действующие сроки SLA' };

export function ShiftCloseDrawer({ open, shiftId, onClose, onClosed }) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recipient, setRecipient] = useState('');
  const [comment, setComment] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!open || !shiftId) return;
    let cancelled = false;
    setLoading(true); setPreview(null); setError('');
    workforceApi.previewClose(shiftId).then(data => { if (!cancelled) setPreview(data); })
      .catch(err => { if (!cancelled) setError(err.message || 'Не удалось загрузить незавершённую работу'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, shiftId, revision]);
  useEffect(() => { if (open) { setRecipient(''); setComment(''); } }, [open, shiftId]);
  const counts = preview?.report?.pending?.counts || {};
  const pending = Object.values(counts).some(value => value > 0);
  const candidates = preview?.handover_candidates || [];
  const close = async () => {
    if (busy || loading || !preview || (pending && (!recipient || !comment.trim()))) return;
    setBusy(true); setError('');
    try {
      const saved = await workforceApi.closeShift(shiftId, recipient ? { handover_to: recipient, handover_comment: comment.trim() } : {});
      onClosed(saved);
    } catch (err) {
      setError(err.message || 'Не удалось закрыть смену');
      // The server rechecks work at close time; refresh after work arrived since preview.
      if (err.code === 'SHIFT_HANDOVER_REQUIRED') setRevision(value => value + 1);
    } finally { setBusy(false); }
  };
  return <Drawer open={open} onClose={busy ? () => {} : onClose} title="Закрытие смены" sub="Передача незавершённой работы" width="min(680px,96vw)"
    footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Отмена</Button><Button variant="danger" icon="clock" onClick={close} disabled={busy || loading || !preview || (pending && (!recipient || !comment.trim()))}>{busy ? 'Закрываем…' : 'Закрыть смену'}</Button></>}>
    {loading && <p role="status">Проверяем незавершённую работу…</p>}
    {error && <div role="alert" className="err-text">{error}</div>}
    {!loading && !preview && <Button variant="secondary" onClick={() => setRevision(value => value + 1)}>Повторить загрузку</Button>}
    {preview && <>
      <div className="kv" style={{ marginBottom: 20 }}>{Object.entries(labels).map(([key, label]) => <div className="kv-row" key={key}><span className="k">{label}</span><span className="v">{counts[key] || 0}</span></div>)}</div>
      {pending ? <>
        <p>Передайте работу сотруднику, который продолжит обработку. Сроки бронирований сохранятся, передача запишется в историю.</p>
        <Field label="Передать сотруднику" required><Select disabled={busy} value={recipient} onChange={event => setRecipient(event.target.value)} placeholder="Выберите сотрудника" options={candidates.map(row => ({ value: row.id, label: row.name }))} /></Field>
        {!candidates.length && <p role="alert">Нет доступных сотрудников для передачи. Руководителю нужно назначить активного сотрудника с правом работы с заказами.</p>}
        <Field label="Комментарий для передачи" required><textarea className="input" rows={3} disabled={busy} value={comment} onChange={event => setComment(event.target.value)} maxLength={4000} placeholder="Что нужно продолжить и на что обратить внимание" /></Field>
        {preview.report.pending.services?.length > 0 && <div style={{ marginTop: 16 }}><b>Услуги и сроки</b>{preview.report.pending.services.map(row => <p key={row.id}>{row.title}{row.deadline ? ` · ${new Date(row.deadline).toLocaleString('ru-RU')}` : ''}</p>)}</div>}
      </> : <p>Незавершённой работы нет. Можно закрыть смену.</p>}
    </>}
  </Drawer>;
}
