import { useAuth } from '../../../shared/auth/auth-context.jsx';
import { SupplierWorkspace } from './SupplierWorkspace.jsx';
import { RegistryTable } from '../../../shared/ui/RegistryTable.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { Statistics, Statistic } from '../../../shared/ui/Statistics.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { InfoNotice } from '../../../shared/ui/InfoNotice.jsx';
import { ProviderSetupFields } from './ProviderSetupFields.jsx';
import { providerDefaults, providerSecrets, publicProviderSettings, providerConnectionState } from '../model/provider-setup.js';
import { SupplierIntegrationJournal } from './SupplierIntegrationJournal.jsx';
import { useState, useEffect } from 'react';
import { Icon } from '../../../shared/icons/index.jsx';
import { Avatar } from '../../../shared/ui/Avatar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { Combobox } from '../../../shared/ui/Combobox.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Pagination } from '../../../shared/ui/Pagination.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { Radio } from '../../../shared/ui/Radio.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { Tabs } from '../../../shared/ui/Tabs.jsx';
import { Th, useSort } from '../../../shared/ui/Table.jsx';
import { Toggle } from '../../../shared/ui/Toggle.jsx';
import { WorkHoursPicker } from '../../../shared/ui/TimePickers.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { AIRLINES, AVIA_MARKUPS, CURRENCIES, ORG_TYPE, SUPPLIER_STATUS, aviaMarkupsFor } from '../../../legacy/data/index.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { AirlineLogo } from '../../services/index.js';
import { PAGE_SIZE } from '../../orders/index.js';
import { communicationsApi } from '../../chats/api.js';
import { documentsApi } from '../../documents/api.js';
import { servicesApi } from '../../services/api.js';
import { suppliersApi } from '../api/suppliersApi.js';
import { workspaceSettingsApi } from '../../settings/api.js';
import { toUiSupplier } from '../model/suppliers.mapper.js';
import { resultsOf } from '../../../shared/api/client.js';
import { currencySymbol, getDefaultCurrency } from '../../../shared/lib/money.js';
import { shortCode } from '../../../shared/lib/short-id.js';
import { ORGANIZATION_TYPE_LABEL, SETTLEMENT_TYPE_LABEL, labelFor } from '../../../shared/constants/backend-labels.js';
import { RU_DATE_TIME } from '../../../shared/lib/datetime.js';

function useSupplierDocuments(s, ext) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!s || !ext) return undefined;
    const controller = new AbortController();
    documentsApi.all({}, controller.signal).then((payload) => {
      const grouped = SUP_DOC_KINDS.reduce((result, kind) => ({ ...result, [kind]: [] }), {});
      resultsOf(payload).filter((doc) => String(doc.supplier || doc.metadata?.supplier_id || '') === String(s.serverId || s.id)).forEach((doc) => {
        const kind = doc.metadata?.supplier_document_kind || 'Прочие файлы';
        if (!grouped[kind]) grouped[kind] = [];
        grouped[kind].push({ name: doc.title, documentId: doc.id, kind });
      });
      ext.docs = grouped;
      ext.stats = { bookings: s.metrics?.bookings ?? 0, issues: s.metrics?.issues ?? 0, refunds: s.metrics?.refunds ?? 0, avgResponse: '—', successRate: '—', lastUsed: s.metrics?.last_used ? new Date(s.metrics.last_used).toLocaleString('ru-RU', RU_DATE_TIME) : '—' };
      refresh((value) => value + 1);
    }).catch((error) => { if (error.name !== 'AbortError') console.error(error); });
    return () => controller.abort();
  }, [s?.serverId, s?.id]);
}




function DocPreviewDrawer({ open, doc, onClose }) {
  const toast = useToast();
  const [ver, setVer] = useState(0);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const loadVersions = async () => {
    const rows = await documentsApi.versions(doc.documentId);
    setVersions(resultsOf(rows).map((version) => ({ ...version, v: `v${version.version}`, date: new Date(version.created_at).toLocaleDateString('ru-RU'), author: version.created_by_name || '', note: version.correction_reason || '', current: version.is_current })));
  };
  useEffect(() => {
    setVer(0); setVersions([]);
    if (!open || !doc?.documentId) return;
    setLoading(true);
    loadVersions().catch((error) => toast(error.message, 'err')).finally(() => setLoading(false));
  }, [open, doc?.documentId]);
  if (!open || !doc) return null;
  const active = versions[ver] || { v: '—' };
  const download = () => {
    if (doc.documentId) window.open(documentsApi.downloadUrl(doc.documentId) + (active.version ? `?file_version=${active.version}` : ''), '_blank', 'noopener');
  };
  const addVersion = async (event) => {
    const file = event.target.files?.[0]; if (!file || !doc.documentId) return;
    try { await documentsApi.addVersion(doc.documentId, file, 'Новая версия договора поставщика'); await loadVersions(); setVer(0); toast('Новая версия загружена', 'ok'); }
    catch (error) { toast(error.message, 'err'); }
    finally { event.target.value = ''; }
  };
  return (
    <Drawer open={open} onClose={onClose} width="min(760px,96vw)"
      title={doc.name} sub={doc.kind + ' · версия ' + active.v}
      footer={<>
        <Button variant="secondary" icon="download" disabled={!doc.documentId} title={!doc.documentId ? 'Файл отсутствует на сервере' : ''} onClick={download}>Скачать {active.v}</Button>
        <label className={'btn btn-secondary' + (!doc.documentId ? ' disabled' : '')} style={{ cursor: doc.documentId ? 'pointer' : 'not-allowed' }}><Icon name="plus" />Загрузить новую версию<input type="file" hidden disabled={!doc.documentId} onChange={addVersion} /></label>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 22 }}>

        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 10 }}>ИСТОРИЯ ВЕРСИЙ</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {versions.map((vs, i) => (
              <button key={i} onClick={() => setVer(i)}
                style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 11, cursor: 'pointer',
                  border: '1px solid ' + (i === ver ? 'var(--blue)' : 'var(--field-line)'),
                  background: i === ver ? 'var(--blue-soft)' : 'var(--surface)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 14 }}>{vs.v}</span>
                  {vs.current && <Pill tone="green">актуальная</Pill>}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>{vs.date} · {vs.author}</div>
                <div style={{ fontSize: 12, color: 'var(--body)', marginTop: 2 }}>{vs.note}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 10 }}>ПРЕДПРОСМОТР</div>
          <div style={{ border: '1px solid var(--line)', borderRadius: 12, background: 'var(--surface-2)', padding: 28, minHeight: 420 }}>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, padding: '32px 34px', boxShadow: 'var(--shadow-card)', minHeight: 360 }}>
              <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginBottom: 4 }}>{doc.name.replace(/\.[a-z]+$/i, '')}</div>
              <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)', marginBottom: 22 }}>Версия {active.v} · {active.date}</div>
              {loading ? <p>Загрузка версий…</p> : active.version ? <iframe title="Файл договора" src={documentsApi.previewUrl(doc.documentId) + `&file_version=${active.version}`} style={{width: '100%', height: 500, border: 0}} /> : <p>Файл отсутствует на сервере</p>}

            </div>
          </div>
        </div>
      </div>
    </Drawer>
  );
}





const SUP_BRAND_COLORS = [
  { fg: '#0e9f6e', bg: '#e6f6ee', bd: '#a5ddc4' },
  { fg: '#2566ff', bg: '#e9f0ff', bd: '#bcd2ff' },
  { fg: '#b45309', bg: '#fdf1dd', bd: '#f1d09c' },
  { fg: '#7c3aed', bg: '#f2ebfe', bd: '#d6c2f8' },
  { fg: '#db2777', bg: '#fde8f1', bd: '#f7bcd6' },
  { fg: '#0891b2', bg: '#e2f5fa', bd: '#abe1ed' },
  { fg: '#4f46e5', bg: '#ecebfd', bd: '#c5c2f6' },
];
function supBrand(name) { let h = 0; const s = String(name || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return SUP_BRAND_COLORS[h % SUP_BRAND_COLORS.length]; }
function SupplierBadge({ name, icon = 'suppliers', size = 'md' }) {
  const c = supBrand(name);
  const pad = size === 'sm' ? '3px 8px' : '5px 11px';
  const fs = size === 'sm' ? 12 : 13.5;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: pad, borderRadius: 9, fontSize: fs, fontWeight: 600, color: c.fg, background: c.bg, border: '1px solid ' + c.bd, width: 'fit-content', lineHeight: 1.2 }}>
      <Icon name={icon} style={{ width: 14, height: 14 }} />{name}
    </span>
  );
}

const SUPPLIER_TYPES = ['API', 'Локальный', 'Консолидатор', 'GDS'];
const SUP_SERVICE_KINDS = ['Авиа', 'ЖД', 'Гостиницы', 'Трансферы', 'Автобусы', 'Туры', 'Страхование', 'Визы', 'Аэроэкспресс', 'Бизнес-залы', 'Прочее'];
const SUP_COMM_METHODS = ['Telegram', 'WhatsApp', 'Email', 'Телефон', 'Чат', 'Макс'];

const SUP_COUNTRIES = ['Кыргызстан', 'Казахстан', 'Россия', 'Узбекистан', 'Таджикистан', 'Турция', 'ОАЭ', 'Другое'];
const SUP_CITIES = {
  'Кыргызстан': ['Бишкек', 'Ош', 'Джалал-Абад', 'Каракол', 'Токмок'],
  'Казахстан': ['Алматы', 'Астана', 'Шымкент', 'Караганда'],
  'Россия': ['Москва', 'Санкт-Петербург', 'Казань', 'Новосибирск', 'Екатеринбург'],
  'Узбекистан': ['Ташкент', 'Самарканд', 'Бухара'],
  'Таджикистан': ['Душанбе', 'Худжанд'],
  'Турция': ['Стамбул', 'Анкара', 'Анталья'],
  'ОАЭ': ['Дубай', 'Абу-Даби', 'Шарджа'],
  'Другое': ['—'],
};
function supCitiesFor(country) { return SUP_CITIES[country] || ['—']; }

const SUP_WORK_HOURS = ['Круглосуточно', 'Пн–Пт 09:00–18:00', 'Пн–Сб 09:00–19:00', 'Пн–Вс 08:00–22:00', 'Пн–Пт 10:00–19:00'];


const SUP_COMM_CONFIG = {
  'Telegram': { field: 'Аккаунт / бот', placeholder: '@username или номер', hint: 'Сообщения из чата уходят в Telegram через бота, ответы возвращаются в тред CRM.' },
  'WhatsApp': { field: 'Номер WhatsApp', placeholder: '+996 700 000 000', hint: 'Через WhatsApp Business API — переписка синхронизируется с чатом заказа.' },
  'Email': { field: 'E-mail', placeholder: 'mail@example.com', hint: 'Письма дублируются в тред чата, ответы подтягиваются обратно.' },
  'Телефон': { field: 'Номер телефона', placeholder: '+996 700 000 000', hint: 'Голосовой канал — звонки фиксируются в истории заказа.' },
  'Чат': { field: null, placeholder: '', hint: 'Внутренний чат CRM — привязка не требуется, поставщик отвечает прямо в системе.' },
  'Макс': { field: 'ID / номер в MAX', placeholder: 'ID или номер в MAX', hint: 'Мессенджер MAX через API — сообщения маршрутизируются в тред чата CRM.' },
};
const SUP_OPS = ['Бронирование', 'Выписка', 'Возврат', 'Обмен', 'Аннуляция', 'Дополнительные услуги'];
const SUP_DOC_KINDS = ['Договор', 'Дополнительные соглашения', 'Реквизиты', 'Сертификаты', 'Прочие файлы'];
const SUP_COMM_TYPES = ['%', 'Фиксированная', 'Смешанная'];
const SUP_SETTLEMENTS = ['Предоплата', 'Депозит', 'Отсрочка', 'По факту'];
const SUP_AUTOMATION = [
  { key: 'auto', label: 'Автоматически участвует в поиске', hint: 'Поставщик опрашивается при каждом поиске' },
  { key: 'manual', label: 'Только ручной запрос', hint: 'Показывается только по запросу оператора' },
  { key: 'reserve', label: 'Использовать как резервного поставщика', hint: 'Подключается, если основные не ответили' },
  { key: 'hidden', label: 'Не показывать при поиске', hint: 'Исключён из выдачи полностью' },
];
const SUP_AUTOMATION_LABEL = SUP_AUTOMATION.reduce((m, a) => (m[a.key] = a.label, m), {});

