import { useState, useEffect, useRef } from 'react';
import { Icon } from '../../../shared/icons/index.jsx';
import { Avatar } from '../../../shared/ui/Avatar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { ClientCreateModal, ufFromClient, UnifiedPersonDrawer, PeoplePickerDrawer } from '../../clients/index.js';
import { PanelSub } from '../../locations/index.js';
import { documentsApi } from '../../documents/api.js';
import { companiesApi } from '../../companies/api.js';
import { toUiCompany } from '../../companies/model.js';
import { getDefaultCurrency } from '../../../shared/lib/money.js';

const ENABLE_DEMO_BUSINESS_DATA = typeof process !== 'undefined' && process.env.NEXT_PUBLIC_DEMO_MODE === 'true';



function CollapseSection({ title, note, noteWarn, badge, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="accordion">
      <div className="acc-head" onClick={() => setOpen((o) => !o)}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
            <div className="acc-title">{title}</div>
            {badge && <span className="pill pill-green" style={{ fontSize: 11 }}><Icon name="checkCircle" style={{ width: 13, height: 13 }} />{badge}</span>}
          </div>
          {note && <div className={'acc-note' + (noteWarn ? ' warn' : '')}>{note}</div>}
        </div>
        <Icon name="chevDown" className={'acc-chev' + (open ? ' open' : '')} />
      </div>
      {open && <div className="acc-body" style={{ paddingTop: 18 }}>{children}</div>}
    </div>
  );
}


const PASS_DOCTYPES = [
  { key: 'id', label: 'ID Card', icon: 'idcard' },
  { key: 'pass', label: 'Паспорт', icon: 'users' },
  { key: 'visa', label: 'Visa', icon: 'users' },
  { key: 'bank', label: 'Банковская выписка', icon: 'bank' },
];
function PassportModal({ passenger, participants, onClose, onAddDoc }) {
  const [q, setQ] = useState('');

  const source = (participants && participants.length)
    ? participants
    : (passenger ? [{ name: passenger, docStatus: 'check' }] : []);
  const pax = source.map((p) => ({
    name: p.name,
    sub: p.docStatus === 'check' || p.docStatus === 'missing' ? 'Требует проверки' : (p.docNo || p.doc || 'Документы в порядке'),
    expired: p.docStatus === 'check' || p.docStatus === 'missing',
    source: p,
    documents: p.documents || [],
  }));
  const initIdx = Math.max(0, pax.findIndex((p) => p.name === passenger));
  const [activePax, setActivePax] = useState(initIdx);
  const cur = pax[activePax] || pax[0];
  const showSearch = pax.length > 6;
  const s = q.trim().toLowerCase();
  const filtered = pax.map((p, i) => ({ p, i })).filter(({ p }) => !s || p.name.toLowerCase().includes(s));
  const currentDocs = cur?.documents || [];
  return (
    <Drawer open onClose={onClose} width={width} showDraftNotice={false}
      title="Документация" sub={passenger ? `Документы пассажира: ${passenger}` : 'Документы пассажира'}
      footer={<div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1 }}>
        <Button variant="secondary" icon="plus" disabled={!cur} onClick={() => onAddDoc && onAddDoc(cur ? cur.source : null)}>Добавить документ</Button>
        <div style={{ flex: 1 }} />
        <Button onClick={onClose}>Закрыть</Button>
      </div>}>
      <PanelSub style={{ marginTop: 0 }}>Пассажир</PanelSub>
      {showSearch && <div style={{ marginBottom: 12 }}><SearchBox value={q} onChange={setQ} placeholder="Поиск пассажира по ФИО" /></div>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, maxHeight: 260, overflowY: 'auto', paddingRight: filtered.length > 6 ? 4 : 0 }}>
        {filtered.map(({ p, i }) => (
          <button key={i} onClick={() => setActivePax(i)}
            style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '12px 14px', borderRadius: 13, border: '1px solid ' + (activePax === i ? 'var(--blue)' : 'var(--field-line)'), background: activePax === i ? 'var(--blue-soft)' : '#fff', cursor: 'pointer', textAlign: 'left' }}>
            <Avatar name={p.name} size={34} />
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div><div className="t-sub">{p.sub}</div></div>
            <span className={'radio' + (activePax === i ? ' on' : '')} />
          </button>
        ))}
        {filtered.length === 0 && <div style={{ gridColumn: '1 / -1' }}><EmptyState icon="user" title="Пассажиры не найдены" sub="Добавьте участника заказа, чтобы работать с документами" /></div>}
      </div>


      {cur && <div style={{ position: 'relative', paddingTop: 34, marginTop: 12 }}>
        <div className="badge-tip" style={{ left: '50%', top: 6, background: cur.expired ? '#ec4444' : '#21a67a' }}>
          {cur.expired ? 'Документ требует проверки' : cur.sub}
        </div>
        {currentDocs.length ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {currentDocs.map((doc, index) => (
              <div key={doc.id || doc.docNo || index} style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid var(--line)', borderRadius: 12, padding: '12px 14px', background: 'var(--surface)' }}>
                <span className="oc-svc-ic" style={{ background: 'var(--blue)', width: 34, height: 34 }}><Icon name="idcard" /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 14 }}>{doc.docType || 'Документ'}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>№ {doc.docNo || doc.number || '—'}{doc.docExpiry ? ' · до ' + doc.docExpiry : ''}</div>
                  {(doc.citizenship || doc.issuing_country) && <div style={{ fontSize: 12, color: 'var(--muted-2)' }}>Страна: {doc.citizenship || doc.issuing_country}</div>}
                </div>
                <Pill tone={doc.status === 'active' || !doc.status ? 'green' : 'gray'}>{doc.status === 'active' || !doc.status ? 'Активен' : doc.status}</Pill>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface-2)', padding: 18 }}>
            <EmptyState icon="idcard" title="Документ не добавлен" sub="Добавьте паспорт или другой документ пассажира, чтобы он подтягивался в бронирование и выписку." />
          </div>
        )}
      </div>}
    </Drawer>
  );
}


