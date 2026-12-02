import { useState } from 'react';
import { PeoplePickerDrawer, UnifiedBindPicker } from '../../clients/index.js';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { proposalTravellers, travellerPeople } from '../model/travellers.js';

export function ProposalPeopleSection({ value = [], onChange, error, companyId, orderId, disabled, contact, payer, onRoleChange }) {
  const [open, setOpen] = useState(false), [role, setRole] = useState(null);
  return <section className="kp-section kp-travellers-section" aria-label="Командируемые">
    <div className="kp-section-title"><h2>Командируемые <span className="tab-count">{value.length}</span></h2><Button variant="secondary" icon="users" iconRight="chevRight" aria-invalid={Boolean(error)} disabled={disabled} onClick={() => setOpen(true)}>{value.length ? 'Изменить состав' : 'Выбрать командируемых'}</Button></div>
    <p className="kp-muted">Выберите конкретных людей. Получатель КП, контактное лицо и плательщик не добавляются в состав автоматически.</p>
    {error && <p className="kp-error" role="alert">{error}</p>}
    {value.length ? <div className="kp-traveller-list">{value.map(person => <div key={person.person_id}><span><strong>{person.name}</strong><small>{person.source?.label || ({ organization:'Сотрудник организации',order:'Участник заказа',person:'Картотека физлиц' })[person.source?.type]}</small></span><Button variant="ghost" size="sm" icon="x" aria-label={`Исключить ${person.name}`} disabled={disabled} onClick={() => onChange(value.filter(row => row.person_id !== person.person_id))} /></div>)}</div> : <p className="kp-field-note">Состав пока не выбран. Для создания КП необходимо выбрать хотя бы одного человека.</p>}
    {onRoleChange && <details className="kp-people-roles"><summary>Контактное лицо и плательщик</summary><div className="kp-form-grid">{[['contact','Контактное лицо',contact],['payer','Плательщик',payer]].map(([key,label,selected]) => <Field key={key} label={label}><Button variant="secondary" size="field" iconRight="chevRight" disabled={disabled} onClick={() => setRole(key)}>{selected?.label || 'Выбрать'}</Button>{selected && <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onRoleChange(key,null)}>Убрать привязку</Button>}</Field>)}</div></details>}
    {open && <PeoplePickerDrawer open title="Выбор командируемых" multiple minSelected={1} maxSelected={500} value={travellerPeople(value)} companyId={companyId} orderId={orderId} allowMixedSources={false} onClose={() => setOpen(false)} onApply={rows => onChange(proposalTravellers(rows))} />}
    {role && <UnifiedBindPicker open title={role === 'contact' ? 'Контактное лицо' : 'Плательщик'} modes={role === 'contact' ? ['person'] : ['person','company']} onClose={() => setRole(null)} onPick={choice => {onRoleChange(role,{ type:choice.mode,id:choice.id,label:choice.label || choice.client || choice.company?.name });setRole(null);}} />}
  </section>;
}