const SUP_FIN_KEYS = [
  { key: 'commission', label: 'Комиссионное вознаграждение' },
  { key: 'service', label: 'Сервисный сбор' },
  { key: 'exchange', label: 'Сбор за обмен' },
  { key: 'refund', label: 'Сбор за возврат' },
];

const SUP_PRIORITY_SERVICES = ['Авиа', 'ЖД', 'Гостиницы', 'Трансферы'];
const SUP_SEARCH_ORDER = window.SUP_SEARCH_ORDER || (window.SUP_SEARCH_ORDER = {
  'Авиа': ['Sirena', 'NDC', 'Sabre', 'S7 Airlines', 'Emirates'],
  'ЖД': ['УФС', 'ИМ Перевозчика', 'Локальные поставщики'],
  'Гостиницы': ['Ratehawk', 'Островок', 'Локальные поставщики', 'Jannat Hotel'],
  'Трансферы': ['Karimov Transfer', 'Айбек Асылов', 'Локальные поставщики'],
});

function supEmptyFin(kinds) {
  const out = {};
  (kinds && kinds.length ? kinds : SUP_SERVICE_KINDS).forEach((k) => {
    out[k] = {};
    SUP_FIN_KEYS.forEach((f) => { out[k][f.key] = { type: f.key === 'commission' ? 'percent' : 'fixed', value: 0 }; });
  });
  return out;
}



const SUP_EXT = window.SUP_EXT || (window.SUP_EXT = {});
const SUP_KIND_LABEL = {
  avia: 'Авиа',
  rail: 'ЖД',
  hotel: 'Гостиницы',
  transfer: 'Трансферы',
  bus: 'Автобусы',
  tour: 'Туры',
  insurance: 'Страхование',
  visa: 'Визы',
  aeroexpress: 'Аэроэкспресс',
  lounge: 'Бизнес-залы',
  other: 'Прочее',
};
// Виды услуг приходят кодами ('avia'), а в старых записях — русскими словами
// в единственном числе. Приводим и то, и другое к одному русскому написанию,
// иначе в таблице соседствуют «Авиа» и «tour».
const SUP_KIND_SYNONYM = {
  'Отель': 'Гостиницы',
  'Гостиница': 'Гостиницы',
  'Трансфер': 'Трансферы',
  'Автобус': 'Автобусы',
  'Тур': 'Туры',
  'Страховка': 'Страхование',
  'Виза': 'Визы',
  'Бизнес-зал': 'Бизнес-залы',
  'Бизнес зал': 'Бизнес-залы',
  'Лаундж': 'Бизнес-залы',
  'Лаунж': 'Бизнес-залы',
  'VIP-зал': 'Бизнес-залы',
  'VIP-залы': 'Бизнес-залы',
  'Аэроэкспрессы': 'Аэроэкспресс',
  'Другое': 'Прочее',
};
function supKindLabel(kind) {
  if (!kind) return '';
  const byCode = SUP_KIND_LABEL[String(kind).toLowerCase()];
  const value = byCode || kind;
  return SUP_KIND_SYNONYM[value] || value;
}
function supplierKinds(s) {
  const raw = Array.isArray(s.service_kinds) && s.service_kinds.length ? s.service_kinds : [s.service];
  return raw.map(supKindLabel).filter(Boolean);
}
function supExt(s) {
  if (s.ext) return s.ext;
  if (!SUP_EXT[s.no]) {
    const automation = s.automation_capabilities || {};
    const isApi = s.type === 'Глобальный' || Boolean(automation.adapter || automation.api_url);
    const kinds = supplierKinds(s);
    const fin = supEmptyFin(kinds);
    const comm = Array.isArray(s.communication_methods) ? s.communication_methods.filter(Boolean) : [];
    const commBind = {};
    if (s.email) commBind.Email = s.email;
    if (s.phone) commBind['Телефон'] = s.phone;
    SUP_EXT[s.no] = {
      supType: isApi ? 'API' : 'Локальный',
      kinds,
      priority: automation.priority || '',
      useDefault: Boolean(automation.use_default),
      country: Array.isArray(s.countries) && s.countries[0] ? s.countries[0] : '',
      city: Array.isArray(s.cities) && s.cities[0] ? s.cities[0] : '',
      api: {
        url: automation.api_url || '',
        apiKey: '', login: '', password: '', token: '',
        version: automation.api_version || '', status: automation.adapter ? 'Требует проверки' : 'Не настроено', lastSync: '',
      },
      local: { contact: s.contact_person || '', comm, commBind, processing: '', hours: s.work_hours || '' },
      // commType — тип комиссии (SUP_COMM_TYPES), а не тип взаиморасчётов:
      // раньше сюда попадал settlement_type и сводка показывала «0 % + сборы».
      fin: { currency: s.currency, commType: '%', commValue: 0, vat: 'Без НДС', settlement: labelFor(SETTLEMENT_TYPE_LABEL, s.settlement_type, ''), payTerm: '', perService: fin },
      ops: SUP_OPS.reduce((result, operation) => ({ ...result, [operation]: Boolean(automation.operations?.[operation]) }), {}),
      automation: automation.search_mode || 'manual',
      searchPriority: automation.search_priority || {},
      sla: {
        responseMinutes: automation.sla?.response_minutes || '',
        confirmationHours: automation.sla?.confirmation_hours || '',
      },
      stats: { bookings: s.metrics?.bookings ?? 0, issues: s.metrics?.issues ?? 0, refunds: s.metrics?.refunds ?? 0, avgResponse: '—', successRate: '—', lastUsed: s.metrics?.last_used ? new Date(s.metrics.last_used).toLocaleString('ru-RU', RU_DATE_TIME) : '—' },
      docs: SUP_DOC_KINDS.reduce((result, kind) => ({ ...result, [kind]: [] }), {}),

      legal: {
        inn: s.tax_id || '', kpp: '', ogrn: '', okpo: '', legalName: s.org, legalForm: s.orgType || '',
        director: '', address: '', phone: s.phone || '', email: s.email || '', vat: 'Без НДС',
        bank: '', bik: '', account: '', corr: '',
        contractNo: s.contract_number || '', contractDate: '', signedBy: '', filled: Boolean(s.tax_id || s.contract_number || s.phone || s.email),
      },
    };
  }
  return SUP_EXT[s.no];
}

function supLookupByInn(inn, ext, s) {
  return { ...ext.legal, inn: String(inn || '') };
}
function supFinSummary(ext) {
  return ext.fin.commType === '%' ? ext.fin.commValue + ' %' : ext.fin.commType === 'Фиксированная' ? ext.fin.commValue + ' ' + currencySymbol(ext.fin.currency) : ext.fin.commValue + ' % + сборы';
}