function FeeDrawer({ open, onClose }) {
  const toast = useToast();
  const empty = { service: '', feeType: '', value: '', tax: '', currency: getDefaultCurrency(), comment: '' };
  const [f, setF] = useState(empty);
  const [errs, setErrs] = useState({});
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target ? e.target.value : e }));
  useEffect(() => { if (open) { setF(empty); setErrs({}); } }, [open]);
  const submit = () => {
    const er = {};
    if (!f.service) er.service = 'Выберите тип услуги';
    if (!f.feeType) er.feeType = 'Выберите тип сбора';
    if (!f.value) er.value = 'Введите значение';
    setErrs(er);
    if (Object.keys(er).length) { toast('Проверьте поля формы', 'err'); return; }
    toast('Сбор создан', 'ok'); onClose();
  };
  return (
    <Drawer open={open} onClose={onClose} title="Создание сбора"
      footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button variant="primary" onClick={submit}>Создать</Button></>}>
      <div className="form-grid">
        <Field label="Тип услуги" required error={errs.service}><Select placeholder="Выберите тип" options={['Авиа', 'Отель', 'Виза', 'Трансфер']} value={f.service} onChange={set('service')} error={errs.service} /></Field>
        <Field label="Тип сбора" required error={errs.feeType}><Select placeholder="Выберите тип" options={['Процентный (%)', 'Фиксированная сумма']} value={f.feeType} onChange={set('feeType')} error={errs.feeType} /></Field>
        <Field label="Значение" required error={errs.value}><Input placeholder="Введите значение" value={f.value} onChange={set('value')} error={errs.value} /></Field>
        <Field label="Такса"><Input placeholder="Введите таксу" value={f.tax} onChange={set('tax')} /></Field>
        <div className="full"><Field label="Валюта"><Select options={CURRENCIES.map((c) => c.code)} value={f.currency} onChange={set('currency')} /></Field></div>
        <div className="full"><Field label="Комментарий"><textarea className="input" rows={4} placeholder="Descriptions..." value={f.comment} onChange={set('comment')} /></Field></div>
      </div>
    </Drawer>
  );
}



function PassengerDrawer({ open, onClose, onAdd, participants = [], orderId }) {
  return <PeoplePickerDrawer open={open} onClose={onClose} orderId={orderId} initialMode="person" excludeIds={participants.map(row=>String(row.person||row.personId||'')).filter(Boolean)} title="Добавить участников заказа" confirmLabel="Добавить" onApply={async rows=>{
    for(const row of rows){const client={...row.person,id:row.personId,personId:row.personId,name:row.name,dob:row.birthDate};await onAdd(client,{...ufFromClient(client,'person'),person:row.personId});}
  }} />;
}

