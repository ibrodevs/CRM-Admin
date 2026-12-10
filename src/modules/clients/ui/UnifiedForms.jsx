import { EntityPicker } from './EntityPicker.jsx';
import { PeoplePickerDrawer } from './PeoplePickerDrawer.jsx';
import { CountryField } from '../../../shared/ui/CountryField.jsx';
import { LoyaltyProgramField } from '../../../shared/ui/LoyaltyProgramField.jsx';
import { COUNTRY_OPTIONS, countryName } from '../../../shared/lib/countries.js';
import { useDraftState, useDraftControls } from '../../../shared/drafts/Drafts.jsx';
import { clientsApi } from '../api/clientsApi.js';
import { useState, useEffect, useRef } from 'react';
import { Icon } from '../../../shared/icons/index.jsx';
import { Avatar } from '../../../shared/ui/Avatar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Drawer, ConfirmDialog } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { Toggle } from '../../../shared/ui/Toggle.jsx';
import { fmtDate } from '../../../shared/ui/DateFields.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { CLIENTS, CLIENT_STATUS, ORDERS } from '../../../legacy/data/index.jsx';
import { PanelSub } from '../../locations/index.js';
import { UF_MONTHS, UF_DAYS, ufParseDate, ufDateString, ufDateIso, ufDateFromIso, UFDateField } from '../../../shared/ui/UnifiedDateField.jsx';

const UF_DOC_TYPES = ['Загранпаспорт', 'Общегражданский паспорт', 'ID-карта', 'Свидетельство о рождении', 'Вид на жительство', 'Виза'];

const UF_CITIZENSHIP = COUNTRY_OPTIONS.map((country) => country.label);

const UF_PAX_ROLES = ['Взрослый', 'Ребёнок', 'Младенец'];

const UF_GENDER = ['Мужской', 'Женский'];

const UF_CLIENT_STATUSES = (typeof CLIENT_STATUS !== 'undefined') ? Object.keys(CLIENT_STATUS) : ['Новый', 'Активный', 'VIP', 'Неактивный'];

function ufBlankPerson(kind) {
  return {
    kind: kind || 'person',
    lastName: '', firstName: '', middleName: '',
    dob: '', gender: '', citizenship: 'Кыргызстан',
    role: 'Взрослый',
    docType: 'Загранпаспорт', docNo: '', docExpiry: '',
    phone: '', phone2: '', email: '', city: 'Бишкек',
    status: 'Новый', category: 'Физлицо',
    dept: '', position: '', inPolicy: true,
    comment: '',
    documents: [], loyaltyCards: [], travelPreferences:{},
  };
}

function ufSplitName(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  return { lastName: parts[0] || '', firstName: parts[1] || '', middleName: parts.slice(2).join(' ') || '' };
}

function ufFullName(p) {
  if (!p) return '';
  const n = [p.lastName, p.firstName, p.middleName].filter(Boolean).join(' ').trim();
  return n || p.name || '';
}

function ufFromClient(c, kind) {
  if (!c) return ufBlankPerson(kind);
  const nm = ufSplitName(c.name);
  return {
    ...ufBlankPerson(kind || (c.type === 'Организация' ? 'employee' : 'person')),
    ...nm,
    id: c.id,
    personId: c.personId || c.person || c.personSource?.id || c.source?.person,
    latLast: c.latLast || c.source?.latin_surname || c.personSource?.latin_surname || '',
    latFirst: c.latFirst || c.source?.latin_given_name || c.personSource?.latin_given_name || '',
    latMiddle: c.latMiddle || c.source?.latin_middle_name || c.personSource?.latin_middle_name || '',
    dob: c.dob && c.dob !== '—' ? c.dob : '',
    citizenship: countryName(c.citizenship || c.personSource?.citizenship || c.source?.citizenship) || c.citizenship || c.personSource?.citizenship || c.source?.citizenship || '',
    gender: ({ male: 'Мужской', female: 'Женский' })[c.source?.gender || c.personSource?.gender] || c.gender || 'Не указан',
    comment: c.source?.notes || c.personSource?.notes || c.comment || '',
    docType: c.docType || 'Загранпаспорт',
    docNo: c.docNo || ((c.doc && c.doc !== '—') ? c.doc : ''),
    phone: c.phone === '—' ? '' : c.phone || '', phone2: c.phone2 || '', email: c.email === '—' ? '' : c.email || '',
    city: c.city === '—' ? '' : c.city || '',
    status: c.status || 'Новый',
    category: c.type || 'Физлицо',
    role: c.role || 'Взрослый',
    position: c.position || '', dept: c.dept || '',
    travelPreferences:c.travelPreferences || c.source?.travel_preferences || c.personSource?.travel_preferences || {},
    documents: c.documents || [], loyaltyCards: c.loyaltyCards || [],
  };
}

function ufToClient(p) {
  return {
    // Идентификатор выдаёт backend: сгенерированный локально не совпал бы
    // с сохранённой записью и ломал бы последующие запросы по этому клиенту.
    id: p.id || '',
    name: ufFullName(p),
    type: p.kind === 'employee' ? 'Сотрудник' : (p.category || 'Физлицо'),
    role: p.role,
    status: p.status,
    phone: p.phone || '—', phone2: p.phone2 || '', email: p.email || '',
    city: p.city || '—',
    doc: p.docNo || '—',
    docType: p.docType, docNo: p.docNo, docExpiry: p.docExpiry,
    citizenship: p.citizenship,
    dob: p.dob || '—',
    position: p.position, dept: p.dept, inPolicy: p.inPolicy,
    documents: p.documents || [],
    comment: p.comment || '',
  };
}

function ufValidatePerson(p) {
  const er = {};
  if (!String(p.lastName || '').trim()) er.lastName = 'Укажите фамилию';
  if (!String(p.firstName || '').trim()) er.firstName = 'Укажите имя';
  if (p.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) er.email = 'Некорректный e-mail';
  if (p.kind === 'employee' && !p.position.trim()) er.position = 'Укажите должность';
  return er;
}

// ——— Заполнение карточки по документу ————————————————————————————————————
// OCR — равноправная альтернатива ручному вводу, поэтому блок стоит в начале
// анкеты: оператор либо загружает скан и проверяет подставленные поля, либо
// заполняет карточку руками. Backend ничего не сохраняет — только распознаёт.