function AviaMarkupEditor({ supplierName, supplierId }) {
  const toast = useToast();
  const [cfg, setCfg] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { suppliersApi.aviaMarkups(supplierId).then((result) => setCfg(result.value)).catch((error) => toast(error.message, 'err')); }, [supplierId]);
  const saveMarkups = async () => { setSaving(true); try { await suppliersApi.saveAviaMarkups(supplierId, cfg); AVIA_MARKUPS[supplierName] = structuredClone(cfg); toast('Наценки сохранены', 'ok'); } catch (error) { toast(error.message, 'err'); } finally { setSaving(false); } };
  const [addAir, setAddAir] = useState('');
  const airCodes = Object.keys(cfg);
  const available = Object.keys(AIRLINES).filter((c) => !cfg[c]);

  const persist = (next) => setCfg(next);
  const addAirline = () => { if (!addAir) return; persist({ ...cfg, [addAir]: { domestic: { type: 'percent', value: 0 }, intl: { type: 'percent', value: 0 }, routes: [] } }); setAddAir(''); toast('Добавлена ' + AIRLINES[addAir].name, 'ok'); };
  const removeAirline = (code) => { const n = { ...cfg }; delete n[code]; persist(n); };
  const setBucket = (code, bucket, patch) => persist({ ...cfg, [code]: { ...cfg[code], [bucket]: { ...cfg[code][bucket], ...patch } } });
  const addRoute = (code) => persist({ ...cfg, [code]: { ...cfg[code], routes: [...(cfg[code].routes || []), { from: '', to: '', type: 'fixed', value: 0 }] } });
  const setRoute = (code, i, patch) => persist({ ...cfg, [code]: { ...cfg[code], routes: cfg[code].routes.map((r, j) => (j === i ? { ...r, ...patch } : r)) } });
  const removeRoute = (code, i) => persist({ ...cfg, [code]: { ...cfg[code], routes: cfg[code].routes.filter((_, j) => j !== i) } });


  const bucketRow = (code, bucket, label) => {
    const b = cfg[code][bucket];
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ flex: 1, minWidth: 130, fontSize: 13, color: 'var(--body)' }}>{label}</span>
        <div className="seg-toggle" style={{ width: 150 }}>
          <button className={'seg-btn' + (b.type === 'percent' ? ' active' : '')} onClick={() => setBucket(code, bucket, { type: 'percent' })}>%</button>
          <button className={'seg-btn' + (b.type === 'fixed' ? ' active' : '')} onClick={() => setBucket(code, bucket, { type: 'fixed' })}>Фикс.</button>
        </div>
        <div style={{ width: 110 }}><Input type="number" value={b.value} onChange={(e) => setBucket(code, bucket, { value: parseFloat(e.target.value) || 0 })} /></div>
        <span style={{ width: 18, color: 'var(--muted)', fontSize: 13 }}>{b.type === 'percent' ? '%' : currencySymbol()}</span>
      </div>
    );
  };

  return (
    <div>
      <InfoNotice icon="alertCircle" style={{ marginBottom: 14 }}>
        Наценка задаётся по авиакомпании и маршруту. Базовые строки — внутри РФ и международные; точечные маршруты имеют приоритет. Наценка отражается в поиске уже с надбавкой.
      </InfoNotice>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {airCodes.length === 0 && <div className="card card-pad" style={{ color: 'var(--muted)' }}>Надбавки не заданы. Добавьте авиакомпанию ниже.</div>}
        {airCodes.map((code) => (
          <div className="card card-pad" key={code}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <AirlineLogo code={code} size="sm" />
              <div style={{ flex: 1, fontWeight: 700, color: 'var(--ink)' }}>{AIRLINES[code].name}</div>
              <Button variant="ghost" size="sm" icon="trash" onClick={() => removeAirline(code)}>Убрать</Button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {bucketRow(code, 'domestic', 'Внутри РФ')}
              {bucketRow(code, 'intl', 'Международные')}
            </div>
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Точечные маршруты</span>
                <Button variant="ghost" size="sm" icon="plus" onClick={() => addRoute(code)}>Маршрут</Button>
              </div>
              {(cfg[code].routes || []).length === 0 && <div style={{ fontSize: 12, color: 'var(--muted-2)' }}>Нет точечных маршрутов.</div>}
              {(cfg[code].routes || []).map((r, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <div style={{ width: 74 }}><Input value={r.from} onChange={(e) => setRoute(code, i, { from: e.target.value.toUpperCase() })} placeholder="FRU" /></div>
                  <Icon name="chevRight" style={{ width: 14, height: 14, color: 'var(--muted-2)' }} />
                  <div style={{ width: 74 }}><Input value={r.to} onChange={(e) => setRoute(code, i, { to: e.target.value.toUpperCase() })} placeholder="IST" /></div>
                  <div className="seg-toggle" style={{ width: 130 }}>
                    <button className={'seg-btn' + (r.type === 'percent' ? ' active' : '')} onClick={() => setRoute(code, i, { type: 'percent' })}>%</button>
                    <button className={'seg-btn' + (r.type === 'fixed' ? ' active' : '')} onClick={() => setRoute(code, i, { type: 'fixed' })}>Фикс.</button>
                  </div>
                  <div style={{ width: 90 }}><Input type="number" value={r.value} onChange={(e) => setRoute(code, i, { value: parseFloat(e.target.value) || 0 })} /></div>
                  <button className="icon-btn" onClick={() => removeRoute(code, i)}><Icon name="trash" /></button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Button icon="check" disabled={saving} onClick={saveMarkups}>Сохранить наценки</Button>
      {available.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
          <div style={{ width: 240 }}>
            <Select placeholder="Добавить авиакомпанию…" options={available.map((c) => ({ value: c, label: AIRLINES[c].name }))} value={addAir} onChange={(e) => setAddAir(e.target.value)} />
          </div>
          <Button variant="secondary" size="sm" icon="plus" disabled={!addAir} onClick={addAirline}>Добавить</Button>
        </div>
      )}
    </div>
  );
}


function SupplierFinEditor({ ext, onSaved, onSaveSettings }) {
  const toast = useToast();
  const kinds = ext.kinds.length ? ext.kinds : SUP_SERVICE_KINDS.slice(0, 1);
  const [kind, setKind] = useState(kinds[0]);
  const [fin, setFin] = useState(() => JSON.parse(JSON.stringify(ext.fin)));
  const [saving, setSaving] = useState(false);
  const setBase = (k, v) => setFin((f) => ({ ...f, [k]: v }));
  const setFee = (svc, key, patch) => setFin((f) => {
    const per = JSON.parse(JSON.stringify(f.perService));
    if (!per[svc]) per[svc] = supEmptyFin([svc])[svc];
    per[svc][key] = { ...per[svc][key], ...patch };
    return { ...f, perService: per };
  });
  const save = async () => {
    setSaving(true);
    try {
      const next = { ...ext, fin: JSON.parse(JSON.stringify(fin)) };
      if (onSaveSettings) await onSaveSettings(next);
      ext.fin = next.fin;
      onSaved && onSaved();
      toast('Финансовые условия сохранены', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сохранить финансовые условия', 'err'); }
    finally { setSaving(false); }
  };
  const fees = fin.perService[kind] || supEmptyFin([kind])[kind];

  return (
    <div>
      <div className="form-grid" style={{ marginBottom: 16 }}>
        <Field label="Валюта расчетов"><Select options={CURRENCIES.map((c) => c.code)} value={fin.currency} onChange={(e) => setBase('currency', e.target.value)} /></Field>
        <Field label="Тип комиссии"><Select options={SUP_COMM_TYPES} value={fin.commType} onChange={(e) => setBase('commType', e.target.value)} /></Field>
        <Field label="Размер комиссии"><Input type="number" value={fin.commValue} onChange={(e) => setBase('commValue', parseFloat(e.target.value) || 0)} /></Field>
        <Field label="НДС"><Select options={['Без НДС', '12%', '20%']} value={fin.vat} onChange={(e) => setBase('vat', e.target.value)} /></Field>
        <Field label="Способ взаиморасчетов"><Select options={SUP_SETTLEMENTS} value={fin.settlement} onChange={(e) => setBase('settlement', e.target.value)} /></Field>
        <Field label="Срок оплаты" hint="дней"><Input type="number" min="0" value={typeof fin.payTerm === 'number' ? fin.payTerm : parseInt(fin.payTerm) || 0} onChange={(e) => setBase('payTerm', parseInt(e.target.value) || 0)} placeholder="напр. 10" /></Field>
      </div>

      <div style={{ fontWeight: 700, color: 'var(--ink)', marginBottom: 6 }}>Сборы по видам услуг</div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>Комиссии, сервисные сборы, сборы за обмен и возврат настраиваются отдельно по каждому виду услуг — одна карточка поставщика для всех сценариев.</div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        {kinds.map((k) => <button key={k} className={'tab' + (kind === k ? ' active' : '')} onClick={() => setKind(k)}>{k}</button>)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {SUP_FIN_KEYS.map((f) => {
          const fee = fees[f.key];
          return (
            <div key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              <span style={{ flex: 1, minWidth: 170, fontSize: 13, color: 'var(--body)' }}>{f.label}</span>
              <div className="seg-toggle" style={{ width: 150 }}>
                <button className={'seg-btn' + (fee.type === 'percent' ? ' active' : '')} onClick={() => setFee(kind, f.key, { type: 'percent' })}>%</button>
                <button className={'seg-btn' + (fee.type === 'fixed' ? ' active' : '')} onClick={() => setFee(kind, f.key, { type: 'fixed' })}>Фикс.</button>
              </div>
              <div style={{ width: 110 }}><Input type="number" value={fee.value} onChange={(e) => setFee(kind, f.key, { value: parseFloat(e.target.value) || 0 })} /></div>
              <span style={{ width: 26, color: 'var(--muted)', fontSize: 13 }}>{fee.type === 'percent' ? '%' : fin.currency}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <Button icon="check" disabled={saving} onClick={save}>{saving ? 'Сохранение…' : 'Сохранить условия'}</Button>
      </div>
    </div>
  );
}


function SupplierSearchEditor({ ext, supplierName, onSaveSettings }) {
  const toast = useToast();
  const [auto, setAuto] = useState(ext.automation);
  const [prio, setPrio] = useState({ ...ext.searchPriority });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const next = { ...ext, automation: auto, searchPriority: { ...prio } };
      if (onSaveSettings) await onSaveSettings(next);
      ext.automation = next.automation;
      ext.searchPriority = next.searchPriority;
      toast('Настройки поиска сохранены', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сохранить настройки поиска', 'err'); }
    finally { setSaving(false); }
  };
  return (
    <div>
      <div style={{ fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>Автоматизация</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
        {SUP_AUTOMATION.map((a) => (
          <button key={a.key} onClick={() => setAuto(a.key)}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', borderRadius: 12, border: '1px solid ' + (auto === a.key ? 'var(--blue)' : 'var(--field-line)'), background: auto === a.key ? 'var(--blue-soft)' : 'var(--surface-2)', cursor: 'pointer', textAlign: 'left' }}>
            <Radio on={auto === a.key} interactive={false} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{a.label}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{a.hint}</div>
            </div>
          </button>
        ))}
      </div>

      <div style={{ fontWeight: 700, color: 'var(--ink)', marginBottom: 6 }}>Приоритет поиска по видам услуг</div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>1 — наивысший. По этим приоритетам система автоматически выбирает поставщика при поиске.</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 420 }}>
        {SUP_PRIORITY_SERVICES.map((svc) => (
          <div key={svc} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, fontSize: 13, color: 'var(--body)' }}>Приоритет по: {svc}</span>
            <div style={{ width: 110 }}>
              <Input type="number" min="1" value={prio[svc] != null ? prio[svc] : ''} placeholder="—"
                onChange={(e) => setPrio((p) => ({ ...p, [svc]: e.target.value === '' ? null : Math.max(1, parseInt(e.target.value) || 1) }))} />
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <Button icon="check" disabled={saving} onClick={save}>{saving ? 'Сохранение…' : 'Сохранить'}</Button>
      </div>
    </div>
  );
}


const SUP_PRIORITY_KIND_CODE = { 'Авиа': 'avia', 'ЖД': 'rail', 'Гостиницы': 'hotel', 'Трансферы': 'transfer' };

function SearchPriorityModal({ open, onClose, suppliers = [] }) {
  const toast = useToast();
  const [svc, setSvc] = useState(SUP_PRIORITY_SERVICES[0]);
  const [order, setOrder] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    setLoading(true);
    suppliersApi.searchPriorities(controller.signal)
      .then((payload) => {
        const saved = resultsOf(payload);
        const next = {};
        SUP_PRIORITY_SERVICES.forEach((service) => {
          const eligible = suppliers.filter((supplier) => supplier.status === 'Активный' && supplierKinds(supplier).includes(service));
          const byId = new Map(eligible.map((supplier) => [String(supplier.serverId || supplier.id), supplier]));
          const configured = saved.find((item) => item.service_kind === SUP_PRIORITY_KIND_CODE[service]);
          const configuredRows = (configured?.ordered_suppliers || []).map((id) => byId.get(String(id))).filter(Boolean);
          const configuredIds = new Set(configuredRows.map((supplier) => String(supplier.serverId || supplier.id)));
          next[service] = [...configuredRows, ...eligible.filter((supplier) => !configuredIds.has(String(supplier.serverId || supplier.id)))];
        });
        setOrder(next);
      })
      .catch((error) => { if (error.name !== 'AbortError') toast(error.message || 'Не удалось загрузить приоритеты', 'err'); })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [open, suppliers]);
  if (!open) return null;
  const move = (i, d) => setOrder((o) => {
    const list = [...(o[svc] || [])];
    const j = i + d;
    if (j < 0 || j >= list.length) return o;
    [list[i], list[j]] = [list[j], list[i]];
    return { ...o, [svc]: list };
  });
  const save = async () => {
    setSaving(true);
    try {
      await Promise.all(SUP_PRIORITY_SERVICES.map((service) => {
        const rows = order[service] || [];
        return suppliersApi.saveSearchPriority({
          service_kind: SUP_PRIORITY_KIND_CODE[service],
          ordered_suppliers: rows.map((supplier) => supplier.serverId || supplier.id),
          fallback_supplier: rows.length ? (rows[rows.length - 1].serverId || rows[rows.length - 1].id) : null,
          conditions: { configured_from: 'crm_ui' },
          is_active: true,
        });
      }));
      Object.assign(SUP_SEARCH_ORDER, Object.fromEntries(SUP_PRIORITY_SERVICES.map((service) => [service, (order[service] || []).map((supplier) => supplier.name)])));
      toast('Порядок поиска сохранён', 'ok');
      onClose();
    } catch (error) { toast(error.message || 'Не удалось сохранить порядок поиска', 'err'); }
    finally { setSaving(false); }
  };
  return (
    <Drawer open={open} onClose={onClose} title="Приоритеты поиска" sub="Порядок, в котором система опрашивает поставщиков при автоматическом подборе"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <Button icon="check" disabled={saving} onClick={save}>{saving ? 'Сохранение…' : 'Сохранить порядок'}</Button>
      </>}>
        <Tabs tabs={SUP_PRIORITY_SERVICES.map((s) => ({ key: s, label: s }))} value={svc} onChange={setSvc} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
          {loading ? <div style={{ color: 'var(--muted)' }}>Загрузка поставщиков…</div> : (order[svc] || []).map((supplier, i) => (
            <div key={supplier.serverId || supplier.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 12, border: '1px solid var(--field-line)', background: 'var(--surface)' }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, background: i === 0 ? 'var(--blue)' : 'var(--surface-2)', color: i === 0 ? '#fff' : 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>{i + 1}</span>
              <span style={{ flex: 1, fontWeight: 600, color: 'var(--ink)' }}>{supplier.name}</span>
              <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} style={i === 0 ? { opacity: .35 } : null}><Icon name="chevUp" /></button>
              <button className="icon-btn" disabled={i === (order[svc] || []).length - 1} onClick={() => move(i, 1)} style={i === (order[svc] || []).length - 1 ? { opacity: .35 } : null}><Icon name="chevDown" /></button>
            </div>
          ))}
          {!loading && !(order[svc] || []).length && <EmptyState icon="suppliers" title="Нет активных поставщиков этого типа" sub="Сначала добавьте поставщика и укажите соответствующий вид услуг" />}
        </div>
    </Drawer>
  );
}

const SUP_TABS = [
  { key: 'work', label: 'Работа с поставщиком', icon: 'briefcase' },
  { key: 'general', label: 'Общие данные', icon: 'user' },
  { key: 'legal', label: 'Реквизиты', icon: 'bank' },
  { key: 'contacts', label: 'Контакты', icon: 'contacts' },
  { key: 'finance', label: 'Финансовые условия', icon: 'finance' },
  { key: 'search', label: 'Для поиска', icon: 'search' },
  { key: 'stats', label: 'Статистика', icon: 'pie' },
  { key: 'markups', label: 'Надбавки / таксы', icon: 'calc', airlineOnly: true },
  { key: 'api', label: 'Подключение / API', icon: 'api' },
  { key: 'api-logs', label: 'API-логи', icon: 'api' },
  { key: 'api-errors', label: 'Ошибки', icon: 'sla' },
  { key: 'sla', label: 'SLA', icon: 'sla' },
  { key: 'docs', label: 'Документы', icon: 'docs' },
];



function SupplierLegalField({ form, change, label, k, wide, ph }) {
  return <div style={{ gridColumn: wide ? '1 / -1' : 'auto' }}><Field label={label}><Input value={form[k] || ''} onChange={change(k)} placeholder={ph} /></Field></div>;
}

function SupplierLegalEditor({ s, ext, onSaveSettings }) {
  const toast = useToast();
  const [, force] = useState(0);
  const [f, setF] = useState(() => ({ ...ext.legal }));
  // Блок «Договор и взаиморасчёты» раньше писал прямо в ext.fin и перерисовывал
  // компонент вручную: на сервер значение уходило только при сохранении другого
  // блока, а после ухода со страницы молча возвращалось к прежнему. Держим его
  // в состоянии и сохраняем вместе с реквизитами.
  const [fin, setFin] = useState(() => ({ ...ext.fin }));
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const setFinField = (k, v) => setFin((p) => ({ ...p, [k]: v }));
  const lookup = () => {
    if (!f.inn || String(f.inn).replace(/\D/g, '').length < 6) { toast('Введите ИНН (не менее 6 цифр)', 'err'); return; }
    setF(supLookupByInn(f.inn, ext, s));
    toast('ИНН принят. Проверьте и заполните остальные реквизиты вручную.', 'ok');
  };
  const save = async () => {
    setSaving(true);
    try {
      const next = { ...ext, legal: { ...f, filled: true }, fin: { ...ext.fin, ...fin } };
      if (onSaveSettings) await onSaveSettings(next);
      ext.legal = next.legal;
      ext.fin = next.fin;
      force((v) => v + 1);
      toast('Реквизиты поставщика сохранены', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сохранить реквизиты поставщика', 'err'); }
    finally { setSaving(false); }
  };

  return (
    <div>

      <div className="card card-pad" style={{ marginBottom: 16, background: 'var(--surface-2)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}><Field label="ИНН" hint="Введите ИНН; реквизиты сохраняются только после ручной проверки"><Input value={f.inn || ''} onChange={set('inn')} leadIcon="bank" placeholder="Напр. 02208201810045" /></Field></div>
          <Button icon="api" disabled={busy} onClick={lookup}>{busy ? 'Проверка…' : 'Принять ИНН'}</Button>
          {f.filled && <Pill tone="green"><Icon name="check" style={{ width: 12, height: 12, verticalAlign: -2 }} /> данные сохранены</Pill>}
        </div>
      </div>


      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', margin: '4px 0 10px' }}>Юридические данные</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div><Field label="Форма"><Select options={['ОсОО', 'ЗАО', 'ОАО', 'ИП', 'АО', 'ООО', 'Филиал']} value={f.legalForm || 'ОсОО'} onChange={set('legalForm')} /></Field></div>
        <SupplierLegalField form={f} change={set} label="Юридическое название" k="legalName" />
        <SupplierLegalField form={f} change={set} label="КПП" k="kpp" />
        <SupplierLegalField form={f} change={set} label="ОГРН / ОГРНИП" k="ogrn" />
        <SupplierLegalField form={f} change={set} label="ОКПО" k="okpo" />
        <div><Field label="НДС"><Select options={['Без НДС', '12%', '20%']} value={f.vat || 'Без НДС'} onChange={set('vat')} /></Field></div>
        <SupplierLegalField form={f} change={set} label="Директор / подписант" k="director" />
        <SupplierLegalField form={f} change={set} label="Юридический адрес" k="address" wide />
        <SupplierLegalField form={f} change={set} label="Телефон" k="phone" />
        <SupplierLegalField form={f} change={set} label="E-mail" k="email" />
      </div>


      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', margin: '18px 0 10px' }}>Банк и расчётный счёт</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <SupplierLegalField form={f} change={set} label="Банк" k="bank" />
        <SupplierLegalField form={f} change={set} label="БИК" k="bik" />
        <SupplierLegalField form={f} change={set} label="Расчётный счёт" k="account" />
        <SupplierLegalField form={f} change={set} label="Корреспондентский счёт" k="corr" />
      </div>


      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', margin: '18px 0 10px' }}>Договор и взаиморасчёты</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <SupplierLegalField form={f} change={set} label="Номер договора" k="contractNo" ph="№ 2025-014" />
        <SupplierLegalField form={f} change={set} label="Дата договора" k="contractDate" ph="14.01.2025" />
        <SupplierLegalField form={f} change={set} label="Подписант со стороны компании" k="signedBy" />
        <div><Field label="Взаиморасчёты"><Select options={['Предоплата', 'Депозит', 'Отсрочка', 'По факту']} value={fin.settlement} onChange={(e) => setFinField('settlement', e.target.value)} /></Field></div>
        <div><Field label="Срок оплаты (дней)"><Input value={typeof fin.payTerm === 'number' ? fin.payTerm : (fin.payTerm || '')} onChange={(e) => setFinField('payTerm', e.target.value === '' ? '' : (parseInt(e.target.value) || 0))} /></Field></div>
        <div><Field label="Валюта расчёта"><Select options={(typeof CURRENCIES !== 'undefined' ? CURRENCIES.map((c) => c.code) : ['USD', 'EUR', 'RUB', 'KGS'])} value={fin.currency} onChange={(e) => setFinField('currency', e.target.value)} /></Field></div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
        <Button icon="check" disabled={saving} onClick={save}>{saving ? 'Сохранение…' : 'Сохранить реквизиты'}</Button>
      </div>
    </div>
  );
}


function SupplierTabBody({ s, ext, tab, onNavigate, onOpenOrder, isAirline, apiStatus, connectionResult, checkConn, setPreviewDoc, toast, onSaveSettings }) {
  const [, forceDocs] = useState(0);
  const uploadDocument = async (kind, event) => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      const created = await documentsApi.upload(file, { kind: 'contract', title: file.name, source: 'upload', metadata: { supplier_id: s.serverId || s.id, supplier_name: s.name, supplier_document_kind: kind } });
      ext.docs[kind] = [...(ext.docs[kind] || []), { name: created.title, documentId: created.id, kind, versions: [{ v: `v${created.current_version || 1}`, date: new Date().toLocaleDateString('ru-RU'), author: 'CRM', note: 'Загрузка из карточки поставщика', current: true }] }];
      forceDocs((value) => value + 1); toast('Документ поставщика загружен', 'ok');
    } catch (error) { toast(error.message, 'err'); }
    finally { event.target.value = ''; }
  };
  return (
    <>
      {tab === 'work' && <SupplierWorkspace supplierId={s.serverId || s.id} onNavigate={onNavigate} onOpenOrder={onOpenOrder} />}
      {tab === 'general' && (
        <div className="kv">
          {[['Поставщик', s.name], ['Тип поставщика', ext.supType], ['Вид услуг', ext.kinds.join(', ')],
            ['Организация', s.org], ['Тип организации', s.orgType || '—'],
            ['Страна / город', ext.country + ', ' + ext.city],
            ['Приоритет поставщика', String(ext.priority)],
            ['Использовать по умолчанию', ext.useDefault ? 'Да' : 'Нет'],
            ['Статус', s.status],
            ['Валюта расчета', ext.fin.currency],
            ext.ops ? ['Поддерживаемые операции', Object.keys(ext.ops).filter((o) => ext.ops[o]).join(', ') || '—'] : null,
            ext.automation ? ['Автоматизация', (SUP_AUTOMATION.find((a) => a.key === ext.automation) || {}).label || ext.automation] : null,
          ].filter(Boolean).map(([k, v], i) => (
            <div className="kv-row" key={i}><span className="k">{k}</span><span className="v">{v}</span></div>
          ))}
        </div>
      )}
      {tab === 'legal' && <SupplierLegalEditor s={s} ext={ext} onSaveSettings={onSaveSettings} />}
      {tab === 'contacts' && (
        <div>
          <div className="kv">
            {[['Контактное лицо', ext.local.contact],
              ['Время обработки заявок', (typeof ext.local.processing === 'number' ? ext.local.processing + ' мин' : ext.local.processing)],
              ['Часы работы', ext.local.hours],
              ['Адрес', ext.legal.address]].map(([k, v], i) => (
              <div className="kv-row" key={i}><span className="k">{k}</span><span className="v">{v || '—'}</span></div>
            ))}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', margin: '16px 0 8px' }}>Каналы связи (привязка мессенджеров)</div>
          {ext.local.comm.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {ext.local.comm.map((m) => {
              const cfg = SUP_COMM_CONFIG[m] || {};
              const bind = (ext.local.commBind && ext.local.commBind[m]) || (cfg.field ? '—' : 'встроенный чат CRM');
              const connected = bind && bind !== '—';
              return (
                <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--field-line)' }}>
                  <span style={{ width: 90, fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{m}</span>
                  <span style={{ flex: 1, fontSize: 13, color: 'var(--body)' }}>{bind}</span>
                  <Pill tone={connected ? 'green' : 'gray'}>{connected ? 'указан' : 'не указан'}</Pill>
                </div>
              );
            })}
          </div> : <EmptyState icon="chat" title="Каналы связи не указаны" sub="Добавьте контакты поставщика в backend или настройках карточки" />}
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
            <Icon name="chat" style={{ width: 14, height: 14, color: 'var(--blue)', flexShrink: 0, marginTop: 1 }} />
            Сообщения из чата заказа уходят поставщику через привязанный канал, ответы возвращаются в тот же тред CRM.
          </div>
        </div>
      )}
      {tab === 'finance' && <SupplierFinEditor ext={ext} onSaveSettings={onSaveSettings} />}
      {tab === 'search' && <SupplierSearchEditor ext={ext} supplierName={s.name} onSaveSettings={onSaveSettings} />}
      {tab === 'stats' && (
        <div>
          <Statistics label="Статистика поставщика" columns={2} style={{ marginBottom: 16 }}>
            {[['Бронирований', ext.stats.bookings], ['Выписок', ext.stats.issues], ['Возвратов', ext.stats.refunds],
              ['Среднее время ответа', ext.stats.avgResponse], ['Успешных бронирований', ext.stats.successRate], ['Последнее использование', ext.stats.lastUsed]].map(([l, v], i) => (
              <Statistic key={l} label={l} value={v} />
            ))}
          </Statistics>
          <EmptyState icon="chart" title="Динамика по дням пока не загружена" sub="График появится после появления временного ряда в backend" />
        </div>
      )}
      {tab === 'markups' && isAirline && <AviaMarkupEditor supplierName={s.name} supplierId={s.serverId || s.id} />}
      {tab === 'api' && (
        <div>
          <div className="kv">
            {[['URL API', ext.api.url || 'Управляется адаптером поставщика'], ['Адаптер', ext.api.provider_adapter || '—'], ['Окружение', ext.api.environment || '—'],
              ['Версия API', ext.api.version], ['Последняя проверка', ext.api.lastSync && !Number.isNaN(new Date(ext.api.lastSync).getTime()) ? new Date(ext.api.lastSync).toLocaleString('ru-RU') : 'Не проверено']].map(([k, v], i) => (
              <div className="kv-row" key={i}><span className="k">{k}</span><span className="v" style={{ maxWidth: 280, wordBreak: 'break-all' }}>{v}</span></div>
            ))}
            <div className="kv-row"><span className="k">Статус подключения</span><span className="v">
              <Pill tone={apiStatus ? (apiStatus === 'ok' ? 'green' : apiStatus === 'configured' ? 'amber' : apiStatus === 'checking' ? 'gray' : 'red') : (ext.api.status === 'Подключено' ? 'green' : 'gray')}>{apiStatus === 'checking' ? 'Проверка…' : apiStatus === 'ok' ? 'Подключено' : apiStatus === 'configured' ? 'Реквизиты настроены' : apiStatus === 'error' ? 'Ошибка проверки' : ext.api.status}</Pill>
            </span></div>
          </div>
          {connectionResult?.checked?.map((check) => <div key={check.credential_id} className="kv" style={{ marginTop: 10 }}>
            {[['Окружение', check.environment], ['Проверено', new Date(check.verified_at).toLocaleString('ru-RU')], ['Время ответа', `${check.latency_ms ?? '—'} мс`], ['Результат', check.message]].map(([label, value]) => <div className="kv-row" key={label}><span className="k">{label}</span><span className="v">{value}</span></div>)}
          </div>)}
          <div className="card card-pad" style={{ marginTop: 18, background: 'var(--surface-2)' }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>Как поставщик участвует в работе CRM</div>
            <div style={{ display: 'grid', gap: 7, fontSize: 13, color: 'var(--body)' }}>
              <div><b>1.</b> Реквизиты хранятся зашифрованно и не выводятся обратно в интерфейс.</div>
              <div><b>2.</b> Проверка подтверждает, что адаптер установлен и доступ к нему настроен.</div>
              <div><b>3.</b> Активный поставщик участвует в поиске согласно вкладке «Поиск и приоритет».</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <Button variant="secondary" icon="zap" disabled={apiStatus === 'checking'} onClick={checkConn}>{apiStatus === 'checking' ? 'Проверка…' : 'Проверить подключение'}</Button>
          </div>

        </div>
      )}
      {tab === 'api-logs' && <SupplierIntegrationJournal supplierId={s.serverId || s.id} mode="logs" />}
      {tab === 'api-errors' && <SupplierIntegrationJournal supplierId={s.serverId || s.id} mode="incidents" />}
      {tab === 'sla' && (
        <div className="kv">
          {[['Время ответа (мин)', ext.sla?.responseMinutes], ['Дедлайн подтверждения (часы)', ext.sla?.confirmationHours], ['Каналы уведомлений', ext.local.comm.join(', ')], ['Приоритет поставщика', String(ext.priority || '')], ['Условия оплаты', [ext.fin.settlement, typeof ext.fin.payTerm === 'number' ? ext.fin.payTerm + ' дн.' : ext.fin.payTerm].filter(Boolean).join(' · ')]].map(([k, v], i) => (
            <div className="kv-row" key={i}><span className="k">{k}</span><span className="v" style={{ maxWidth: 240 }}>{v || '—'}</span></div>
          ))}
        </div>
      )}
      {tab === 'docs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {SUP_DOC_KINDS.map((kind) => (
            <div key={kind}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 }}>{kind}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(ext.docs[kind] || []).map((d, i) => {
                  const document = typeof d === 'string' ? { name: d, kind } : d;
                  return <button key={document.documentId || i} className="doc-chip" onClick={() => setPreviewDoc(document)} title="Открыть предпросмотр с историей версий">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Icon name="docs" />{document.name}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--blue)', fontSize: 12.5, fontWeight: 600 }}><Icon name="eye" style={{ width: 15, height: 15 }} />Предпросмотр</span>
                  </button>;
                })}
                <label className="doc-chip" style={{ borderStyle: 'dashed', color: 'var(--blue)', cursor: 'pointer' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="plus" />Загрузить</span>
                  <input type="file" hidden onChange={(event) => uploadDocument(kind, event)} />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}



function SupplierCard({ supplier, onBack, onOpenOrder, onOpenChat, onNavigate }) {
  const { user: supplierAccessUser } = useAuth();
  const supplierCan = code => supplierAccessUser?.is_superuser || supplierAccessUser?.permissions?.includes(code);
  const toast = useToast();
  const s = supplier;
  const ext = supExt(s);
  useSupplierDocuments(s, ext);
  const [, forceCard] = useState(0);
  const settingsNamespace = `supplier-ext-${s.serverId || s.id || s.no}`;
  useEffect(() => {
    const controller = new AbortController();
    suppliersApi.settings(s.serverId || s.id || s.no, controller.signal)
      .then((setting) => {
        if (setting.value && Object.keys(setting.value).length) {
          Object.assign(ext, { ...setting.value, api: { ...ext.api, ...setting.value.api } });
          forceCard((value) => value + 1);
        }
      })
      .catch((error) => { if (error.name !== 'AbortError') console.error(error); });
    return () => controller.abort();
  }, [settingsNamespace]);
  const saveSettings = async (next) => {
    const value = JSON.parse(JSON.stringify(next));
    await suppliersApi.saveSettings(s.serverId || s.id || s.no, value);
    Object.assign(ext, value);
    forceCard((current) => current + 1);
  };
  const isAirline = s.orgType === 'Авиакомпания';
  const isApiType = ext.supType !== 'Локальный';
  const tabs = SUP_TABS.filter((t) => (!t.airlineOnly || isAirline) && (t.key !== 'api' || isApiType) && (t.key !== 'finance' || supplierCan('finance.view')) && (t.key !== 'markups' || supplierCan('suppliers.manage_markup')) && (!['api-logs', 'api-errors'].includes(t.key) || supplierCan('integrations.manage')));
  const [tab, setTab] = useState('general');
  const [apiStatus, setApiStatus] = useState(null);
  const [connectionResult, setConnectionResult] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const checkConn = async () => {
    setApiStatus('checking');
    try {
      const result = await suppliersApi.checkConnection(s.serverId || s.id);
      setConnectionResult(result);
      const state = providerConnectionState(result);
      setApiStatus(state.status);
      toast(state.message, state.tone);
    } catch (error) { setApiStatus('error'); toast(error.message, 'err'); }
  };
  const openSupplierChat = async () => {
    try {
      const thread = await communicationsApi.createThread({ type: 'supplier', supplier: s.serverId || s.id, title: s.name, status: 'active' });
      onOpenChat && onOpenChat(thread);
    } catch (error) { toast(error.message, 'err'); }
  };
  const brand = supBrand(s.name);
  const ops = ext.ops ? Object.keys(ext.ops).filter((o) => ext.ops[o]) : [];

  const contacts = ext.local.contact ? [{
    name: ext.local.contact,
    role: 'Контактное лицо поставщика',
    phone: (ext.local.commBind && ext.local.commBind['Телефон']) || '',
    email: (ext.local.commBind && ext.local.commBind['Email']) || '',
  }] : [];

  return (
    <div data-detail-workspace="true" className="fade-in supplier-detail-workspace">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <Button variant="secondary" size="sm" icon="chevLeft" onClick={onBack}>К реестру</Button>
        <span style={{ color: 'var(--muted)', fontSize: 14 }} title={s.no}>Поставщики / № {shortCode(s.no, 'SUP')}</span>
      </div>


      <div className="card card-pad supplier-detail-header" style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
        <span className="oc-svc-ic" style={{ background: brand, width: 56, height: 56, borderRadius: 16 }}><Icon name="suppliers" style={{ width: 26, height: 26 }} /></span>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="card-title">{s.name}</h2>
            <Pill tone={SUPPLIER_STATUS[s.status]}>{s.status}</Pill>
            {ext.useDefault && <Pill tone="blue">По умолчанию</Pill>}
            <Pill tone={ext.supType === 'Локальный' ? 'gray' : 'teal'}>{ext.supType}</Pill>
          </div>
          <div style={{ color: 'var(--muted)', fontSize: 14, marginTop: 4 }}>{ext.kinds.join(', ')} · {s.org} · {ext.country}, {ext.city}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Успешных бронирований</div>
          <div style={{ fontSize: 'var(--stat-value-size)', fontWeight: 'var(--stat-value-weight)', color: 'var(--green)' }}>{ext.stats.successRate}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ext.stats.bookings} бронирований</div>
        </div>
        {isApiType
          ? <Button icon="zap" disabled={apiStatus === 'checking'} onClick={checkConn}>{apiStatus === 'checking' ? 'Проверка…' : 'Проверить подключение'}</Button>
          : <Button icon="chat" onClick={openSupplierChat}>Открыть чат</Button>}
      </div>


      <div className="supplier-detail-navigation" style={{ marginBottom: 18 }}>
        <Tabs tabs={tabs.map((t) => ({ key: t.key, label: t.key === 'general' ? 'Обзор' : t.label }))} value={tab} onChange={setTab} />
      </div>


      {tab === 'general' ? (<>
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card card-pad">
            <h3 className="card-title" style={{ fontSize: 17, marginBottom: 14 }}>Основные данные</h3>
            <div className="kv">
              <div className="kv-row"><span className="k">Поставщик</span><span className="v">{s.name}</span></div>
              <div className="kv-row"><span className="k">Тип поставщика</span><span className="v">{ext.supType}</span></div>
              <div className="kv-row"><span className="k">Виды услуг</span><span className="v">{ext.kinds.join(', ')}</span></div>
              <div className="kv-row"><span className="k">Организация</span><span className="v">{s.org}</span></div>
              <div className="kv-row"><span className="k">Тип организации</span><span className="v">{s.orgType || '—'}</span></div>
              <div className="kv-row"><span className="k">Страна / город</span><span className="v">{ext.country}, {ext.city}</span></div>
              <div className="kv-row"><span className="k">Приоритет</span><span className="v">{ext.priority}</span></div>
              <div className="kv-row"><span className="k">По умолчанию</span><span className="v">{ext.useDefault ? 'Да' : 'Нет'}</span></div>
            </div>
          </div>
          <div className="card card-pad">
            <h3 className="card-title" style={{ fontSize: 17, marginBottom: 14 }}>Финансовые условия и операции</h3>
            <div className="kv">
              <div className="kv-row"><span className="k">Валюта расчёта</span><span className="v">{ext.fin.currency}</span></div>
              <div className="kv-row"><span className="k">Комиссия</span><span className="v">{supFinSummary(ext)}</span></div>
              <div className="kv-row"><span className="k">НДС</span><span className="v">{ext.fin.vat}</span></div>
              <div className="kv-row"><span className="k">Взаиморасчёты</span><span className="v">{ext.fin.settlement}</span></div>
              <div className="kv-row"><span className="k">Срок оплаты</span><span className="v">{typeof ext.fin.payTerm === 'number' ? ext.fin.payTerm + ' дн.' : ext.fin.payTerm}</span></div>
              <div className="kv-row"><span className="k">Операции</span><span className="v" style={{ maxWidth: 280 }}>{ops.join(', ') || '—'}</span></div>
              <div className="kv-row"><span className="k">Автоматизация</span><span className="v">{(SUP_AUTOMATION.find((a) => a.key === ext.automation) || {}).label || '—'}</span></div>
            </div>
          </div>
        </div>

        <h3 className="section-title" style={{ fontSize: 20, margin: '24px 0 14px' }}>Контактные лица</h3>
        {contacts.length ? <div className="grid-2">
          {contacts.map((p, i) => (
            <div className="card card-pad" key={i} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Avatar name={p.name} size={44} />
              <div style={{ flex: 1 }}><div style={{ fontWeight: 600, color: 'var(--ink)' }}>{p.name}</div><div style={{ fontSize: 13, color: 'var(--muted)' }}>{[p.role, p.phone, p.email].filter(Boolean).join(' · ')}</div></div>
              {p.email && <a className="icon-btn" href={`mailto:${p.email}`} title={`Написать ${p.email}`}><Icon name="mail" /></a>}
              {p.phone && <a className="icon-btn" href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} title={`Позвонить ${p.phone}`}><Icon name="phone" /></a>}
            </div>
          ))}
        </div> : <EmptyState icon="contacts" title="Контактные лица не указаны" sub="Добавьте контакт и каналы связи в карточке поставщика" />}
      </>) : (
        <div className="card card-pad">
          <SupplierTabBody s={s} ext={ext} tab={tab} onNavigate={onNavigate} onOpenOrder={onOpenOrder} isAirline={isAirline} apiStatus={apiStatus}
            connectionResult={connectionResult} checkConn={checkConn} setPreviewDoc={setPreviewDoc} toast={toast} onSaveSettings={saveSettings} />
        </div>
      )}

      <DocPreviewDrawer open={!!previewDoc} doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

function SupplierModal({ supplier, onClose, onDelete }) {
  const toast = useToast();
  const [tab, setTab] = useState('general');
  const [apiStatus, setApiStatus] = useState(null);
  const [connectionResult, setConnectionResult] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [, forceModal] = useState(0);
  const s = supplier;
  const ext = s ? supExt(s) : null;
  useSupplierDocuments(s, ext);
  const settingsNamespace = s ? `supplier-ext-${s.serverId || s.id || s.no}` : null;
  useEffect(() => {
    if (!settingsNamespace || !ext) return undefined;
    const controller = new AbortController();
    suppliersApi.settings(s.serverId || s.id || s.no, controller.signal)
      .then((setting) => {
        if (setting.value && Object.keys(setting.value).length) {
          Object.assign(ext, { ...setting.value, api: { ...ext.api, ...setting.value.api } });
          forceModal((value) => value + 1);
        }
      })
      .catch((error) => { if (error.name !== 'AbortError') console.error(error); });
    return () => controller.abort();
  }, [settingsNamespace]);
  const saveSettings = async (next) => {
    if (!settingsNamespace || !ext) return;
    const value = JSON.parse(JSON.stringify(next));
    await suppliersApi.saveSettings(s.serverId || s.id || s.no, value);
    Object.assign(ext, value);
    forceModal((current) => current + 1);
  };
  if (!s) return null;
  const isAirline = s.orgType === 'Авиакомпания';
  const isApiType = ext.supType !== 'Локальный';
  const tabs = SUP_TABS.filter((t) => (!t.airlineOnly || isAirline) && (t.key !== 'api' || isApiType));
  const tabMeta = tabs.find((t) => t.key === tab) || tabs[0];

  const checkConn = async () => {
    setApiStatus('checking');
    try {
      const result = await suppliersApi.checkConnection(s.serverId || s.id);
      setConnectionResult(result);
      const state = providerConnectionState(result);
      setApiStatus(state.status);
      toast(state.message, state.tone);
    } catch (error) { setApiStatus('error'); toast(error.message, 'err'); }
  };

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, paddingBottom: 18, borderBottom: '1px solid var(--line)', marginBottom: 20 }}>
      <Avatar name={s.name} size={64} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--ink)' }}>{s.name}</div>
        <div style={{ color: 'var(--muted)' }}>{ext.supType} · {ext.kinds.join(', ')} · {ext.country}, {ext.city}</div>
      </div>
      {ext.useDefault && <Pill tone="blue">По умолчанию</Pill>}
      <Pill tone={SUPPLIER_STATUS[s.status]}>{s.status}</Pill>
    </div>
  );


  return (
    <>
    <Drawer open onClose={onClose} width="min(940px,97vw)"
      title="Информация поставщика" sub={tabMeta.label}
      footer={<>
        <Button variant="secondary" icon="edit" onClick={() => setTab('general')}>Редактировать</Button>
        <Button variant="secondary" icon="trash" onClick={onDelete}>Удалить</Button>
        <Button variant="secondary" icon="share" onClick={async () => { await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#supplier-${s.serverId || s.id}`); toast('Ссылка скопирована', 'ok'); }}>Поделиться</Button>
      </>}>
      <div>
        <div style={{ display: 'grid', gridTemplateColumns: '232px 1fr', gap: 32 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tabs.map((t) => {
              const on = tab === t.key;
              return (
                <button key={t.key} onClick={() => setTab(t.key)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 15px', borderRadius: 13,
                    border: '1px solid ' + (on ? 'var(--blue)' : 'var(--field-line)'),
                    background: on ? 'var(--blue-soft)' : 'var(--surface-2)', cursor: 'pointer', fontSize: 15,
                    fontWeight: on ? 700 : 500, color: on ? 'var(--blue)' : 'var(--ink)', textAlign: 'left', transition: '.12s' }}>
                  <Icon name={t.icon} style={{ width: 20, height: 20, color: on ? 'var(--blue)' : 'var(--muted)' }} />
                  <span style={{ flex: 1 }}>{t.label}</span>
                  <span className={'radio' + (on ? ' on' : '')} />
                </button>
              );
            })}
          </div>
          <div style={{ minHeight: 320 }}>
            {header}
            <SupplierTabBody s={s} ext={ext} tab={tab} isAirline={isAirline} apiStatus={apiStatus}
              connectionResult={connectionResult} checkConn={checkConn} setPreviewDoc={setPreviewDoc} toast={toast} onSaveSettings={saveSettings} />
          </div>
        </div>
      </div>
    </Drawer>
    <DocPreviewDrawer open={!!previewDoc} doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </>
  );
}






function SupSection({ icon, title, sub, children }) {
  return (
    <div style={{ marginBottom: 26 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--blue-soft)', color: 'var(--blue)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} style={{ width: 16, height: 16 }} /></span>
        <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>{title}</span>
      </div>
      {sub && <div style={{ fontSize: 12, color: 'var(--muted)', margin: '0 0 12px 40px' }}>{sub}</div>}
      <div style={{ marginLeft: 40, marginTop: sub ? 0 : 12 }}>{children}</div>
    </div>
  );
}

function SupplierAddDrawer({ open, onClose, onCreated }) {
  const toast = useToast();
  const empty = {
    name: '', org: '', inn: '', supType: 'API', kinds: [], priority: 1, useDefault: false, country: 'Кыргызстан', city: 'Бишкек',
    status: 'Активный', orgType: 'Другое',
    providerKey: '', providerEnvironment: 'sandbox', api: {},
    local: { contact: '', comm: [], commBind: {}, processing: '', hours: SUP_WORK_HOURS[2] },
    fin: { currency: getDefaultCurrency(), commType: '%', commValue: 0, vat: 'Без НДС', settlement: 'Предоплата', payTerm: '', perService: supEmptyFin(SUP_SERVICE_KINDS) },
    ops: { 'Бронирование': true, 'Выписка': true, 'Возврат': false, 'Обмен': false, 'Аннуляция': false, 'Дополнительные услуги': false },
    automation: 'auto',
    searchPriority: {},
    docsAttached: [],
  };
  const [f, setF] = useState(empty);
  const [providerCatalog, setProviderCatalog] = useState([]);
  const [providerError, setProviderError] = useState('');
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setProviderError('');
    suppliersApi.providers(controller.signal).then((payload) => { if (!controller.signal.aborted) setProviderCatalog(payload.results || []); })
      .catch((error) => { if (!controller.signal.aborted) setProviderError(error.message || 'Не удалось загрузить список интеграций'); });
    return () => controller.abort();
  }, [open]);
  const [finKind, setFinKind] = useState(null);
  const [errs, setErrs] = useState({});
  const [legalOpen, setLegalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [docFiles, setDocFiles] = useState({});
  useEffect(() => { if (open) { setF(JSON.parse(JSON.stringify(empty))); setErrs({}); setFinKind(null); setLegalOpen(false); setDocFiles({}); } }, [open]);

  const lookupInn = () => {
    const inn = (f.inn || '').trim();
    if (inn.replace(/\D/g, '').length < 8) { toast('Введите корректный ИНН (мин. 8 цифр)', 'err'); return; }
    setLegalOpen(true);
  };

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e && e.target ? e.target.value : e }));
  const setSub = (grp, k, v) => setF((p) => ({ ...p, [grp]: { ...p[grp], [k]: v } }));
  const toggleKind = (k) => setF((p) => {
    const kinds = p.kinds.includes(k) ? p.kinds.filter((x) => x !== k) : [...p.kinds, k];
    return { ...p, kinds };
  });
  const toggleComm = (m) => setSub('local', 'comm', f.local.comm.includes(m) ? f.local.comm.filter((x) => x !== m) : [...f.local.comm, m]);
  const setFee = (svc, key, patch) => setF((p) => {
    const per = JSON.parse(JSON.stringify(p.fin.perService));
    per[svc][key] = { ...per[svc][key], ...patch };
    return { ...p, fin: { ...p.fin, perService: per } };
  });

  const isApiType = f.supType !== 'Локальный';
  const finKinds = f.kinds.length ? f.kinds : [];
  const activeFinKind = finKinds.includes(finKind) ? finKind : finKinds[0];

  const submit = async () => {
    const er = {};
    const provider = providerCatalog.find((item) => item.key === f.providerKey);
    const adapterKey = provider?.key;
    let secrets = {};
    if (isApiType) { try { secrets = providerSecrets(provider, f.api); } catch (error) { er.api = error.message; } }
    if (!f.name.trim()) er.name = 'Введите название';
    if (!f.kinds.length) er.kinds = 'Выберите хотя бы один вид услуг';
    if (isApiType && !adapterKey) er.adapter = 'Выберите API-поставщика';
    if (!isApiType && !f.local.contact.trim()) er.contact = 'Укажите контактное лицо';
    setErrs(er);
    if (er.name) setLegalOpen(true);
    if (Object.keys(er).length) { toast('Проверьте поля формы', 'err'); return; }
    const ext = {
      supType: f.supType, kinds: f.kinds, priority: f.priority, useDefault: f.useDefault, country: f.country, city: f.city,
      api: publicProviderSettings(provider, f.providerEnvironment, secrets),
      local: { ...f.local, comm: f.local.comm.length ? f.local.comm : ['Email'], commBind: { ...(f.local.commBind || {}) }, processing: f.local.processing === '' ? 0 : f.local.processing },
      fin: { ...JSON.parse(JSON.stringify(f.fin)), payTerm: f.fin.payTerm === '' ? 0 : f.fin.payTerm },
      ops: { ...f.ops }, automation: f.automation, searchPriority: { ...f.searchPriority },
      stats: { bookings: 0, issues: 0, refunds: 0, avgResponse: '—', successRate: '—', lastUsed: '—' },
      docs: SUP_DOC_KINDS.reduce((m, k) => (m[k] = [], m), {}),
    };
    const kindMap = {
      'Авиа': 'avia',
      'ЖД': 'rail',
      'Гостиницы': 'hotel',
      'Гостиница': 'hotel',
      'Отель': 'hotel',
      'Трансферы': 'transfer',
      'Трансфер': 'transfer',
      'Автобусы': 'bus',
      'Автобус': 'bus',
      'Туры': 'tour',
      'Тур': 'tour',
      'Страхование': 'insurance',
      'Страховка': 'insurance',
      'Визы': 'visa',
      'Виза': 'visa',
      'Аэроэкспресс': 'aeroexpress',
      'Бизнес-залы': 'lounge',
      'Бизнес-зал': 'lounge',
      'Прочее': 'other',
      'Другое': 'other',
    };
    setSaving(true);
    try {
      const created = await suppliersApi.create({
        name: f.name, legal_name: f.org || f.name, tax_id: f.inn,
        status: { 'Активный': 'active', 'На паузе': 'paused', 'Заблокированный': 'archived' }[f.status] || 'active',
        organization_type: f.orgType, is_global: f.supType !== 'Локальный',
        service_kinds: f.kinds.map((kind) => kindMap[kind] || 'other'),
        countries: [f.country], cities: [f.city], currencies: [f.fin.currency],
        communication_methods: f.local.comm, work_hours: f.local.hours,
        settlement_type: { 'Предоплата': 'prepayment', 'Депозит': 'deposit', 'Отсрочка': 'credit', 'По факту': 'postpayment' }[f.fin.settlement] || '',
        contact_person: f.local.contact,
        automation_capabilities: { operations: f.ops, search_mode: f.automation, finance: f.fin, api_url: f.api.url },
      });
      await suppliersApi.saveSettings(created.id, ext);
      SUP_EXT[created.id] = ext;
      let connectionWarning = '';
      if (isApiType) {
        await suppliersApi.saveCredential(created.id, {
          provider_adapter: adapterKey,
          environment: f.providerEnvironment,
          secrets,
        });
        try {
          const verification = await suppliersApi.checkConnection(created.id);
          ext.api.status = verification.status === 'connected' ? 'Подключено' : 'Реквизиты настроены';
          if (verification.status !== 'connected') connectionWarning = verification.message || 'Live-доступ ещё не подтверждён';
          ext.api.lastSync = new Date().toLocaleString('ru-RU', RU_DATE_TIME);
        } catch (error) {
          connectionWarning = error.message || 'Интеграция требует настройки';
          ext.api.status = 'Требует настройки';
        }
      }
      await suppliersApi.saveSettings(created.id, ext);
      await Promise.all(Object.entries(docFiles).map(([kind, file]) => documentsApi.upload(file, {
        kind: 'contract', title: file.name, source: 'upload',
        metadata: { supplier_id: created.id, supplier_name: created.name, supplier_document_kind: kind },
      })));
      const supplier = toUiSupplier(created);
      onCreated(supplier);
      toast(connectionWarning ? `Поставщик добавлен. ${connectionWarning}` : 'Поставщик добавлен и готов к работе.', connectionWarning ? 'warn' : 'ok'); onClose();
    } catch (error) {
      toast(error.message || 'Не удалось добавить поставщика', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Добавить поставщика" width="min(820px,96vw)"
      sub="Карточка поставщика: общие данные, интеграция, финансовые условия, приоритеты поиска"
      footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button variant="primary" iconRight="arrowRight" onClick={submit} disabled={saving}>{saving ? 'Сохранение…' : 'Добавить поставщика'}</Button></>}>


      <SupSection icon="user" title="Реквизиты поставщика">
        <div className="full">
          <Field label="ИНН" hint="используется в карточке и документах поставщика">
            <div style={{ display: 'flex', gap: 8 }}>
              <Input placeholder="Введите ИНН" value={f.inn} onChange={set('inn')} style={{ flex: 1 }} />
              <Button variant="secondary" icon="template" onClick={lookupInn}>Открыть реквизиты</Button>
            </div>
          </Field>
        </div>

        <button type="button" onClick={() => setLegalOpen((v) => !v)} className="doc-chip" style={{ width: '100%', marginTop: 12 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="template" style={{ width: 16, height: 16 }} />Юридические данные{f.name ? ' · ' + f.name : ''}</span>
          <Icon name={legalOpen ? 'chevUp' : 'chevDown'} />
        </button>
        {legalOpen && (
          <div className="form-grid" style={{ marginTop: 12 }}>
            <div className="full"><Field label="Наименование" required error={errs.name}><Input placeholder="Введите название" value={f.name} onChange={set('name')} error={errs.name} /></Field></div>
            <Field label="Организация"><Input placeholder="Организация" value={f.org} onChange={set('org')} /></Field>
            <Field label="Тип организации"><Select options={Object.keys(ORG_TYPE)} value={f.orgType} onChange={set('orgType')} /></Field>
            <Field label="Страна"><Combobox options={SUP_COUNTRIES} value={f.country} placeholder="Начните вводить страну…" onChange={(v) => setF((p) => ({ ...p, country: v, city: supCitiesFor(v)[0] }))} /></Field>
            <Field label="Город"><Combobox options={supCitiesFor(f.country)} value={f.city} placeholder="Начните вводить город…" onChange={(v) => set('city')(v)} /></Field>
          </div>
        )}
      </SupSection>


      <SupSection icon="suppliers" title="Параметры поставщика">
        <div className="form-grid">
          <div className="full">
            <Field label="Тип поставщика" required>
              <div className="seg-toggle">
                {SUPPLIER_TYPES.map((t) => (
                  <button key={t} className={'seg-btn' + (f.supType === t ? ' active' : '')} onClick={() => set('supType')(t)}>{t}</button>
                ))}
              </div>
            </Field>
          </div>
          <div className="full">
            <Field label="Вид услуг" required error={errs.kinds}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SUP_SERVICE_KINDS.map((k) => (
                  <button key={k} className={'tab' + (f.kinds.includes(k) ? ' active' : '')} onClick={() => toggleKind(k)}>{k}</button>
                ))}
              </div>
            </Field>
          </div>
          <Field label="Приоритет поставщика"><Input type="number" min="1" value={f.priority} onChange={(e) => set('priority')(Math.max(1, parseInt(e.target.value) || 1))} /></Field>
          <Field label="Статус"><Select options={Object.keys(SUPPLIER_STATUS)} value={f.status} onChange={set('status')} /></Field>
          <div className="full" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0' }}>
            <div><div style={{ fontWeight: 600, color: 'var(--ink)', fontSize: 14 }}>Использовать по умолчанию</div><div style={{ fontSize: 12, color: 'var(--muted)' }}>Предлагается первым при ручном выборе поставщика</div></div>
            <Toggle on={f.useDefault} onChange={(v) => set('useDefault')(v)} />
          </div>
        </div>
      </SupSection>


      {isApiType && (
        <SupSection icon="api" title="API" sub="Параметры подключения — для типов API, Консолидатор и GDS">
          <div className="form-grid">
            <ProviderSetupFields providers={providerCatalog} selected={f.providerKey} environment={f.providerEnvironment} values={f.api} error={providerError || errs.api || errs.adapter}
              onSelect={(key) => { const provider = providerCatalog.find((item) => item.key === key); setF((old) => ({ ...old, providerKey: key, providerEnvironment: provider?.environment || 'sandbox', api: providerDefaults(provider) })); }}
              onEnvironment={(environment) => setF((old) => ({ ...old, providerEnvironment: environment, api: { ...old.api, ...(['ttbooking','iway','onelya'].includes(old.providerKey) && environment === 'production' ? { url: '' } : {}) } }))}
              onChange={(key,value) => setSub('api',key,value)} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', fontSize: 12.5, color: 'var(--body)' }}>
            <Icon name="api" style={{ width: 16, height: 16, color: 'var(--blue)' }} />
            Подключение будет проверено автоматически после сохранения поставщика и защищённых реквизитов.
          </div>
        </SupSection>
      )}


      {!isApiType && (
        <SupSection icon="contacts" title="Локальный поставщик" sub="Контакты и режим работы для ручного взаимодействия">
          <div className="form-grid">
            <div className="full"><Field label="Контактное лицо" required error={errs.contact}><Input placeholder="ФИО" value={f.local.contact} onChange={(e) => setSub('local', 'contact', e.target.value)} error={errs.contact} /></Field></div>
            <div className="full">
              <Field label="Способы коммуникации">
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: f.local.comm.length ? 12 : 0 }}>
                  {SUP_COMM_METHODS.map((m) => (
                    <label key={m} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: 13, color: 'var(--body)' }}>
                      <Checkbox on={f.local.comm.includes(m)} onChange={() => toggleComm(m)} />{m}
                    </label>
                  ))}
                </div>

                {f.local.comm.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px', background: 'var(--surface-2)', borderRadius: 12 }}>
                    {f.local.comm.map((m) => {
                      const cfg = SUP_COMM_CONFIG[m] || {};
                      return (
                        <div key={m}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ width: 92, flexShrink: 0, fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{m}</span>
                            {cfg.field
                              ? <div style={{ flex: 1 }}><Input placeholder={cfg.placeholder} value={(f.local.commBind && f.local.commBind[m]) || ''}
                                  onChange={(e) => setSub('local', 'commBind', { ...(f.local.commBind || {}), [m]: e.target.value })} /></div>
                              : <span style={{ flex: 1, fontSize: 13, color: 'var(--muted)' }}>Привязка не требуется — встроенный чат CRM</span>}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 102, marginTop: 3 }}>{cfg.hint}</div>
                        </div>
                      );
                    })}
                    <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                      <Icon name="chat" style={{ width: 16, height: 16, color: 'var(--blue)', flexShrink: 0, marginTop: 1 }} />
                      <span style={{ fontSize: 12, color: 'var(--body)' }}>Как работает чат: сообщения из треда заказа отправляются поставщику через привязанный канал (бот/API мессенджера), а его ответы автоматически возвращаются в тот же чат CRM — оператор ведёт всю переписку в одном окне.</span>
                    </div>
                  </div>
                )}
              </Field>
            </div>
            <Field label="Время обработки заявок (мин)"><Input type="number" min="0" placeholder="напр. 60" value={f.local.processing} onChange={(e) => setSub('local', 'processing', e.target.value === '' ? '' : (parseInt(e.target.value) || 0))} /></Field>
            <div className="full"><Field label="Режим работы" hint="задаётся циферблатом"><WorkHoursPicker value={f.local.hours} onChange={(v) => setSub('local', 'hours', v)} /></Field></div>
          </div>
        </SupSection>
      )}


      <SupSection icon="finance" title="Финансовые условия" sub="Заменяет поле «Комиссия/маржа»: комиссии и сборы настраиваются отдельно по каждому виду услуг">
        <div className="form-grid">
          <Field label="Валюта расчетов"><Select options={CURRENCIES.map((c) => c.code)} value={f.fin.currency} onChange={(e) => setSub('fin', 'currency', e.target.value)} /></Field>
          <Field label="Тип комиссии"><Select options={SUP_COMM_TYPES} value={f.fin.commType} onChange={(e) => setSub('fin', 'commType', e.target.value)} /></Field>
          <Field label="Размер комиссии"><Input type="number" value={f.fin.commValue} onChange={(e) => setSub('fin', 'commValue', parseFloat(e.target.value) || 0)} /></Field>
          <Field label="НДС"><Select options={['Без НДС', '12%', '20%']} value={f.fin.vat} onChange={(e) => setSub('fin', 'vat', e.target.value)} /></Field>
          <Field label="Способ взаиморасчетов"><Select options={SUP_SETTLEMENTS} value={f.fin.settlement} onChange={(e) => setSub('fin', 'settlement', e.target.value)} /></Field>
          <Field label="Срок оплаты (дней)"><Input type="number" min="0" placeholder="напр. 10" value={f.fin.payTerm} onChange={(e) => setSub('fin', 'payTerm', e.target.value === '' ? '' : (parseInt(e.target.value) || 0))} /></Field>
        </div>
        {finKinds.length > 0 ? (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>Сборы по видам услуг</div>
            <div className="tabs" style={{ marginBottom: 10 }}>
              {finKinds.map((k) => <button key={k} className={'tab' + (activeFinKind === k ? ' active' : '')} onClick={() => setFinKind(k)}>{k}</button>)}
            </div>
            {SUP_FIN_KEYS.map((fk) => {
              const fee = f.fin.perService[activeFinKind][fk.key];
              return (
                <div key={fk.key} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                  <span style={{ flex: 1, minWidth: 160, fontSize: 13, color: 'var(--body)' }}>{fk.label}</span>
                  <div className="seg-toggle" style={{ width: 140 }}>
                    <button className={'seg-btn' + (fee.type === 'percent' ? ' active' : '')} onClick={() => setFee(activeFinKind, fk.key, { type: 'percent' })}>%</button>
                    <button className={'seg-btn' + (fee.type === 'fixed' ? ' active' : '')} onClick={() => setFee(activeFinKind, fk.key, { type: 'fixed' })}>Фикс.</button>
                  </div>
                  <div style={{ width: 100 }}><Input type="number" value={fee.value} onChange={(e) => setFee(activeFinKind, fk.key, { value: parseFloat(e.target.value) || 0 })} /></div>
                  <span style={{ width: 30, color: 'var(--muted)', fontSize: 13 }}>{fee.type === 'percent' ? '%' : f.fin.currency}</span>
                </div>
              );
            })}
          </div>
        ) : <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 10 }}>Выберите вид услуг выше, чтобы настроить сборы по каждому виду отдельно.</div>}
      </SupSection>


      <SupSection icon="check" title="Поддерживаемые услуги" sub="Какие операции доступны через этого поставщика">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 24px' }}>
          {SUP_OPS.map((op) => (
            <label key={op} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, color: 'var(--body)' }}>
              <Checkbox on={!!f.ops[op]} onChange={() => setF((p) => ({ ...p, ops: { ...p.ops, [op]: !p.ops[op] } }))} />{op}
            </label>
          ))}
        </div>
      </SupSection>


      <SupSection icon="docs" title="Документы" sub="Договор, дополнительные соглашения, реквизиты, сертификаты и прочие файлы">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {SUP_DOC_KINDS.map((d) => (
            <label key={d} className="doc-chip" style={{ borderStyle: 'dashed', color: docFiles[d] ? 'var(--green)' : 'var(--blue)', cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name={docFiles[d] ? 'check' : 'plus'} />{docFiles[d]?.name || d}</span>
              <input type="file" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) setDocFiles((current) => ({ ...current, [d]: file })); }} />
            </label>
          ))}
        </div>
      </SupSection>


      <SupSection icon="zap" title="Автоматизация">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {SUP_AUTOMATION.map((a) => (
            <button key={a.key} onClick={() => set('automation')(a.key)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 12, border: '1px solid ' + (f.automation === a.key ? 'var(--blue)' : 'var(--field-line)'), background: f.automation === a.key ? 'var(--blue-soft)' : 'var(--surface-2)', cursor: 'pointer', textAlign: 'left' }}>
              <Radio on={f.automation === a.key} interactive={false} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{a.label}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{a.hint}</div>
              </div>
            </button>
          ))}
        </div>
      </SupSection>


      <SupSection icon="search" title="Для поиска" sub="По этим приоритетам система автоматически выбирает поставщика при поиске (1 — наивысший). Доступны только те виды услуг, которые поставщик обслуживает.">
        {!f.kinds.length && <div style={{ fontSize: 12, color: 'var(--amber)', marginBottom: 10 }}>Сначала выберите «Вид услуг» выше — приоритеты станут доступны только для выбранных услуг.</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 460 }}>
          {SUP_PRIORITY_SERVICES.map((svc) => {
            const served = f.kinds.includes(svc);
            return (
              <div key={svc} style={{ display: 'flex', alignItems: 'center', gap: 12, opacity: served ? 1 : .5 }}>
                <span style={{ flex: 1, fontSize: 13, color: 'var(--body)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  Приоритет по: {svc}
                  {!served && f.kinds.length > 0 && <Pill tone="gray">не обслуживается</Pill>}
                </span>
                <div style={{ width: 110 }}>
                  <Input type="number" min="1" placeholder="—" disabled={!served}
                    title={served ? '' : 'Поставщик не обслуживает этот вид услуг'}
                    value={served && f.searchPriority[svc] != null ? f.searchPriority[svc] : ''}
                    onChange={(e) => setF((p) => ({ ...p, searchPriority: { ...p.searchPriority, [svc]: e.target.value === '' ? null : Math.max(1, parseInt(e.target.value) || 1) } }))} />
                </div>
              </div>
            );
          })}
        </div>
      </SupSection>
    </Drawer>
  );
}