const ORG_REGISTRY = {
  '02208200512345': {
    full: 'ОсОО "Asia Travel"', short: 'Asia Travel', orgType: 'Турагент', currency: 'KGS',
    kpp: '020801001', ogrn: '124047000123', okpo: '2291055',
    legalAddr: 'г. Ош, ул. Курманжан Датка 12', factAddr: 'г. Ош, ул. Курманжан Датка 12',
    director: 'Каримов Икрам', signatory: 'директора Каримова Икрама', phone: '+996 312 555 444', email: 'office@asia.kg', site: 'asia.kg',
    account: '1090000111223344', bank: 'Оптима Банк', bik: '109018', corrAccount: '1090180000000001',
  },
  '07070707070707': {
    full: 'ОсОО "Гранд лимитед"', short: 'Гранд лимитед', orgType: 'Туроператор', currency: 'KGS',
    kpp: '070701001', ogrn: '124047000707', okpo: '8362411',
    legalAddr: 'г. Бишкек, ул. Токтогула 125/1', factAddr: 'г. Бишкек, ул. Токтогула 125/1',
    director: 'Нуралиев Данияр', signatory: 'директора Нуралиева Данияра', phone: '+996 777 777 777', email: 'grandlimited@mail.ru', site: 'grandlimited.kg',
    account: '1240020000123456', bank: 'Демир Банк', bik: '124001', corrAccount: '1240010000000007',
  },
  '12345678901234': {
    full: 'ОсОО "Тянь-Шань Тур"', short: 'Тянь-Шань Тур', orgType: 'Туроператор', currency: 'KGS',
    kpp: '123401001', ogrn: '125047001234', okpo: '4417092',
    legalAddr: 'г. Бишкек, пр. Чуй 155', factAddr: 'г. Бишкек, пр. Чуй 155',
    director: 'Абдыкадыров Тимур', signatory: 'директора Абдыкадырова Тимура', phone: '+996 555 220 330', email: 'info@tienshan-tour.kg', site: 'tienshan-tour.kg',
    account: '1180000445566778', bank: 'РСК Банк', bik: '118001', corrAccount: '1180010000000012',
  },
};
if (!ENABLE_DEMO_BUSINESS_DATA) Object.keys(ORG_REGISTRY).forEach((key) => { delete ORG_REGISTRY[key]; });