const UF_INTAKE_DOC_LABELS = {
  foreign_passport: 'Загранпаспорт',
  national_passport: 'Общегражданский паспорт',
  id_card: 'ID-карта',
  birth_certificate: 'Свидетельство о рождении',
  visa: 'Виза',
};

// Refresh server records without discarding edits restored from a form draft.
function ufMergePersonRecords(stored, local = []) {
  const drafts = new Map(local.filter(row => row.id && row._changed).map(row => [String(row.id), row]));
  return [...stored.map(row => drafts.get(String(row.id)) || row), ...local.filter(row => !row.id || (row._changed && !stored.some(saved => String(saved.id) === String(row.id))))];
}

function ufDateFromRecognized(value) {
  const iso = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : '';
}

// Распознанные поля → карточка физлица. Заполняются только пустые поля:
// уже введённое оператором не затирается.
function ufApplyRecognizedFields(person, fields = {}) {
  const next = { ...person };
  const fill = (key, value) => {
    if (!value) return;
    if (String(next[key] || '').trim()) return;
    next[key] = value;
  };
  fill('lastName', fields.surname);
  fill('firstName', fields.given_name);
  fill('middleName', fields.middle_name);
  fill('dob', ufDateFromRecognized(fields.birth_date));
  fill('gender', fields.sex);
  fill('docNo', fields.number);
  fill('docExpiry', ufDateFromRecognized(fields.expiry_date));
  const docLabel = fields.document_label || UF_INTAKE_DOC_LABELS[fields.document_kind];
  if (docLabel && UF_DOC_TYPES.includes(docLabel)) next.docType = docLabel;
  if (!next.citizenship && countryName(fields.citizenship)) next.citizenship = countryName(fields.citizenship);
  fill('latLast',fields.latin_surname);fill('latFirst',fields.latin_given_name);fill('latMiddle',fields.latin_middle_name);
  const documentRow = {
    docType: next.docType,
    citizenship: countryName(fields.citizenship) || next.citizenship,
    docNo: fields.number || next.docNo || '',
    docExpiry: ufDateFromRecognized(fields.expiry_date),
    latLast: fields.latin_surname || '',
    latFirst: fields.latin_given_name || '',
    latMiddle: fields.latin_middle_name || '',
    dob: ufDateFromRecognized(fields.birth_date),
    ownerName: [next.lastName, next.firstName, next.middleName].filter(Boolean).join(' '),
    phone: '', phone2: '', comment: '', file: fields.file_name || '',
    recognized: true,
  };
  if (documentRow.docNo) {
    const already = (next.documents || []).some((row) => String(row.docNo || '').replace(/\s+/g, '').toUpperCase()
      === String(documentRow.docNo).replace(/\s+/g, '').toUpperCase());
    if (!already) next.documents = [...(next.documents || []), documentRow];
  }
  return next;
}

const UF_INTAKE_STATUS_TEXT = {
  recognized: 'Документ распознан по машиночитаемой зоне. Проверьте подставленные поля.',
  partial: 'Распознана часть данных — машиночитаемая зона не прочиталась. Проверьте и дополните поля.',
  manual_required: 'Не удалось распознать документ. Заполните карточку вручную или загрузите более чёткий скан.',
};

function UnifiedPersonIntake({ mode, onMode, onApply, disabled }) {
  const toast = useToast();
  const fileRef = useRef(null), cameraRef=useRef(null);
  const recognizing=useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState('');

  const recognize = async (file) => {
    if (!file || disabled || recognizing.current) return;
    recognizing.current=true;
    setBusy(true);
    setFileName(file.name);
    try {
      const recognized = await clientsApi.recognizePersonDocument(file);
      setResult(recognized);
      if (recognized.status === 'manual_required') {
        toast('Документ не распознан — заполните карточку вручную', 'warn');
        return;
      }
      onApply(recognized.fields || {}, { ...recognized, file_name: file.name });
      toast(recognized.status === 'recognized' ? 'Документ распознан, поля заполнены' : 'Распознана часть данных — проверьте поля', recognized.status === 'recognized' ? 'ok' : 'info');
    } catch (error) {
      setResult({ status: 'manual_required', fields: {} });
      toast(error.message || 'Не удалось распознать документ', 'err');
    } finally {
      recognizing.current=false;setBusy(false);
    }
  };

  const pick = () => { if (!busy) fileRef.current?.click(); };
  const drop = (event) => {
    event.preventDefault();
    if (disabled) return;
    recognize(event.dataTransfer?.files?.[0]);
  };

  return (
    <section className="uf-intake" aria-label="Способ заполнения карточки" onPaste={event=>{const file=[...(event.clipboardData?.items || [])].find(item=>item.type.startsWith('image/'))?.getAsFile();if(file){event.preventDefault();recognize(file);}}}>
      <div className="uf-seg uf-intake-seg">
        <button type="button" className={mode === 'ocr' ? 'on' : ''} onClick={() => onMode('ocr')}>
          <Icon name="zap" />Заполнить по документу
        </button>
        <button type="button" className={mode === 'manual' ? 'on' : ''} onClick={() => onMode('manual')}>
          <Icon name="edit" />Заполнить вручную
        </button>
      </div>
      {mode === 'ocr' ? (
        <>
          <div className="uf-drop" onClick={pick} onDragOver={(event) => event.preventDefault()} onDrop={drop}>
            <Icon name={busy ? 'loader' : 'idcard'} style={{ width: 28, height: 28, color: 'var(--muted-2)' }} />
            <div className="uf-drop-t">{busy ? 'Распознаём документ…' : (fileName || 'Перетащите скан паспорта или ID-карты')}</div>
            <div style={{ margin: '10px 0' }}>
              <Button variant="secondary" size="sm" disabled={busy || disabled}
                onClick={(event) => { event.stopPropagation(); pick(); }}>Выбрать файл</Button><Button variant="ghost" size="sm" disabled={busy || disabled} onClick={event=>{event.stopPropagation();cameraRef.current?.click();}}>Сделать фото</Button>
            </div>
            <div className="uf-drop-s">JPG, PNG, PDF · до 25 МБ · можно вставить изображение из буфера</div>
          </div>
          <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,application/pdf"
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; recognize(file); }} />
          <input ref={cameraRef} type="file" hidden accept="image/*" capture="environment" onChange={event=>{const file=event.target.files?.[0];event.target.value='';recognize(file);}} />
          {result && (
            <div className={'uf-ocr-ok' + (result.status === 'recognized' ? '' : ' is-partial')}>
              <Icon name={result.status === 'recognized' ? 'checkCircle' : 'alertCircle'}
                style={{ width: 18, height: 18, color: result.status === 'recognized' ? 'var(--green)' : 'var(--amber)', flex: '0 0 18px', marginTop: 1 }} />
              <span>
                {UF_INTAKE_STATUS_TEXT[result.status] || UF_INTAKE_STATUS_TEXT.manual_required}
                {result.confidence ? ` Точность распознавания: ${result.confidence}%.` : ''}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="uf-intake-manual">
          <Icon name="edit" />
          <span>Заполняете карточку сами. Скан документа можно загрузить в любой момент — переключитесь на «Заполнить по документу», данные подставятся в пустые поля.</span>
        </div>
      )}
    </section>
  );
}