function SuppliersPage({ intent, onConsume, suppliers, addSupplier, onNavigate, onOpenChat, onOpenOrder }) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ supType: '', status: '', service: '' });
  const [active, setActive] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [prioOpen, setPrioOpen] = useState(false);
  const { sort, setSort, onSort, apply } = useSort(null);

  useEffect(() => { if (intent && intent.type === 'create') { setAddOpen(true); onConsume(); } }, [intent]);
  useEffect(() => { if (intent?.type === 'open' && intent.supplierId && suppliers?.length) { const supplier = suppliers.find((row) => String(row.serverId || row.id) === intent.supplierId); if (supplier) setActive(supplier); else toast('Поставщик недоступен', 'err'); onConsume?.(); } }, [intent, suppliers]);
  useEffect(() => { setPage(1); }, [search, filters]);

  if (active) return (
    <div className="fade-in">
      <Topbar title="Карточка поставщика" />
      <div className="content">
        <SectionInfo section="suppliers" /><SupplierCard supplier={active} onBack={() => setActive(null)} onNavigate={onNavigate} onOpenOrder={onOpenOrder} onOpenChat={onOpenChat || (() => onNavigate && onNavigate('chats'))} />

      </div>
    </div>
  );

  let rows = suppliers.filter((s) =>
    (s.name.toLowerCase().includes(search.toLowerCase()) || `${shortCode(s.no, 'SUP')} ${s.no}`.toLowerCase().includes(search.toLowerCase())) &&
    (!filters.supType || supExt(s).supType === filters.supType) &&
    (!filters.status || s.status === filters.status) &&
    (!filters.service || supplierKinds(s).includes(filters.service)));
  rows = apply(rows, { no: (r) => r.no });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="fade-in">
      <Topbar title="Поставщики">
        <div className="topbar-spacer" />
        <Button variant="secondary" icon="sla" onClick={() => setPrioOpen(true)}>Приоритеты поиска</Button>
        <Button variant="primary" icon="plus" onClick={() => setAddOpen(true)}>Добавить поставщика</Button>
      </Topbar>
      <div className="content">
        <SectionInfo section="suppliers" />
        <RegistryWorkspace route="suppliers" filterState={{ search, filters, sort }} onApplyFilters={saved => { setSearch(saved.search); setFilters(saved.filters); setSort(saved.sort); setPage(1); }} toolbarItems={<>
          <FilterChip label="Типы поставщиков" options={SUPPLIER_TYPES} value={filters.supType} onChange={(v) => setFilters((f) => ({ ...f, supType: v }))} />
          <FilterChip label="Статусы" options={Object.keys(SUPPLIER_STATUS)} value={filters.status} onChange={(v) => setFilters((f) => ({ ...f, status: v }))} />
          <FilterChip label="Типы услуг" options={SUP_SERVICE_KINDS} value={filters.service} onChange={(v) => setFilters((f) => ({ ...f, service: v }))} />
          <div className="topbar-spacer" />
          <SearchBox value={search} onChange={setSearch} style={{ width: 280 }} />
        </>}>
        <section className="section-workspace" aria-label="Рабочая область списка"><div className="table-card">
          <RegistryTable selectionLabel="поставщиков" className="tbl">
            <thead>
              <tr>
                <Th label="№" col="no" sort={sort} onSort={onSort} style={{ width: 80 }} />
                <th>Поставщик</th><th>Тип</th><th>Статус</th><th>Виды услуг</th><th>Приоритет</th><th>Валюта</th><th>Фин. условия</th>
              </tr>
            </thead>
            {pageRows.length === 0
              ? <tbody><tr><td colSpan={8}><EmptyState title="Поставщики не найдены" /></td></tr></tbody>
              : (
                <tbody>
                  {pageRows.map((s, i) => {
                    const ext = supExt(s);
                    return (
                      <tr key={s.serverId || s.id || s.no} style={{ cursor: 'pointer' }} onClick={() => setActive(s)}>
                        <td className="t-strong" title={s.no}>{shortCode(s.no, 'SUP')}</td>
                        <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><SupplierBadge name={s.name} />{ext.useDefault && <Pill tone="blue">по умолч.</Pill>}</span></td>
                        <td><Pill tone={ext.supType === 'Локальный' ? 'gray' : 'teal'}>{ext.supType}</Pill></td>
                        <td><Pill tone={SUPPLIER_STATUS[s.status]}>{s.status}</Pill></td>
                        <td>{ext.kinds.join(', ')}</td>
                        <td>{ext.priority}</td>
                        <td>{ext.fin.currency}</td>
                        <td>{supFinSummary(ext)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              )}
          </RegistryTable>
          <Pagination page={page} pages={pages} onPage={setPage} />
        </div></section>

        </RegistryWorkspace>
      </div>

      <SupplierAddDrawer open={addOpen} onClose={() => setAddOpen(false)} onCreated={addSupplier} />
      <SearchPriorityModal open={prioOpen} onClose={() => setPrioOpen(false)} suppliers={suppliers} />
    </div>
  );
}

Object.assign(window, { SuppliersPage, SupplierCard, SupplierTabBody, SupplierModal, SupplierAddDrawer, SearchPriorityModal, DocPreviewDrawer, supExt, SUP_SERVICE_KINDS, SupplierBadge, supBrand });



export { DocPreviewDrawer, SUP_BRAND_COLORS, supBrand, SupplierBadge, SUPPLIER_TYPES, SUP_SERVICE_KINDS, SUP_COMM_METHODS, SUP_COUNTRIES, SUP_CITIES, supCitiesFor, SUP_WORK_HOURS, SUP_COMM_CONFIG, SUP_OPS, SUP_DOC_KINDS, SUP_COMM_TYPES, SUP_SETTLEMENTS, SUP_AUTOMATION, SUP_AUTOMATION_LABEL, SUP_FIN_KEYS, SUP_PRIORITY_SERVICES, SUP_SEARCH_ORDER, supEmptyFin, SUP_EXT, supExt, supLookupByInn, supFinSummary, AviaMarkupEditor, SupplierFinEditor, SupplierSearchEditor, SearchPriorityModal, SUP_TABS, SupplierLegalEditor, SupplierTabBody, SupplierCard, SupplierModal, SupSection, SupplierAddDrawer, SuppliersPage };