function NewOrgDrawer({ open, onClose, onCreated, onSaved, onSelectExisting, onLogoUploaded, initial = null, defaults = null, width = 'min(600px,100vw)', submitLabel }) {
  const toast = useToast();
  const empty = {
    full: '', short: '', email: '', phone: '', orgType: 'Корпоративный клиент', inn: '', okpo: '', kpp:'', ogrn:'',
    legalAddr: '', director: '', account: '', bank: '', vat: '', status: 'Действующий',
    requiresESign: false,
  };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const savingLock = useRef(false);
  const [lookup, setLookup] = useState({ busy: false, message: '', existing: null });
  const lookupRequest = useRef(null);
  const [logoFile, setLogoFile] = useState(null);
  // Превью: выбранный файл показываем сразу, иначе — уже сохранённый логотип.
  const [logoPreview, setLogoPreview] = useState(null);
  const set = (key) => (event) => {
    const value = event?.target ? event.target.value : event;
    if (key === 'inn') {
      lookupRequest.current?.abort();
      setLookup({ busy: false, message: '', existing: null });
    }
    setErrors(current => ({ ...current, [key]: undefined }));
    setForm(current => ({ ...current, [key]: key === 'inn' ? String(value).replace(/\D/g, '').slice(0, 32) : value }));
  };

  useEffect(() => () => lookupRequest.current?.abort(), [open]);

  const findByInn = async () => {
    if (!/^[0-9]{6,32}$/.test(form.inn)) {
      setErrors(current => ({ ...current, inn: 'Введите ИНН: от 6 до 32 цифр' }));
      return;
    }
    lookupRequest.current?.abort();
    const controller = new AbortController();
    lookupRequest.current = controller;
    setLookup({ busy: true, message: '', existing: null });
    try {
      const result = await companiesApi.lookupCompany(form.inn, controller.signal);
      if (controller.signal.aborted) return;
      const company = toUiCompany(result.company);
      if (result.source === 'crm' && company.id !== initial?.id) {
        setLookup({ busy: false, message: 'Организация уже есть в CRM. Выберите её, чтобы не создавать дубликат.', existing: company });
        return;
      }
      setForm(current => ({ ...current, full: result.company.legal_name || current.full,
        short: result.company.short_name || current.short, okpo: result.company.okpo || current.okpo,kpp:result.company.kpp || current.kpp,ogrn:result.company.ogrn || current.ogrn,
        legalAddr: result.company.legal_address || current.legalAddr, director: result.company.director || current.director }));
      setErrors(current => ({ ...current, full: undefined, inn: undefined }));
      setLookup({ busy: false, message: 'Реквизиты заполнены. Проверьте данные перед сохранением.', existing: null });
    } catch (error) {
      if (!controller.signal.aborted) setLookup({ busy: false, message: error.message || 'Поиск недоступен. Заполните реквизиты вручную.', existing: null });
    }
  };

  useEffect(() => {
    if (!logoFile) return undefined;
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (open) {
      setForm(initial ? { ...empty, full: initial.fullName || initial.name || '', short: initial.shortName || '', kpp:initial.kpp || '',ogrn:initial.ogrn || '', email: initial.email === '—' ? '' : initial.email || '', phone: initial.phone === '—' ? '' : initial.phone || '', orgType: initial.type || '', inn: initial.inn === '—' ? '' : initial.inn || '', okpo: initial.okpo === '—' ? '' : initial.okpo || '', legalAddr: initial.addr === '—' ? '' : initial.addr || '', director: initial.dir === '—' ? '' : initial.dir || '', bank: initial.bank === '—' ? '' : initial.bank || '', vat: initial.vat === '—' ? '' : initial.vat || '', status: initial.status, requiresESign: initial.requiresESign } : { ...empty, ...defaults });
      setErrors({});
      setLookup({ busy: false, message: '', existing: null });
      setLogoFile(null);
      setLogoPreview(initial?.logoUrl || null);
    }
  }, [open]);

  const submit = async () => {
    if (savingLock.current) return;
    const nextErrors = {};
    if (!form.inn.trim()) nextErrors.inn = 'Введите ИНН';
    else if (!/^[0-9]{6,32}$/.test(form.inn)) nextErrors.inn = 'Введите ИНН: от 6 до 32 цифр';
    if (!form.full.trim()) nextErrors.full = 'Введите название';
    if (!form.orgType) nextErrors.orgType = 'Выберите тип';
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) nextErrors.email = 'Некорректный e-mail';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      toast('Проверьте поля формы', 'err');
      return;
    }
    const company = {
      name: form.full.trim(),
      shortName: form.short.trim() || form.full.trim(),
      fullName: form.full.trim(),
      type: form.orgType,
      status: form.status,
      inn: form.inn.trim(),
      okpo: form.okpo.trim(), kpp:form.kpp.trim(),ogrn:form.ogrn.trim(),
      dir: form.director.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      addr: form.legalAddr.trim(),
      bank: form.bank.trim(),
      account: form.account.trim(),
      vat: form.vat.trim(),
      requiresESign: form.requiresESign,
    };
    savingLock.current = true;
    setSaving(true);
    try {
      const saved = onCreated ? await onCreated(company) : company;
      if (saved === false) return;
      if (logoFile && (saved?.serverId || saved?.id)) {
        try {
          const uploaded = await documentsApi.upload(logoFile, {
            company: saved.serverId || saved.id,
            kind: 'other',
            title: logoFile.name,
            source: 'upload',
            metadata: { purpose: 'company_logo' },
          });
          onLogoUploaded?.(saved.serverId || saved.id, uploaded);
        } catch {
          // The company already exists. Do not invite a second create request.
          toast('Организация сохранена, но логотип не загружен. Добавьте его в карточке компании.', 'err');
        }
      }
      if (await onSaved?.(saved) === false) return;
      toast('Компания «' + (saved?.name || company.name) + (initial ? '» обновлена в backend' : '» создана в backend'), 'ok');
      onClose();
    } catch (error) {
      toast(error.message || 'Не удалось создать компанию', 'err');
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title={initial ? "Редактирование организации" : "Новая организация"} width={width} showDraftNotice={false}
      footer={<><Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Отмена</Button><Button type="button" icon="check" onClick={submit} disabled={saving || lookup.busy || Boolean(lookup.existing)}>{saving ? 'Сохранение…' : submitLabel || (initial ? 'Сохранить' : 'Создать организацию')}</Button></>}>
      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <Field label="ИНН организации" required error={errors.inn}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Input value={form.inn} inputMode="numeric" maxLength={32} onChange={set('inn')} error={errors.inn} placeholder="Введите ИНН" style={{ flex: '1 1 200px' }} disabled={saving} />
            <Button type="button" variant="secondary" onClick={findByInn} disabled={lookup.busy || saving}>{lookup.busy ? 'Поиск…' : 'Заполнить по ИНН'}</Button>
          </div>
        </Field>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: '10px 0 0' }}>Сначала проверяем компании CRM. Поиск в реестре РФ доступен при подключённом сервисе; реквизиты можно заполнить вручную.</p>
        {lookup.message && <p role="status" style={{ margin: '12px 0 0' }}>{lookup.message}</p>}
        {lookup.existing && <div style={{ marginTop: 12 }}><strong>{lookup.existing.fullName}</strong>{onSelectExisting && <Button type="button" variant="secondary" style={{ marginLeft: 12 }} onClick={() => onSelectExisting(lookup.existing)}>Выбрать организацию</Button>}</div>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
        {logoPreview
          ? <img src={logoPreview} alt="Логотип организации" style={{ width: 54, height: 54, borderRadius: 14, objectFit: 'contain', background: '#fff', border: '1px solid var(--line)' }} />
          : <span className="avatar-ph" style={{ width: 54, height: 54 }}><Icon name="building" style={{ width: 24, height: 24 }} /></span>}
        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><Icon name="download" />{logoFile ? logoFile.name : logoPreview ? 'Заменить логотип' : 'Логотип организации'}<input type="file" accept="image/*" hidden onChange={(event) => setLogoFile(event.target.files?.[0] || null)} /></label>
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        <CollapseSection title="Основные данные" note="Название, тип и руководитель" defaultOpen>
          <div className="form-grid">
            <Field label="Полное название" required error={errors.full}><Input value={form.full} onChange={set('full')} error={errors.full} /></Field>
            <Field label="Краткое название"><Input value={form.short} onChange={set('short')} /></Field>
            <Field label="Тип организации" required error={errors.orgType}><Select placeholder="Выберите тип" options={['Корпоративный клиент', 'Туроператор', 'Турагент', 'Авиакомпания', 'Отель', 'Партнёр', 'Поставщик']} value={form.orgType} onChange={set('orgType')} error={errors.orgType} /></Field>
            <Field label="Руководитель"><Input value={form.director} onChange={set('director')} /></Field>
            <Field label="Статус"><Select options={['Действующий', 'На паузе', 'Архив']} value={form.status} onChange={set('status')} /></Field>
            <Field label="НДС"><Input value={form.vat} onChange={set('vat')} placeholder="например, 12% или без НДС" /></Field>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, color: 'var(--body)' }}><Checkbox on={form.requiresESign} onChange={(value) => setForm((current) => ({ ...current, requiresESign: value }))} />Требуется электронная подпись</label>
          </div>
        </CollapseSection>

        <CollapseSection title="Регистрационные данные" note="ИНН, КПП, ОГРН и юридический адрес">
          <div className="form-grid">
            <Field label="КПП"><Input inputMode="numeric" maxLength={9} value={form.kpp} onChange={set('kpp')} /></Field><Field label="ОГРН"><Input inputMode="numeric" maxLength={15} value={form.ogrn} onChange={set('ogrn')} /></Field><Field label="ОКПО"><Input value={form.okpo} onChange={set('okpo')} /></Field>
            <div className="full"><Field label="Юридический адрес"><Input value={form.legalAddr} onChange={set('legalAddr')} /></Field></div>
          </div>
        </CollapseSection>

        <CollapseSection title="Контакты" note="E-mail и телефон">
          <div className="form-grid">
            <Field label="Контактный e-mail" error={errors.email}><Input type="email" value={form.email} onChange={set('email')} error={errors.email} /></Field>
            <Field label="Контактный телефон"><Input type="tel" value={form.phone} onChange={set('phone')} /></Field>
          </div>
        </CollapseSection>

        <CollapseSection title="Расчётный счёт" note="Банк и номер счёта">
          <div className="form-grid">
            <Field label="Номер счёта"><Input value={form.account} onChange={set('account')} /></Field>
            <Field label="Банк"><Input value={form.bank} onChange={set('bank')} /></Field>
          </div>
        </CollapseSection>
      </div>
    </Drawer>
  );
}

Object.assign(window, { PassportModal, FeeDrawer, PassengerDrawer, NewOrgDrawer, CollapseSection });



export { CollapseSection, PASS_DOCTYPES, PassportModal, FeeDrawer, PassengerDrawer, ORG_REGISTRY, NewOrgDrawer };