function PersonFormSection({title,children,defaultOpen=false,hasError=false}) {
  const ref=useRef(null);
  useEffect(()=>{if(hasError && ref.current)ref.current.open=true;},[hasError]);
  return <details className="uf-person-section" ref={ref} open={defaultOpen}><summary>{title}</summary><div>{children}</div></details>;
}

function UnifiedPersonFields({ value, onChange, errors = {}, departments = [], showRole = false, showStatus = true, showDocuments = false, onManageDocs, onEditDoc, intake = null, compact = false, showLatin = false, latinRequired = false, showLoyalty = false, bookingDocumentRequired = false }) {
  const p = value;
  const set = (k, v) => onChange({ ...p, [k]: v,ocrReview:(p.ocrReview || []).filter(key=>key!==k) });
  const review=key=>p.ocrReview?.includes(key)?'Проверьте распознанное значение':undefined;
  const isEmp = p.kind === 'employee';
  return (
    <>
      {intake}
      <PersonFormSection title="Основные данные" defaultOpen hasError={Object.keys(errors).length>0}><div className="uf-person-section-head"><PanelSub style={{ marginTop: 0 }}>Личные данные</PanelSub>{showLatin && <Button variant="secondary" size="sm" title="Заполним пустые поля. Проверьте написание по документу гостя." onClick={() => onChange({ ...p, latLast: p.latLast || translit(p.lastName), latFirst: p.latFirst || translit(p.firstName), latMiddle: p.latMiddle || translit(p.middleName) })}>Заполнить латиницу</Button>}</div>
      <div className="form-grid">
        <Field label="Фамилия" hint={review('lastName')} required error={errors.lastName || errors.name}><Input value={p.lastName} onChange={(e) => set('lastName', e.target.value)} placeholder="Иванов" error={errors.lastName || errors.name} /></Field>
        <Field label="Имя" hint={review('firstName')} required error={errors.firstName}><Input value={p.firstName} onChange={(e) => set('firstName', e.target.value)} placeholder="Иван" error={errors.firstName} /></Field>
        <Field label="Отчество"><Input value={p.middleName} onChange={(e) => set('middleName', e.target.value)} placeholder="Иванович" /></Field>
        {showLatin && <>
          <Field label="Фамилия латиницей" required={latinRequired} error={errors.latLast}><Input value={p.latLast || ''} onChange={(e) => set('latLast', e.target.value)} placeholder="IVANOV" /></Field>
          <Field label="Имя латиницей" required={latinRequired} error={errors.latFirst}><Input value={p.latFirst || ''} onChange={(e) => set('latFirst', e.target.value)} placeholder="IVAN" /></Field>
        </>}
        <UFDateField inline label="Дата рождения" hint={review('dob')} required={compact} error={errors.dob} value={p.dob || null} onChange={(v) => set('dob', v)} placeholder="дд.мм.гггг" />
        <Field label="Пол" hint={review('gender')} required={compact} error={errors.gender}><Select placeholder="Не указан" options={UF_GENDER} value={p.gender} onChange={(e) => set('gender', e.target.value)} /></Field>
        <Field label="Гражданство" hint={review('citizenship')} required={compact} error={errors.citizenship}><CountryField inline valueFormat="name" placeholder="Выберите гражданство" title="Гражданство" value={p.citizenship} error={errors.citizenship} onChange={(value) => set('citizenship', value)} /></Field>
        {showRole && <Field label="Категория в поездке"><Select options={UF_PAX_ROLES} value={p.role} onChange={(e) => set('role', e.target.value)} /></Field>}
      </div>

      </PersonFormSection>
      {isEmp && (
        <>
          <PersonFormSection title="Организация и подразделение" defaultOpen><PanelSub>Место в компании</PanelSub>
          <div className="form-grid">
            <Field label="Подразделение">
              <Select placeholder={departments.length ? 'Выберите подразделение' : '— нет подразделений'}
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
                value={p.dept} onChange={(e) => set('dept', e.target.value)} />
            </Field>
            <Field label="Должность" required error={errors.position}><Input value={p.position} onChange={(e) => set('position', e.target.value)} placeholder="Менеджер по продажам" error={errors.position} /></Field>
          </div>
          <label className="uf-toggle-row">
            <div style={{ flex: 1 }}>
              <div className="uf-toggle-t">Учитывать в тревел-политике</div>
              <div className="uf-toggle-s">Сотрудник подчиняется правилам подбора и лимитам компании</div>
            </div>
            <Toggle on={p.inPolicy} onChange={(v) => set('inPolicy', v)} />
          </label></PersonFormSection>
        </>
      )}

      {(!compact || bookingDocumentRequired) && <>
      <PersonFormSection title="Документы" hasError={!!errors.docNo}><PanelSub>Основной документ</PanelSub>
      <div className="form-grid">
        <Field label="Тип документа"><Select options={UF_DOC_TYPES} value={p.docType} onChange={(e) => set('docType', e.target.value)} /></Field>
        <Field label="Номер документа" required={bookingDocumentRequired} error={errors.docNo}><Input value={p.docNo} onChange={(e) => set('docNo', e.target.value)} placeholder="AC 1234567" leadIcon="idcard" /></Field>
        <UFDateField inline label="Срок действия" error={errors.docExpiry} value={p.docExpiry || null} onChange={(v) => set('docExpiry', v)} placeholder="дд.мм.гггг" />
      </div>

      </PersonFormSection></>}
      {!compact && <>
      <PersonFormSection title="Контактные данные" hasError={!!errors.email}><PanelSub>Контакты</PanelSub>
      <div className="form-grid">
        <Field label="Основной телефон"><Input value={p.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+996 (___) __-__-__" leadIcon="phone" /></Field>
        <Field label="Дополнительный телефон"><Input value={p.phone2} onChange={(e) => set('phone2', e.target.value)} placeholder="+996 (___) __-__-__" leadIcon="phone" /></Field>
        <Field label="E-mail" error={errors.email}><Input value={p.email} onChange={(e) => set('email', e.target.value)} placeholder="mail@example.com" leadIcon="mail" error={errors.email} /></Field>
        <Field label="Город"><Input value={p.city} onChange={(e) => set('city', e.target.value)} placeholder="Бишкек" /></Field>
        {showStatus && !isEmp && <Field label="Статус клиента"><Select options={UF_CLIENT_STATUSES} value={p.status} onChange={(e) => set('status', e.target.value)} /></Field>}
      </div>

      </PersonFormSection>
      {showDocuments && (
        <>
          <PersonFormSection title={`Документы пассажира · ${(p.documents || []).filter(doc=>doc.status!=='archived').length}`}><PanelSub>Документы персоны</PanelSub>
          <div className="uf-doclist">
            {(p.documents || []).length === 0 && <div className="uf-doclist-empty">Документов пока нет</div>}
            {(p.documents || []).map((doc, i) => doc.status==='archived'?null:(
              <div key={i} className="uf-doc-row">
                <span className="uf-doc-ic"><Icon name="idcard" /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="uf-doc-t">{doc.docType || 'Документ'} · {doc.docNo || '—'}</div>
                  <div className="uf-doc-s">{doc.citizenship || '—'}{doc.docExpiry ? ' · до ' + doc.docExpiry : ''}</div>
                </div>
                <Button variant="ghost" size="sm" icon="edit" aria-label={`Изменить документ ${doc.docType}`} onClick={()=>onEditDoc?.(doc,i)} /><button type="button" className="btn btn-ghost btn-icon btn-sm" title={doc.id ? "В архив" : "Убрать документ"}
                  onClick={() => set('documents', doc.id ? p.documents.map((item,x)=>x===i?{...item,status:'archived',_changed:true}:item) : p.documents.filter((_, x) => x !== i))}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
          <button type="button" className="oce-add" onClick={onManageDocs}><Icon name="plus" style={{ width: 16, height: 16 }} />Добавить документ</button></PersonFormSection>
        </>
      )}

      {showLoyalty && <PersonFormSection title={`Бонусные программы · ${(p.loyaltyCards || []).filter(card=>card.status!=='archived').length}`}><PanelSub>Бонусные карты</PanelSub><div className="uf-doclist">{(p.loyaltyCards || []).map((card,index) => card.status==='archived'?null:<div className="form-grid" key={card.id || index}><Field label="Программа"><LoyaltyProgramField value={card.provider || ''} programType={card.program_type || 'airline'} onChange={program => set('loyaltyCards',p.loyaltyCards.map((row,i)=>i===index?{...row,provider:program.name,program_type:program.program_type,_changed:true}:row))} /></Field><Field label="Номер карты"><Input value={card.number || ''} maxLength={64} onChange={e => set('loyaltyCards',p.loyaltyCards.map((row,i)=>i===index?{...row,number:e.target.value,_changed:true}:row))} /></Field><Field label="Уровень"><Input value={card.metadata?.level || ''} onChange={e=>set('loyaltyCards',p.loyaltyCards.map((row,i)=>i===index?{...row,_changed:true,metadata:{...row.metadata,level:e.target.value}}:row))} /></Field><Button variant="secondary" size="sm" onClick={() => set('loyaltyCards',card.id?p.loyaltyCards.map((row,i)=>i===index?{...row,status:'archived',_changed:true}:row):p.loyaltyCards.filter((_,i)=>i!==index))}>{card.id?'В архив':'Убрать из формы'}</Button></div>)}<Button variant="secondary" size="sm" icon="plus" onClick={() => set('loyaltyCards',[...(p.loyaltyCards || []),{provider:'',number:'',program_type:'airline'}])}>Добавить бонусную карту</Button></div></PersonFormSection>}
      <PersonFormSection title="Travel-предпочтения"><p className="people-picker-hint">Пожелания учитываются при подборе, но не заменяют ограничения компании.</p><div className="form-grid">{[['airlines','Авиакомпании'],['seat','Место: окно / проход'],['baggage','Багаж'],['meal','Питание'],['cabin','Класс обслуживания'],['hotels','Отели'],['rail','ЖД'],['notes','Дополнительные пожелания']].map(([key,label])=><Field key={key} label={label}><Input maxLength={2000} value={p.travelPreferences?.[key] || ''} onChange={e=>set('travelPreferences',{...p.travelPreferences,[key]:e.target.value})} /></Field>)}</div></PersonFormSection>
      <PersonFormSection title="Примечание"><PanelSub>Дополнительно <span style={{ textTransform: 'none', fontWeight: 400, color: 'var(--faint)' }}>(необязательно)</span></PanelSub>
      <textarea className="input" rows={3} placeholder="Комментарий" value={p.comment} onChange={(e) => set('comment', e.target.value)} style={{ resize: 'vertical', width: '100%' }} /></PersonFormSection>
      </>}
    </>
  );
}

function UnifiedPersonDrawer({ open, width = 'min(600px,100vw)', kind = 'person', mode = 'create', initial, company, departments = [], showRole = false, showLoyalty = false, title, children, onClose, onSave, showDraftNotice, validate, onExistingPerson, externallyDirty = false }) {
  const toast = useToast();
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const personId = initial?.personId || initial?.person || initial?.personSource?.id || initial?.source?.id || initial?.id;
  const draft = useDraftControls(`Person/${kind}/${initial?.id || initial?.serverId || 'new'}/${(typeof company === 'string' ? company : company?.id || company?.name) || ''}`);
  const [p, setP] = useDraftState(`Person/${kind}/${initial?.id || initial?.serverId || 'new'}/${(typeof company === 'string' ? company : company?.id || company?.name) || ''}`, "p", ufBlankPerson(kind));
  const [errs, setErrs] = useState({});
  const [editingDoc,setEditingDoc]=useState(null);
  const [conflicts,setConflicts]=useState([]),[ocrCandidates,setOcrCandidates]=useState([]);
  const [closeConfirm,setCloseConfirm]=useState(false);
  const changed=useRef(false), inlineDoc=useRef(null);
  const [docFor, setDocFor] = useDraftState(`Person/${kind}/${initial?.id || initial?.serverId || 'new'}/${(typeof company === 'string' ? company : company?.id || company?.name) || ''}`, "docFor", false);
  useEffect(()=>{if(docFor)inlineDoc.current?.scrollIntoView?.({block:'nearest',behavior:'smooth'});},[docFor]);
  // Новая карточка по умолчанию предлагает распознавание документа: это
  // альтернатива ручному вводу, а не действие в конце анкеты. При
  // редактировании данные уже есть — там сразу ручной режим.
  const [intakeMode, setIntakeMode] = useDraftState(`Person/${kind}/${initial?.id || initial?.serverId || 'new'}/${(typeof company === 'string' ? company : company?.id || company?.name) || ''}`, "intakeMode", mode === 'edit' ? 'manual' : 'ocr');
  useEffect(() => {
    if (!open || draft.has('p')) return;
    const base = initial ? (initial.kind ? { ...ufBlankPerson(kind), ...initial } : ufFromClient(initial, kind)) : ufBlankPerson(kind);
    setP({ ...base, kind });
    setErrs({});
    setIntakeMode(mode === 'edit' || initial ? 'manual' : 'ocr');
  }, [open, kind, initial, mode]);
  useEffect(() => {
    if (!open || !personId) return;
    const controller=new AbortController();
    Promise.all([clientsApi.personDocuments(personId,controller.signal),clientsApi.personLoyaltyCards(personId,controller.signal)]).then(([documents,cards]) => {
      if(controller.signal.aborted)return;
      const list=value=>Array.isArray(value)?value:value?.results || [];
      setP(current=>({...current,documents:ufMergePersonRecords(list(documents).map(doc=>({...doc,docType:UF_INTAKE_DOC_LABELS[doc.type] || doc.type,docNo:doc.number_masked || doc.number || '',docExpiry:doc.expires_at || ''})),current.documents),loyaltyCards:ufMergePersonRecords(list(cards),current.loyaltyCards)}));
    }).catch(error=>{if(!controller.signal.aborted)toast(error.message || 'Не удалось загрузить документы и бонусные карты','err');});
    return()=>controller.abort();
  },[open,personId]);
  if (!open) return null;
  const submit = async () => {
    if (submitting.current) return;
    const er = { ...ufValidatePerson(p), ...validate?.(p) };
    setErrs(er);
    if (Object.keys(er).length) { toast('Проверьте обязательные поля', 'err'); return; }
    submitting.current = true; setSaving(true);
    try { if (onSave) { const result = await onSave(p, ufToClient(p)); if (result !== false) draft.clear(); } }
    catch (error) { toast(error.message || 'Не удалось сохранить данные', 'err'); }
    finally { submitting.current = false; setSaving(false); }
  };
  const heading = title || (mode === 'edit'
    ? (kind === 'employee' ? 'Редактирование сотрудника' : 'Редактирование клиента')
    : (kind === 'employee' ? 'Новый сотрудник' : 'Новое физическое лицо'));
  const sub = company ? ('Компания: ' + (company.name || company)) : (kind === 'employee' ? 'Сотрудник компании' : 'Единая карточка физического лица');
  return (
    <>
      <Drawer open={open} showDraftNotice={showDraftNotice} onClose={saving ? undefined : ()=>(changed.current || externallyDirty)?setCloseConfirm(true):onClose()} title={heading} sub={sub} width={width}
        footer={<>
          <Button variant="secondary" disabled={saving} onClick={()=>(changed.current || externallyDirty)?setCloseConfirm(true):onClose()}>Отмена</Button>
          <div style={{ flex: 1 }} />
          <Button icon="check" disabled={saving} onClick={submit}>{mode === 'edit' ? 'Сохранить изменения' : 'Сохранить'}</Button>
        </>}>
        <UnifiedPersonFields value={p} onChange={next=>{changed.current=true;setP(next);}} errors={errs} departments={departments}
          showRole={showRole} showLoyalty={showLoyalty} showLatin showDocuments onManageDocs={() => {setEditingDoc({...ufBlankDoc({citizenship:p.citizenship}),_index:-1});setDocFor(true);}} onEditDoc={(doc,index)=>{setEditingDoc({...doc,_index:index});setDocFor(true);}}
          intake={<UnifiedPersonIntake mode={intakeMode} onMode={setIntakeMode}
            onApply={(fields, meta) => {
              setOcrCandidates((meta?.candidates || []).filter(row=>String(row.id)!==String(personId)));changed.current=true;setP((current) => {const candidates=ufApplyRecognizedFields({...ufBlankPerson(kind),citizenship:''},fields);setConflicts(['lastName','firstName','middleName','dob','gender','citizenship','latLast','latFirst'].filter(key=>current[key]&&candidates[key]&&current[key]!==candidates[key]).map(key=>({key,old:current[key],next:candidates[key]})));return {...ufApplyRecognizedFields(current, { ...fields, file_name: meta?.file_name || '' }),ocrReview:meta?.status==='recognized'?[]:['lastName','firstName','dob','gender','citizenship']};});
              setErrs({});
            }} />} />
        {ocrCandidates.length>0&&<section className="people-picker-error" role="alert"><strong>Документ может относиться к существующему пассажиру</strong><p>Проверьте совпадение перед созданием новой карточки.</p>{ocrCandidates.map(person=><div key={person.id}><span>{person.full_name} · {person.birth_date}</span>{onExistingPerson&&<Button variant="secondary" onClick={()=>onExistingPerson(person)}>Использовать карточку</Button>}</div>)}</section>}
        {conflicts.length>0&&<section className="people-picker-error"><strong>Распознанные данные отличаются от карточки</strong><p>Сохранённые значения не заменены. Примените только проверенные изменения.</p>{conflicts.map(item=><div key={item.key} className="uf-ocr-conflict"><span>{item.old} → {item.next}</span><Button size="sm" variant="secondary" onClick={()=>{setP(current=>({...current,[item.key]:item.next}));setConflicts(old=>old.filter(row=>row.key!==item.key));}}>Применить значение</Button></div>)}</section>}
        {docFor&&editingDoc&&<section ref={inlineDoc} className="uf-inline-document" aria-label="Редактирование документа"><h3>{editingDoc._index<0?'Новый документ':'Данные документа'}</h3><div className="form-grid"><Field label="Тип документа"><Select options={UF_DOC_TYPES} value={editingDoc.docType} onChange={e=>setEditingDoc(current=>({...current,docType:e.target.value,type:Object.entries(UF_INTAKE_DOC_LABELS).find(([,label])=>label===e.target.value)?.[0] || 'other'}))} /></Field><Field label="Номер документа"><Input value={editingDoc.docNo} onChange={e=>setEditingDoc(current=>({...current,docNo:e.target.value,_numberChanged:true}))} /></Field><UFDateField inline label="Срок действия" value={editingDoc.docExpiry || null} onChange={value=>setEditingDoc(current=>({...current,docExpiry:value}))} /><Field label="Примечание"><Input value={editingDoc.comment || editingDoc.notes || ''} onChange={e=>setEditingDoc(current=>({...current,comment:e.target.value}))} /></Field></div><div className="uf-inline-actions"><Button variant="secondary" onClick={()=>setDocFor(false)}>Отменить правку документа</Button><Button onClick={()=>{if(!editingDoc.docNo?.trim()){toast('Укажите номер документа','err');return;}const {_index,...doc}=editingDoc;changed.current=true;setP(current=>({...current,documents:_index<0?[...(current.documents || []),doc]:current.documents.map((row,i)=>i===_index?{...doc,_changed:true}:row)}));setDocFor(false);}}>Готово</Button></div>{editingDoc.id&&<Button variant="ghost" size="sm" onClick={()=>{const {id,_index,_changed,...copy}=editingDoc;setEditingDoc({...copy,_index:-1});}}>Сохранить как новый документ</Button>}<p className="people-picker-hint">Документ сохранится вместе с карточкой пассажира. Документы, уже использованные в заказах, не перезаписываются: добавьте новый документ и при необходимости архивируйте старый.</p></section>}
        {children}
      </Drawer><ConfirmDialog open={closeConfirm} title="Закрыть карточку?" message="Изменения ещё не записаны в CRM. Они останутся в черновике формы; текущий подбор и выбранные пассажиры сохранятся." confirmLabel="Закрыть с черновиком" confirmVariant="secondary" onCancel={()=>setCloseConfirm(false)} onConfirm={()=>{setCloseConfirm(false);onClose();}} />

    </>
  );
}

function ufBlankDoc(person) {
  const nm = ufSplitName(person && person.name);
  return {
    docType: 'Загранпаспорт', citizenship: (person && person.citizenship) || 'Кыргызстан',
    docNo: '', docExpiry: '',
    latLast: '', latFirst: '', latMiddle: '', dob: '',
    ownerName: (person && person.name) || '', _nm: nm,
    phone: '', phone2: '', comment: '', file: '',
  };
}

function UnifiedDocumentDrawer({ open, person = {}, initial, mode = 'create', onClose, onSave }) {
  const toast = useToast();
  const [mth, setMth] = useDraftState(`Document/${person.id || person.name || 'new'}/${initial?.id || 'new'}`, "mth", 'ocr');
  const [scanned, setScanned] = useDraftState(`Document/${person.id || person.name || 'new'}/${initial?.id || 'new'}`, "scanned", false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrNote, setOcrNote] = useState('');
  const fileRef = useRef(null);
  const draft = useDraftControls(`Document/${person.id || person.name || 'new'}/${initial?.id || 'new'}`);
  const [d, setD] = useDraftState(`Document/${person.id || person.name || 'new'}/${initial?.id || 'new'}`, "d", ufBlankDoc(person));
  const set = (k, v) => setD((s) => ({ ...s, [k]: v }));
  useEffect(() => {
    if (!open || draft.has('d')) return;
    setD(initial ? { ...ufBlankDoc(person), ...initial } : ufBlankDoc(person));
    setMth(initial ? 'manual' : 'ocr'); setScanned(!!initial);
    setOcrBusy(false); setOcrNote('');
  }, [open]);
  if (!open) return null;
  // Реальное распознавание: backend читает машиночитаемую зону документа.
  // Транслитерация ФИО владельца остаётся запасным вариантом, если в MRZ
  // латинских имён нет.
  const runOcr = async (file) => {
    if (!file) { fileRef.current?.click(); return; }
    setOcrBusy(true);
    try {
      const recognized = await clientsApi.recognizePersonDocument(file);
      const fields = recognized.fields || {};
      const nm = ufSplitName(person.name);
      setScanned(recognized.status !== 'manual_required');
      setOcrNote(UF_INTAKE_STATUS_TEXT[recognized.status] || UF_INTAKE_STATUS_TEXT.manual_required);
      setD((s) => ({
        ...s,
        docType: (fields.document_label && UF_DOC_TYPES.includes(fields.document_label)) ? fields.document_label : s.docType,
        citizenship: countryName(fields.citizenship) || s.citizenship,
        docNo: fields.number || s.docNo,
        docExpiry: ufDateFromRecognized(fields.expiry_date) || s.docExpiry,
        dob: ufDateFromRecognized(fields.birth_date) || s.dob,
        latLast: fields.latin_surname || s.latLast || translit(nm.lastName),
        latFirst: fields.latin_given_name || s.latFirst || translit(nm.firstName),
        latMiddle: fields.latin_middle_name || s.latMiddle || translit(nm.middleName),
        file: file.name,
        sourceFile: file,
      }));
      if (recognized.status === 'manual_required') toast('Документ не распознан — заполните поля вручную', 'warn');
    } catch (error) {
      setOcrNote(UF_INTAKE_STATUS_TEXT.manual_required);
      toast(error.message || 'Не удалось распознать документ', 'err');
    } finally {
      setOcrBusy(false);
    }
  };
  const submit = async () => {
    if (!String(d.docNo || '').trim()) { toast('Укажите номер документа', 'err'); return; }
    try { if (onSave) { const result = await onSave({ ...d }); if (result !== false) draft.clear(); } }
    catch (error) { toast(error.message || 'Не удалось сохранить документ', 'err'); }
  };
  return (
    <Drawer open={open} onClose={onClose} title={mode === 'edit' ? 'Редактирование документа' : 'Добавление документа'}
      sub={person.name ? ('Владелец: ' + person.name) : 'Документ участника'} width="min(680px,96vw)"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <div style={{ flex: 1 }} />
        <Button icon="check" onClick={submit}>{mode === 'edit' ? 'Сохранить документ' : 'Добавить документ'}</Button>
      </>}>
      {person.name && (
        <div className="oce-client" style={{ marginBottom: 18 }}>
          <Avatar name={person.name} size={34} />
          <div style={{ flex: 1 }}><div className="nm">{person.name}</div><div className="mt">Владелец документа</div></div>
        </div>
      )}
      <div className="uf-seg" style={{ marginBottom: 18 }}>
        <button type="button" className={mth === 'ocr' ? 'on' : ''} onClick={() => setMth('ocr')}><Icon name="zap" />Загрузить (OCR)</button>
        <button type="button" className={mth === 'manual' ? 'on' : ''} onClick={() => setMth('manual')}><Icon name="edit" />Вручную</button>
      </div>

      {mth === 'ocr' && (
        <>
          <div onClick={() => !ocrBusy && fileRef.current?.click()} className="uf-drop"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => { event.preventDefault(); runOcr(event.dataTransfer?.files?.[0]); }}>
            <Icon name={ocrBusy ? 'loader' : 'idcard'} style={{ width: 28, height: 28, color: 'var(--muted-2)' }} />
            <div className="uf-drop-t">{ocrBusy ? 'Распознаём документ…' : (d.file || 'Перетащите файл или выберите')}</div>
            <div style={{ margin: '10px 0' }}><Button variant="secondary" size="sm" disabled={ocrBusy}
              onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}>Выбрать файл</Button></div>
            <div className="uf-drop-s">JPG, PNG, PDF · до 25 МБ</div>
          </div>
          <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,application/pdf"
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; runOcr(file); }} />
          {(scanned || ocrNote) && (
            <div className={'uf-ocr-ok' + (scanned ? '' : ' is-partial')}>
              <Icon name={scanned ? 'checkCircle' : 'alertCircle'} style={{ width: 18, height: 18, color: scanned ? 'var(--green)' : 'var(--amber)', flex: '0 0 18px', marginTop: 1 }} />
              <span>{ocrNote || 'Документ распознан. Проверьте данные ниже и при необходимости отредактируйте.'}</span>
            </div>
          )}
        </>
      )}

      <PanelSub style={{ marginTop: mth === 'ocr' ? 4 : 0 }}>Данные документа</PanelSub>
      <div className="form-grid">
        <Field label="Тип документа"><Select options={UF_DOC_TYPES} value={d.docType} onChange={(e) => set('docType', e.target.value)} /></Field>
        <Field label="Гражданство"><CountryField valueFormat="name" value={d.citizenship} title="Гражданство в документе" placeholder="Выберите гражданство" onChange={(value) => set('citizenship', value)} /></Field>
        <Field label="Номер документа" required><Input value={d.docNo} onChange={(e) => set('docNo', e.target.value)} placeholder="AC 1234567" /></Field>
        <UFDateField label="Срок действия" value={d.docExpiry || null} onChange={(v) => set('docExpiry', v)} placeholder="дд.мм.гггг" />
      </div>

      <PanelSub>Данные владельца (латиницей)</PanelSub>
      <div className="form-grid">
        <Field label="Фамилия (лат.)"><Input value={d.latLast} onChange={(e) => set('latLast', e.target.value)} placeholder="IVANOV" /></Field>
        <Field label="Имя (лат.)"><Input value={d.latFirst} onChange={(e) => set('latFirst', e.target.value)} placeholder="IVAN" /></Field>
        <Field label="Отчество (лат.)"><Input value={d.latMiddle} onChange={(e) => set('latMiddle', e.target.value)} placeholder="IVANOVICH" /></Field>
        <UFDateField label="Дата рождения" value={d.dob || null} onChange={(v) => set('dob', v)} placeholder="дд.мм.гггг" />
      </div>

      <PanelSub>Контакты</PanelSub>
      <div className="form-grid">
        <Field label="Основной телефон"><Input value={d.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+996 (___) __-__-__" leadIcon="phone" /></Field>
        <Field label="Дополнительный телефон"><Input value={d.phone2} onChange={(e) => set('phone2', e.target.value)} placeholder="+996 (___) __-__-__" leadIcon="phone" /></Field>
      </div>

      <PanelSub>Комментарий <span style={{ textTransform: 'none', fontWeight: 400, color: 'var(--faint)' }}>(необязательно)</span></PanelSub>
      <textarea className="input" rows={3} placeholder="Комментарий к документу" value={d.comment} onChange={(e) => set('comment', e.target.value)} style={{ resize: 'vertical', width: '100%' }} />
    </Drawer>
  );
}

