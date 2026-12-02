import { useState } from 'react';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { DateField } from '../../../shared/ui/DateFields.jsx';
import { Icon } from '../../../shared/icons/index.jsx';
import { PeoplePickerDrawer } from '../../clients/index.js';
import { addInsurancePerson } from './insurance-search.js';

export function InsuranceTravellersDrawer({ open, onClose, travellers, onChange, participants = [] }) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const openCatalog = (index = null) => { setTarget(index); setCatalogOpen(true); };
  const update = (index, patch) => onChange(travellers.map((row, i) => i === index ? { ...row, ...patch } : row));
  return <Drawer open={open} title="Застрахованные" width="min(680px,96vw)" className="insurance-travellers-drawer" showDraftNotice={false} onClose={onClose} footer={<Button onClick={onClose}>Готово · {travellers.length} чел.</Button>}>
    <p className="insurance-people-hint">Выберите человека из картотеки или заполните данные вручную. Для расчёта нужна дата рождения каждого застрахованного.</p>
    <div className="insurance-people-actions"><Button variant="secondary" icon="users" onClick={() => openCatalog()}>Из картотеки</Button><Button variant="secondary" icon="plus" onClick={() => { setCatalogOpen(false); onChange([...travellers, { name: '', birth_date: null }]); }}>Ввести вручную</Button></div>
    {catalogOpen && <PeoplePickerDrawer open title={target == null ? 'Выбор застрахованных' : `Заменить застрахованного № ${target + 1}`} participants={participants} multiple={target == null} excludeIds={travellers.filter((_,i)=>i!==target).map(row=>row.person_id).filter(Boolean)} onClose={()=>setCatalogOpen(false)} onApply={rows=>{
      let next=travellers;
      for(const row of rows) next=addInsurancePerson(next,{...row.person,id:row.personId,name:row.name},target);
      onChange(next);
    }} />}
    <div className="flight-fare-section-head"><h4>Застрахованные</h4><span>{travellers.length} чел.</span></div>
    <div className="insurance-selected-people">{travellers.map((person, index) => <section className="insurance-insured-card" key={`${index}:${person.person_id || 'manual'}`} aria-label={`Застрахованный № ${index + 1}`}>
      <header><span>Застрахованный № {index + 1}{person.person_id ? ' · из картотеки' : ''}</span><button type="button" className="insurance-catalog-close" aria-label={`Убрать застрахованного № ${index + 1}`} onClick={() => onChange(travellers.length > 1 ? travellers.filter((_, i) => i !== index) : [{ name: '', birth_date: null }])}><Icon name="x" /></button></header>
      {person.person_id ? <div className="insurance-insured-name"><strong>{person.name || 'Без имени'}</strong><button type="button" className="flight-fare-rules-link" onClick={() => openCatalog(index)}>Заменить</button></div> : <Field label="ФИО"><Input value={person.name || ''} onChange={(event) => update(index, { name: event.target.value })} placeholder="Фамилия Имя Отчество" /></Field>}
      <DateField label="Дата рождения" value={person.birth_date} onChange={(birth_date) => update(index, { birth_date })} minDate={new Date(1900, 0, 1)} maxDate={new Date()} />
      {!person.birth_date && <span className="insurance-birth-missing">Укажите дату рождения для расчёта.</span>}
    </section>)}</div>
    <p className="insurance-people-hint">Уточнения в этой форме сохраняются в запросе на страховку. Карточка человека в картотеке не изменяется.</p>
  </Drawer>;
}
