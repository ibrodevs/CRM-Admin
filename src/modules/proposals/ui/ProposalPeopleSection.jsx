import { useState } from 'react';
import { PeoplePickerDrawer, UnifiedBindPicker } from '../../clients/index.js';
import { Button } from '../../../shared/ui/Button.jsx';
import { proposalTravellers, travellerPeople } from '../model/travellers.js';

export function ProposalPeopleSection({ value = [], onChange, error, companyId, orderId, disabled, contact, payer, onRoleChange, deferred = false, onDeferredChange }) {
  const [open, setOpen] = useState(false), [role, setRole] = useState(null);
  return <section className="kp-section kp-travellers-section" aria-label="Командируемые">
    <div className="kp-section-title"><h2>Командируемые <span className="tab-count">{value.length}</span></h2><Button variant="secondary" icon="users" iconRight="chevRight" aria-invalid={Boolean(error)} disabled={disabled} onClick={() => setOpen(true)}>{value.length ? 'Изменить состав' : 'Выбрать командируемых'}</Button></div>
    <p className="kp-muted">Выберите конкретных людей. Получатель КП, контактное лицо и плательщик не добавляются в состав автоматически.</p>
    {onDeferredChange && !value.length && <label className="kp-defer-travellers"><input type="checkbox" checked={deferred} disabled={disabled} onChange={event => onDeferredChange(event.target.checked)} />Добавить командируемых позже</label>}
    {error && <p className="kp-error" role="alert">{error}</p>}
    {value.length ? <div className="kp-traveller-list">{value.map(person => <div key={person.person_id}><span><strong>{person.name}</strong><small>{person.source?.label || ({ organization:'Сотрудник организации',order:'Участник заказа',person:'Картотека физлиц' })[person.source?.type]}</small></span><Button variant="ghost" size="sm" icon="x" aria-label={`Исключить ${person.name}`} disabled={disabled} onClick={() => onChange(value.filter(row => row.person_id !== person.person_id))} /></div>)}</div> : <p className="kp-field-note">Состав пока не выбран. Можно сохранить черновик и добавить людей позже; перед подбором услуг и отправкой КП клиенту выберите командируемых.</p>}
    {onRoleChange && <details className="kp-people-roles">
      <summary>Контактное лицо и плательщик</summary>
      <div className="kp-role-fields">
        {[['contact', 'Контактное лицо', contact], ['payer', 'Плательщик', payer]].map(([key, label, selected]) => <div key={key} className="field">
          <div className="field-heading">
            <span className="label">{label}</span>
            <Button type="button" className="kp-role-select" variant="secondary" size="field" iconRight="chevRight" disabled={disabled}
              aria-label={`${label}: ${selected?.label || 'выбрать'}`} title={selected?.label || label} onClick={() => setRole(key)}>
              <span className="kp-role-value">{selected?.label || 'Выбрать'}</span>
            </Button>
          </div>
          {selected && <Button type="button" className="kp-role-clear" variant="ghost" size="sm" disabled={disabled} aria-label={`Убрать привязку: ${label.toLocaleLowerCase('ru')}`} onClick={() => onRoleChange(key, null)}>Убрать привязку</Button>}
        </div>)}
      </div>
    </details>}
    {open && <PeoplePickerDrawer open title="Выбор командируемых" multiple minSelected={0} maxSelected={500} value={travellerPeople(value)} companyId={companyId} fixedCompanyId={companyId} orderId={orderId} allowMixedSources={false} onClose={() => setOpen(false)} onApply={rows => onChange(proposalTravellers(rows))} />}
    {role && <UnifiedBindPicker open title={role === 'contact' ? 'Контактное лицо' : 'Плательщик'} modes={role === 'contact' ? ['person'] : ['person','company']} onClose={() => setRole(null)} onPick={choice => {onRoleChange(role,{ type:choice.mode,id:choice.id,label:choice.label || choice.client || choice.company?.name });setRole(null);}} />}
  </section>;
}