// Заказы для выбора берём из переданных (загруженных с backend); демо-массив
// ORDERS в проде очищен, поэтому без параметра список выходил пустым.
function ufOrderPickRows(query, orders) {
  const q = String(query || '').toLowerCase();
  const source = Array.isArray(orders) && orders.length ? orders : (typeof ORDERS !== 'undefined' ? ORDERS : []);
  return source
    .filter((o) => `${o.no} ${o.client}`.toLowerCase().includes(q))
    .slice()
    .sort((a, b) => (b.createdOn ? b.createdOn.getTime() : 0) - (a.createdOn ? a.createdOn.getTime() : 0))
    .slice(0, 20);
}

const UF_PICK_ROW_STYLE = { cursor: 'pointer', width: '100%', textAlign: 'left', border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', borderRadius: 12, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 12 };

function UfOrderRow({ order, icon = 'briefcase', tone = 'var(--blue)', onClick }) {
  return (
    <button type="button" className="oce-client" style={UF_PICK_ROW_STYLE} onClick={onClick}>
      <span className="oc-svc-ic" style={{ background: tone, width: 34, height: 34 }}><Icon name={icon} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="nm" style={{ fontWeight: 600, color: 'var(--ink)' }}>Заказ № {order.no}</div>
        <div className="mt" style={{ fontSize: 12, color: 'var(--muted)' }}>{order.client}{order.requestType ? ' · ' + order.requestType : ''}</div>
      </div>
      {order.createdOn && <div style={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 5 }}><Icon name="calendar" style={{ width: 13, height: 13 }} />{fmtDate(order.createdOn)}</div>}
      <Icon name="chevRight" style={{ width: 18, height: 18, color: 'var(--muted-2)' }} />
    </button>
  );
}

function UfPersonRow({ name, hint, onClick }) {
  return (
    <button type="button" style={UF_PICK_ROW_STYLE} onClick={onClick}>
      <Avatar name={name} size={34} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{name}</div>
        {hint && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{hint}</div>}
      </div>
      <Icon name="chevRight" style={{ width: 18, height: 18, color: 'var(--muted-2)' }} />
    </button>
  );
}

const UF_BIND_MODE_LABEL = { new: 'Новый заказ', order: 'Существующий заказ', company: 'Юр. лицо', person: 'Физ. лицо' };

function ufBindLabel(t) {
  if (!t || t.mode === 'new') return 'Новый заказ';
  if (t.mode === 'order') return t.order ? ('Заказ № ' + t.order.no) : 'Существующий заказ';
  if (t.mode === 'company') return t.company?.name || t.company?.shortName || t.label || 'Юридическое лицо';
  if (t.mode === 'person') return t.client || 'Физ. лицо';
  return 'Новый заказ';
}

function UnifiedBindPicker(props) {
  if (props.modes?.length === 1 && props.modes[0] === 'person') return <PeoplePickerDrawer open={props.open} onClose={props.onClose} title={props.title} sub={props.sub} multiple={false} options={props.clientOptions} onApply={rows => {
    const row=rows[0];return props.onPick({mode:'person',id:row.personId,personId:row.personId,label:row.name,client:row.name,person:row.person});
  }} />;
  return <EntityPicker {...props} />;
}

function UnifiedBindField({ value, onChange, modes, title, sub, style, orderOptions, clientOptions, companyOptions }) {
  const [open, setOpen] = useState(false);
  const t = value || { mode: 'new', label: 'Новый заказ' };
  const icon = t.mode === 'person' ? 'user' : (t.mode === 'company' ? 'building' : (t.mode === 'order' ? 'briefcase' : 'plus'));
  return (
    <>
      <button type="button" className="select unified-bind-field" onClick={() => setOpen(true)}
        style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', ...(style || {}) }}>
        <Icon name={icon} style={{ width: 16, height: 16, color: 'var(--muted-2)', flexShrink: 0 }} />
        <span style={{ flex: 1, color: 'var(--ink)' }}>{ufBindLabel(t)}</span>
        <Icon name="chevRight" style={{ width: 16, height: 16, color: 'var(--muted-2)' }} />
      </button>
      <UnifiedBindPicker open={open} modes={modes} title={title || 'Заказ для привязки'} sub={sub} orderOptions={orderOptions} clientOptions={clientOptions} companyOptions={companyOptions}
        onClose={() => setOpen(false)} onPick={(next) => { onChange(next); setOpen(false); }} />
    </>
  );
}

function translit(s) {
  const map = { а: 'A', б: 'B', в: 'V', г: 'G', д: 'D', е: 'E', ё: 'E', ж: 'ZH', з: 'Z', и: 'I', й: 'I', к: 'K', л: 'L', м: 'M', н: 'N', о: 'O', п: 'P', р: 'R', с: 'S', т: 'T', у: 'U', ф: 'F', х: 'KH', ц: 'TS', ч: 'CH', ш: 'SH', щ: 'SCH', ъ: '', ы: 'Y', ь: '', э: 'E', ю: 'YU', я: 'YA' };
  return String(s || '').toLowerCase().split('').map((c) => map[c] != null ? map[c] : (/[a-z0-9 '-]/.test(c) ? c : '')).join('').toUpperCase();
}

Object.assign(window, {
  UF_DOC_TYPES, UF_CITIZENSHIP, UF_PAX_ROLES, UF_GENDER, UF_CLIENT_STATUSES,
  ufBlankPerson, ufSplitName, ufFullName, ufFromClient, ufToClient, ufValidatePerson,
  UF_MONTHS, UF_DAYS, ufParseDate, ufDateString, ufDateIso, ufDateFromIso, UFDateField,
  UnifiedPersonFields, UnifiedPersonDrawer, UnifiedDocumentDrawer, ufBlankDoc, translit,
  ufOrderPickRows, UfOrderRow, UfPersonRow, ufBindLabel, UnifiedBindPicker, UnifiedBindField,
});

export { UF_DOC_TYPES, UF_CITIZENSHIP, UF_PAX_ROLES, UF_GENDER, UF_CLIENT_STATUSES, ufBlankPerson, ufSplitName, ufFullName, ufFromClient, ufToClient, ufValidatePerson, UF_INTAKE_DOC_LABELS, ufDateFromRecognized, ufApplyRecognizedFields, UF_INTAKE_STATUS_TEXT, UnifiedPersonIntake, UnifiedPersonFields, UnifiedPersonDrawer, ufBlankDoc, UnifiedDocumentDrawer, ufOrderPickRows, UF_PICK_ROW_STYLE, UfOrderRow, UfPersonRow, UF_BIND_MODE_LABEL, ufBindLabel, UnifiedBindPicker, UnifiedBindField, translit };
export { UF_MONTHS } from '../../../shared/ui/UnifiedDateField.jsx';
export { UF_DAYS } from '../../../shared/ui/UnifiedDateField.jsx';
export { ufParseDate } from '../../../shared/ui/UnifiedDateField.jsx';
export { ufDateString } from '../../../shared/ui/UnifiedDateField.jsx';
export { ufDateIso } from '../../../shared/ui/UnifiedDateField.jsx';
export { ufDateFromIso } from '../../../shared/ui/UnifiedDateField.jsx';
export { UFDateField } from '../../../shared/ui/UnifiedDateField.jsx';
