import { RegistryTable } from '../../../shared/ui/RegistryTable.jsx';
import { ProposalTravellerValidation } from './ProposalTravellerValidation.jsx';
import { ProposalPeopleSection } from './ProposalPeopleSection.jsx';
import { travellerPeople, proposalPassengerCounts } from '../model/travellers.js';
import { SelectionSummary } from '../../../shared/ui/SelectionSummary.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { proposalSearchPlan } from '../model/auto-search.js';
import { ProposalComposition } from './ProposalComposition.jsx';
import { PICKER_KIND } from '../model/workspace-presentation.js';
import { TripDateRangeField } from '../../../shared/ui/DateFields.jsx';
import { UnifiedBindPicker } from '../../clients/index.js';
import { DraftCloseDialog } from '../../../shared/ui/DraftCloseDialog.jsx';
import { DraftScope, useDraftState, useDraftControls, useDraftStatus } from '../../../shared/drafts/Drafts.jsx';
import { proposalDraftEntries } from '../../../shared/drafts/workspaces.js';
import { interactiveApi } from '../api/interactiveApi.js';
import { ProposalRouteFields } from './ProposalRouteFields.jsx';
import { proposalContext, splitProposalRoute } from '../model/presentation.js';
import { InteractiveProposal } from './InteractiveProposal.jsx';
import { PageActionProvider, PageActions } from '../../../shared/ui/PageActions.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { useState, useEffect, useRef } from 'react';
import { BrandMark, ChannelIcon, Icon } from '../../../shared/icons/index.jsx';
import { ActionMenu } from '../../../shared/ui/ActionMenu.jsx';
import { Avatar } from '../../../shared/ui/Avatar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Drawer, ConfirmDialog } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { Radio } from '../../../shared/ui/Radio.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { Th, useSort } from '../../../shared/ui/Table.jsx';
import { TimeField, fmtDate } from '../../../shared/ui/DateFields.jsx';
import { plural } from '../../../shared/ui/plural.js';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { UFDateField, ufDateIso } from '../../../shared/ui/UnifiedDateField.jsx';
import { CURRENCIES, CURRENT_USER, KP_STATUS, KP_STATUS_FLOW, OPERATORS, ORDERS, ORDER_PARTICIPANTS, ORDER_SERVICES, ORDER_STATUS, PROPOSALS, SERVICE_KIND } from '../../../legacy/data/index.jsx';
import { SEND_CHANNELS, orderClientChannel, sendChannelMeta } from '../../../legacy/data/access-control.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { selectFlightTicketMode, selectSplitFlightLeg, PAX_DEFAULT_OPTIONS } from '../../services/index.js';
import { PanelSub, StackPanel } from '../../locations/index.js';
import { FreeBookingPanel } from '../../orders/index.js';
import { documentsApi } from '../../documents/api.js';
import { proposalsApi } from '../api/proposalsApi.js';
import { servicesApi } from '../../services/api.js';
import { toLegacyProposal } from '../../../legacy/adapters/legacy-adapters.js';
import { resultsOf } from '../../../shared/api/client.js';
import { formatMoney, getDefaultCurrency, resolveCurrency } from '../../../shared/lib/money.js';
import { proposalListDetails } from '../model/list-presentation.js';
import { RU_DATE_TIME } from '../../../shared/lib/datetime.js';


// Срок действия КП = дата + время, оба выбираются шаблонно (без произвольного ввода).
function ValidUntilField({ value, onChange, label = 'Срок действия предложения' }) {
  const parts = String(value || '').trim().split(/\s+/);
  const dpart = parts[0] && /^\d/.test(parts[0]) ? parts[0] : '';
  const tpart = /^\d{1,2}:\d{2}$/.test(parts[1] || '') ? parts[1] : '';
  const combine = (d, t) => onChange((d || '') + (t ? ' ' + t : ''));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      <UFDateField label={label} value={dpart || null} onChange={(v) => combine(v, tpart)} placeholder="дд.мм.гггг" />
      <TimeField label="Время" value={tpart} onChange={(v) => combine(dpart, v)} />
    </div>
  );
}



function kpM(n, c) { return formatMoney(n, c); }
function varCost(v) { return v.items.reduce((s, i) => s + (+i.cost || 0), 0); }
function varFee(v) { return v.items.reduce((s, i) => s + (+i.fee || 0), 0); }
function varTotal(v) { return varCost(v) + varFee(v); }
function kpNow() { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)} · ${p(d.getHours())}:${p(d.getMinutes())}`; }
function kpValidUntilIso(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const ru = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (ru) return new Date(`${ru[3]}-${ru[2]}-${ru[1]}T${String(ru[4] || '18').padStart(2, '0')}:${ru[5] || '00'}:00`).toISOString();
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}


function trainTotal(train) { return (train.trips || []).reduce((s, t) => s + (+t.cost || 0), 0); }
function accRowTotal(r) { return +r.cost || 0; }
function accVarTotal(v) { return (v.rows || []).reduce((s, r) => s + accRowTotal(r), 0); }

function pVariants(p) {
  if (p.docType === 'train') return p.accommodation.variants.map((v) => ({ id: v.id, name: v.name, total: accVarTotal(v) }));
  return p.variants.map((v) => ({ id: v.id, name: v.name, total: varTotal(v) }));
}
function proposalSummary(p) {
  if (p.interactive) return proposalListDetails(p).amount;
  const vs = pVariants(p);
  if (!vs.length) return '—';
  if (p.approvedVariant) { const v = vs.find((x) => x.id === p.approvedVariant); return v ? kpM(v.total, p.currency) : '—'; }
  const totals = vs.map((v) => v.total);
  const lo = Math.min(...totals), hi = Math.max(...totals);
  return lo === hi ? kpM(lo, p.currency) : `${kpM(lo, p.currency)} – ${kpM(hi, p.currency)}`;
}




async function exportKpToPdf(node, filename, onDone) {
  if (!node || !window.html2canvas || !window.jspdf) { onDone && onDone(false); return; }
  const host = document.createElement('div');
  host.style.position = 'fixed'; host.style.left = '-99999px'; host.style.top = '0'; host.style.zIndex = '-1';
  const clone = node.cloneNode(true);
  host.appendChild(clone);
  document.body.appendChild(host);
  clone.querySelectorAll('.kp2-doc').forEach((d) => { d.style.maxWidth = 'none'; });
  clone.querySelectorAll('.kp2-table-wrap').forEach((w) => { w.style.overflow = 'visible'; w.style.flex = '0 0 auto'; });
  const targetWidth = clone.scrollWidth;
  try {
    const canvas = await window.html2canvas(clone, { scale: 1.5, backgroundColor: '#ffffff', useCORS: true, windowWidth: targetWidth, width: targetWidth });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: canvas.width >= canvas.height ? 'landscape' : 'portrait', unit: 'px', format: [canvas.width, canvas.height], compress: true });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, canvas.width, canvas.height);
    pdf.save(filename);
    onDone && onDone(true);
  } catch (e) {
    onDone && onDone(false);
  } finally {
    document.body.removeChild(host);
  }
}


function KPStatusControl({ status, onChange }) {
  return (
    <ActionMenu trigger={
      <button style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <Pill tone={KP_STATUS[status]}>{status}</Pill><Icon name="chevDown" style={{ width: 16, height: 16, color: 'var(--muted-2)' }} />
      </button>}
      items={KP_STATUS_FLOW.map((s) => ({ icon: status === s ? 'check' : null, label: s, onClick: () => onChange(s) }))} />
  );
}


function KPPreviewDoc({ proposal, participants, compact }) {
  const p = proposal;
  const vids = p.approvedVariant ? [p.approvedVariant] : p.variants.map((v) => v.id);
  const pax = participants || ORDER_PARTICIPANTS;
  return (
    <div className={'kp2-doc' + (compact ? ' kp2-doc-compact' : '')}>
      <div className="kp2-header">
        <div className="kp2-brand"><BrandMark size={30} color="#e8674f" /><div><div className="kp2-brand-name">Пассажирский</div><div className="kp2-brand-name">сервисный</div><div className="kp2-brand-name">центр</div></div></div>
        <div className="kp2-badge"><div className="kp2-badge-l">Заказчик: <b>{p.client}</b></div><div className="kp2-badge-s">№ {p.id} от {p.created} · действует до {p.validUntil}</div></div>
      </div>

      <div className="kp2-section">
        <div className="kp2-tabs">
          <KPTab tone="gray" emoji="🧳"><div className="kp2-tab-title">Предложение услуг</div></KPTab>
          <KPTab tone="amber" emoji=""><div className="kp2-tab-amber-row"><div className="kp2-tab-num">{pax.length}</div><div className="kp2-tab-cap">{plural(pax.length, ['участник', 'участника', 'участников'])}</div></div></KPTab>
          <KPTab tone="coral" emoji=""><div className="kp2-tab-cap kp2-tab-cap-light">валюта предложения</div><div className="kp2-tab-strong">{p.currency}</div></KPTab>
        </div>
      </div>

      {p.variants.filter((v) => vids.includes(v.id)).map((v) => {
        const groups = {};
        v.items.forEach((it) => { (groups[it.kind] = groups[it.kind] || []).push(it); });
        return (
          <div className="kp2-section" key={v.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span style={{ fontWeight: 700, fontSize: 17, color: 'var(--ink)' }}>{v.name}</span>
              {p.approvedVariant === v.id && <Pill tone="green">Выбран клиентом</Pill>}
            </div>
            {Object.entries(groups).map(([kind, items]) => {
              const k = SERVICE_KIND[kind] || SERVICE_KIND['Авиа'];
              const subtotal = items.reduce((s, it) => s + it.cost + it.fee, 0);
              return (
                <div className="kp2-row" key={kind}>
                  <div className="kp2-side">
                    <div className="kp2-side-label"><Icon name={k.icon} style={{ width: 16, height: 16, marginRight: 6, verticalAlign: 'middle' }} />{kind}</div>
                    <div className="kp2-side-total"><div className="kp2-side-total-l">Итого</div><div className="kp2-side-total-v">{kpM(subtotal, p.currency)}</div></div>
                  </div>
                  <div className="kp2-table-wrap">
                    <table className="kp2-table">
                      <thead><tr><th>Услуга</th><th>Описание</th><th>Стоимость</th><th>Сервисный сбор</th><th>Итого</th></tr></thead>
                      <tbody>
                        {items.map((it) => (
                          <tr key={it.id}>
                            <td>{it.title}</td><td className="kp2-td-wide">{it.sub}</td>
                            <td>{kpM(it.cost, p.currency)}</td><td>{kpM(it.fee, p.currency)}</td><td>{kpM(it.cost + it.fee, p.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
            <div className="kp2-note" style={{ fontStyle: 'normal', textAlign: 'right', fontSize: 16, fontWeight: 700, color: 'var(--ink)', background: 'var(--surface-2)' }}>Итого по варианту «{v.name}»: {kpM(varTotal(v), p.currency)}</div>
          </div>
        );
      })}

      <div className="kp2-note">
        Участники поездки: {pax.map((pt) => pt.name).join(', ')}.<br />
        Стоимость указана с учётом сервисных сборов агентства. Предложение носит предварительный характер и может быть скорректировано в зависимости от наличия мест и тарифов на момент бронирования.
      </div>
    </div>
  );
}


function KPTab({ tone, emoji, children }) {
  return <div className={'kp2-tab kp2-tab-' + tone}><span className="kp2-tab-emoji">{emoji}</span><div className="kp2-tab-body">{children}</div></div>;
}
function TrainTableView({ trips, currency }) {
  return (
    <table className="kp2-table">
      <thead><tr><th>Перевозчик</th><th>Номер</th><th>Маршрут</th><th>Дата</th><th>Отправление</th><th>Дата</th><th>Прибытие</th><th>Цена</th><th>АСБ</th><th>СА</th><th>Кол-во</th><th>Стоимость</th><th>Примечание</th><th>Класс</th><th>Дополнительно</th></tr></thead>
      <tbody>
        {trips.map((t) => (
          <tr key={t.id}>
            <td>{t.carrier}</td><td>{t.number}</td><td className="kp2-td-wide">{t.route}</td>
            <td>{t.dateDep}</td><td>{t.timeDep}</td><td>{t.dateArr}</td><td>{t.timeArr}</td>
            <td>{(+t.price).toLocaleString('ru-RU', { minimumFractionDigits: 2 })}</td>
            <td>{(+t.asb).toLocaleString('ru-RU', { minimumFractionDigits: 2 })}</td>
            <td>{(+t.sa).toLocaleString('ru-RU', { minimumFractionDigits: 2 })}</td>
            <td>{t.qty}</td>
            <td>{(+t.cost).toLocaleString('ru-RU', { minimumFractionDigits: 2 })}</td>
            <td className="kp2-td-wide">{t.note}</td><td>{t.cls}</td><td>{t.extra}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function AccTableView({ rows }) {
  return (
    <table className="kp2-table">
      <thead><tr><th>Гостиница</th><th>Номер</th><th>Адрес</th><th>Дата</th><th>Заезд</th><th>Дата</th><th>Выезд</th><th>Цена</th><th>АСБ</th><th>СА</th><th>Кол-во</th><th>Стоимость</th><th>Примечание</th><th>Питание</th><th>Точка</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{r.hotel}</td><td>{r.room}</td><td className="kp2-td-wide">{r.address}</td>
            <td>{r.dateIn}</td><td>{r.timeIn}</td><td>{r.dateOut}</td><td>{r.timeOut}</td>
            <td>{(+r.price).toLocaleString('ru-RU', { minimumFractionDigits: 2 })}</td>
            <td>{(+r.asb).toLocaleString('ru-RU')}</td><td>{(+r.sa).toLocaleString('ru-RU')}</td><td>{r.qty}</td>
            <td>{(+r.cost).toLocaleString('ru-RU', { minimumFractionDigits: 2 })}</td>
            <td className="kp2-td-wide">{r.note}</td><td>{r.meal}</td><td>{r.point}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function KPTrainPreviewDoc({ proposal }) {
  const p = proposal;
  const { train, accommodation: acc } = p;
  return (
    <div className="kp2-doc">
      <div className="kp2-header">
        <div className="kp2-brand"><BrandMark size={30} color="#e8674f" /><div><div className="kp2-brand-name">Пассажирский</div><div className="kp2-brand-name">сервисный</div><div className="kp2-brand-name">центр</div></div></div>
        <div className="kp2-badge"><div className="kp2-badge-l">Заказчик: <b>{p.client}</b></div><div className="kp2-badge-s">№ {p.id} от {p.created}</div></div>
      </div>

      <div className="kp2-section">
        <div className="kp2-tabs">
          <KPTab tone="gray" emoji="🚆"><div className="kp2-tab-title">Поезд</div></KPTab>
          <KPTab tone="amber" emoji=""><div className="kp2-tab-amber-row"><div className="kp2-tab-num">{train.passengers}</div><div className="kp2-tab-cap">пассажиров</div></div></KPTab>
          <KPTab tone="coral" emoji=""><div className="kp2-tab-cap kp2-tab-cap-light">направление</div><div className="kp2-tab-strong">{train.direction}</div></KPTab>
        </div>
        <div className="kp2-row">
          <div className="kp2-side">
            <div className="kp2-side-label">В обе стороны</div>
            <div className="kp2-side-total"><div className="kp2-side-total-l">Итого</div><div className="kp2-side-total-v">{kpM(trainTotal(train), p.currency)}</div></div>
          </div>
          <div className="kp2-table-wrap"><TrainTableView trips={train.trips} currency={p.currency} /></div>
        </div>
        {train.note && <div className="kp2-note">* {train.note}</div>}
      </div>

      <div className="kp2-section">
        <div className="kp2-tabs">
          <KPTab tone="gray" emoji="🔑"><div className="kp2-tab-title">Проживание</div></KPTab>
          <KPTab tone="amber" emoji=""><div className="kp2-tab-amber-row"><div className="kp2-tab-num">{acc.guests}</div><div className="kp2-tab-cap">гостей</div></div></KPTab>
          <KPTab tone="coral" emoji=""><div className="kp2-tab-cap kp2-tab-cap-light">локация</div><div className="kp2-tab-strong">{acc.location.split('\n').map((l, i) => <div key={i}>{l}</div>)}</div></KPTab>
        </div>
        {acc.variants.map((v) => (
          <div className="kp2-row" key={v.id}>
            <div className="kp2-side">
              <div className="kp2-side-label">{v.name}</div>
              {p.approvedVariant === v.id && <Pill tone="green">Выбран клиентом</Pill>}
              <div className="kp2-side-total"><div className="kp2-side-total-l">Итого</div><div className="kp2-side-total-v">{kpM(accVarTotal(v), p.currency)}</div></div>
            </div>
            <div className="kp2-table-wrap"><AccTableView rows={v.rows} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}


function FixVariantModal({ open, proposal, onClose, onFix }) {
  const vs = proposal ? pVariants(proposal) : [];
  const [pick, setPick] = useState(vs[0] ? vs[0].id : null);
  useEffect(() => { if (proposal) setPick(pVariants(proposal)[0].id); }, [proposal]);
  if (!open || !proposal) return null;
  const isTrain = proposal.docType === 'train';
  return (
    <Drawer open={open} onClose={onClose} title="Зафиксировать выбранный вариант" sub="Клиент согласовал предложение" width="min(480px, 94vw)"
      footer={<>
        <Button variant="secondary" style={{ flex: 1 }} onClick={onClose}>Отмена</Button>
        <Button style={{ flex: 1 }} icon="check" onClick={() => onFix(pick)}>Зафиксировать</Button>
      </>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {vs.map((v) => {
            const rowsCount = isTrain ? proposal.accommodation.variants.find((x) => x.id === v.id).rows.length : proposal.variants.find((x) => x.id === v.id).items.length;
            return (
              <label key={v.id} className="off-card" style={{ display: 'flex', gridTemplateColumns: 'none', padding: '14px 16px', cursor: 'pointer', borderColor: pick === v.id ? 'var(--blue)' : 'var(--line)' }} onClick={() => setPick(v.id)}>
                <Radio on={pick === v.id} onChange={() => setPick(v.id)} />
                <div style={{ flex: 1, marginLeft: 12 }}><div style={{ fontWeight: 600 }}>{v.name}</div><div style={{ fontSize: 13, color: 'var(--muted)' }}>{rowsCount} {isTrain ? plural(rowsCount, ['номер', 'номера', 'номеров']) : 'услуг'}</div></div>
                <div style={{ fontWeight: 700 }}>{kpM(v.total, proposal.currency)}</div>
              </label>
            );
          })}
        </div>
    </Drawer>
  );
}

const KP_ADD_TYPES = ['Авиа', 'ЖД', 'Гостиница', 'Трансфер', 'Автобус', 'Группа'];
const KP_KIND_CODE = { 'Авиа': 'avia', 'ЖД': 'rail', 'Гостиница': 'hotel', 'Трансфер': 'transfer', 'Автобус': 'bus', 'Группа': 'tour', 'Отель': 'hotel', 'Аэроэкспресс': 'aeroexpress', 'Бизнес-зал': 'lounge', 'Страховка': 'insurance', 'Виза': 'visa', 'Тур': 'tour' };
const KP_KIND_LABEL = Object.fromEntries(Object.entries(KP_KIND_CODE).map(([label, code]) => [code, label]));



function proposalTemplateToUi(template) {
  let body = {};
  try { body = JSON.parse(template.body || '{}'); } catch (_) { body = {}; }
  return {
    id: template.id,
    code: template.code,
    name: template.name,
    desc: body.desc || `${(body.items || []).length} услуг(и)`,
    items: Array.isArray(body.items) ? body.items : [],
    version: template.template_version,
  };
}




function orderDateLabel(o) {
  if (o.createdOn) return fmtDate(o.createdOn);
  return o.date || '—';
}
// Заказ по номеру: раньше на его месте собиралась фиктивная карточка с чужим
// оператором и датой, из-за чего открывался несуществующий заказ.
function orderByNo(no, orders = []) {
  const source = orders.length ? orders : (typeof ORDERS !== 'undefined' ? ORDERS : []);
  return source.find((o) => String(o.no) === String(no)) || null;
}

function OrderPickerDrawer({ onPick, onClose, orders, title = 'Выбор заказа', sub }) {
  return <UnifiedBindPicker open modes={['order']} orderOptions={orders?.length ? orders : undefined} title={title} sub={sub} onClose={onClose} onPick={selection => { onPick(selection.order); onClose(); }} />;
}



function KpServicePicker({ scopeId = 'standalone', ...props }) {
  return <DraftScope name={`kp-service-picker/${scopeId}`}><KpServicePickerContent {...props} scopeId={scopeId} /></DraftScope>;
}

function KpServicePickerContent({ participants = [], currency = getDefaultCurrency(), scopeId, items = [], initialKind, initialFlightDirection, allowedKinds, tripContext, onPersonUpdated, onRemove, onEdit, onAdd, onClose, onSaveDraft, onDiscardSelection }) {
  const toast = useToast();
  const [kind, setKind] = useDraftState('picker', 'kind', initialKind || 'Авиа');
  const selectedTravellers = tripContext?.travellers;
  const serviceParticipants = selectedTravellers ? travellerPeople(selectedTravellers) : participants;
  let selectedCounts, peopleError = '';
  if (selectedTravellers?.length) { try { selectedCounts = proposalPassengerCounts(selectedTravellers, tripContext.travel_start); } catch (error) { peopleError = error.message; } }
  const defaultParams = { trip: 'ow', from: 'FRU', to: 'IST', depDate: null, retDate: null, pax: { adt: 1, chd: 0, infNoSeat: 0, infSeat: 0, special: {}, subsidized: {} }, currency, cabin: 'Эконом', baggage: false, flex: false, direct: false, airline: '', ...(typeof PAX_DEFAULT_OPTIONS !== 'undefined' ? PAX_DEFAULT_OPTIONS : {}) };
  if (tripContext?.route && tripContext.travel_start && tripContext.travel_end) {
    try { const planned = proposalSearchPlan({ ...tripContext, travellers:undefined, groups:[{kind:'avia'}] }).find(row => row.kind === 'avia'); if (planned?.criteria) Object.assign(defaultParams, { from:planned.criteria.origin, to:planned.criteria.destination, depDate:new Date(`${tripContext.travel_start}T12:00:00`), retDate:new Date(`${tripContext.travel_end}T12:00:00`) }); } catch { /* Keep the editable mask when route is incomplete. */ }
  }
  if (selectedCounts) defaultParams.pax = selectedCounts;
  const [aviaParams, setAviaParams] = useDraftState('picker', 'aviaParams', defaultParams);
  useEffect(() => { if (initialFlightDirection) setAviaParams(selectSplitFlightLeg(selectFlightTicketMode(aviaParams, 'split'), initialFlightDirection)); }, [initialFlightDirection]);
  if (selectedTravellers?.length) {
    try { selectedCounts = proposalPassengerCounts(selectedTravellers, ufDateIso(aviaParams.depDate) || tripContext.travel_start); peopleError = ''; }
    catch (error) { selectedCounts = null; peopleError = error.message; }
  }
  useEffect(() => { if (initialKind && initialKind !== kind) setKind(initialKind); }, [initialKind]);
  const [added, setAdded] = useState(0);
  const [confirmClose, setConfirmClose] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closeError, setCloseError] = useState('');
  const searchDrafts = useDraftControls();
  const [, markSavedSearch] = useDraftState('picker', 'title', '');
  const draftStatus = useDraftStatus();
  const requestClose = () => {
    if (saving) return;
    setCloseError('');
    if (added || searchDrafts.hasWork(kind, {aviaParams:defaultParams}) || JSON.stringify(aviaParams) !== JSON.stringify(defaultParams)) setConfirmClose(true);
    else onClose();
  };
  const saveAndClose = async () => {
    if (saving || draftStatus.failed) return;
    setSaving(true); setCloseError('');
    try {
      if (onSaveDraft && await onSaveDraft() === false) throw new Error('Не удалось сохранить КП. Продолжите работу и повторите сохранение.');
      markSavedSearch('Подбор услуг для КП'); setConfirmClose(false); onClose();
    } catch (error) { setCloseError(error.message); }
    finally { setSaving(false); }
  };
  const norm = (o, k) => ({ kind: KP_KIND_CODE[k] || k, offer: o._backendOfferId || o.offerId || o.backendOfferId || o.selectedOffer?.id || null, currency: resolveCurrency(o.currency), title: o.title || o.main || o.route || (o.from && o.to ? o.from + ' → ' + o.to : k), traveller_ids: o.flightPersonIds || o.guestPersonIds || o.insuredPersonIds || selectedTravellers?.map(person=>person.person_id) || [], flight_direction: o.flightDirection || null, sub: o.sub || o.fareName || (typeof o.fare === 'string' ? o.fare : '') || '', cost: Number(o.cost ?? o.total ?? o.price?.amount ?? o.price ?? o.sum), fee: Number(o.fee || 0) });
  const add = (value, k) => {
    if (selectedTravellers && !selectedTravellers.length) {toast('Выберите командируемых в КП','warn');return false;}
    const items = (Array.isArray(value) ? value : [value]).map(item => norm(item, k));
    if (items.some(item => item.currency !== currency || !Number.isFinite(item.cost) || !Number.isFinite(item.fee))) { toast('Проверьте стоимость и валюту: выбранные услуги должны быть в валюте КП', 'warn'); return false; }
    let accepted = 0;
    for (const item of items) if (onAdd(item) !== false) accepted += 1;
    if (!accepted) return false;
    setAdded(n => n + accepted); toast(`Добавлено в КП: ${accepted}`, 'ok'); return true;
  };
  return (
    <StackPanel closeOnBackdrop workspace className="free-booking free-booking-workspace" title="Подбор услуг для КП" width="min(1320px,96vw)" onClose={requestClose}
      footer={<>
        <SelectionSummary caption="Состав КП" count={items.length} currency={currency} amount={items.length && items.every(item => item.price !== '' && item.price != null && Number.isFinite(Number(item.price))) ? items.reduce((sum,item) => sum+Number(item.price),0) : null}>Услуги ещё не забронированы</SelectionSummary>
        <Button icon="check" onClick={requestClose}>Готово</Button>
      </>}>
      <ProposalComposition items={items} currency={currency} onEdit={onEdit} onRemove={onRemove} />
      {selectedTravellers && <p className="kp-explanation">Командируемые: {selectedTravellers.length} · {selectedTravellers.map(person=>person.name).join(', ')}</p>}
      {kind === 'Авиа' && <ProposalTravellerValidation error={peopleError} travellers={selectedTravellers} date={ufDateIso(aviaParams.depDate) || tripContext?.travel_start} onPersonUpdated={onPersonUpdated} />}
      <p className="kp-picker-hint">Выберите услуги через общую форму поиска. Они добавятся в черновик КП; бронирование не запускается.</p>

        <FreeBookingPanel selectionMode="proposal" participants={serviceParticipants} tripContext={tripContext} allowedKinds={allowedKinds} kind={kind} setKind={setKind} aviaParams={selectedTravellers?.length ? {...aviaParams, pax:selectedCounts || {adt:0,chd:0,infNoSeat:0,infSeat:0,special:{},subsidized:{}}} : aviaParams} setAviaParams={setAviaParams}
          onAddAvia={item => add(item, 'Авиа')} onAddOther={(item, serviceKind) => add(item, serviceKind)} />
      <DraftCloseDialog open={confirmClose} title="Закрыть подбор для КП?" description="Сохранить параметры поиска и изменения предложения перед закрытием?"
        saveDisabled={saving || draftStatus.failed}
        note={closeError || (draftStatus.failed ? 'Не удалось сохранить поиск в браузере. Продолжите работу, чтобы не потерять данные.' : 'Параметры поиска сохранятся на этом устройстве, выбранные услуги — в черновике КП. Клиенту ничего не отправляется.')}
        onCancel={() => !saving && setConfirmClose(false)} onSave={saveAndClose}
        onDiscard={() => { if (saving) return; searchDrafts.clear(); onDiscardSelection?.(); setConfirmClose(false); onClose(); }} />
    </StackPanel>
  );
}




function KPModule({ order, services, participants, onApprove }) {
  const toast = useToast();
  const [reloadVersion, setReloadVersion] = useState(0);
  const [proposals, setProposals] = useState([]);
  const [view, setView] = useState('list');
  const [activeId, setActiveId] = useState(null);
  const [activeVar, setActiveVar] = useState(null);
  const [fixOpen, setFixOpen] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [sendTarget, setSendTarget] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [tplBuilder, setTplBuilder] = useState(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const docRef = useRef(null);

  useEffect(() => {
    const orderId = order?.id || order?.serverId || order?.orderId;
    if (!orderId) return;
    const controller = new AbortController();
    Promise.all([
      proposalsApi.list({ order: orderId }, controller.signal),
      proposalsApi.templates(controller.signal),
    ]).then(([proposalPayload, templatePayload]) => {
      setProposals(resultsOf(proposalPayload).map((item) => toLegacyProposal(item, [order])));
      setTemplates(resultsOf(templatePayload).map(proposalTemplateToUi));
    }).catch((error) => { if (error.name !== 'AbortError') toast(error.message || 'Не удалось загрузить КП', 'err'); });
    return () => controller.abort();
  }, [order?.id, order?.serverId, order?.orderId, reloadVersion]);

  const active = proposals.find((p) => p.id === activeId);
  const uid = (pre) => pre + Math.random().toString(36).slice(2, 7);
  const patch = (id, fn) => setProposals((ps) => ps.map((p) => (p.id === id ? fn(p) : p)));
  const withHist = (p, text) => ({ ...p, history: [...p.history, { t: kpNow(), text, who: (window.CURRENT_USER && CURRENT_USER.name) || 'Оператор' }] });

  const proposalItemPayload = (item, currency) => ({
    ...(item.service ? { service: item.service } : {}),
    ...(item.offer ? { offer: item.offer } : {}),
    service_kind: KP_KIND_CODE[item.kind] || item.kind || item.service_kind || '',
    title: item.title || 'Услуга',
    description: item.sub || item.description || '',
    quantity: 1,
    price_amount: String(Number(item.cost || 0) + Number(item.fee || 0)),
    price_currency: resolveCurrency(currency),
  });
  const proposalTrainVariantsPayload = (proposal) => {
    const currency = resolveCurrency(proposal.currency);
    const trainItems = (proposal.train?.trips || []).map((trip) => proposalItemPayload({
      kind: 'rail',
      title: [trip.carrier, trip.number, trip.route].filter(Boolean).join(' · ') || 'ЖД переезд',
      sub: [trip.dep && `отпр. ${trip.dep}`, trip.arr && `приб. ${trip.arr}`, trip.class && `класс ${trip.class}`].filter(Boolean).join(' · '),
      cost: trip.cost,
      fee: 0,
    }, currency));
    const variants = [];
    if (trainItems.length) variants.push({ name: 'Поезд', items: trainItems });
    (proposal.accommodation?.variants || []).forEach((variant) => {
      variants.push({
        name: variant.name || 'Проживание',
        items: (variant.rows || []).map((row) => proposalItemPayload({
          kind: 'hotel',
          title: row.hotel || 'Проживание',
          sub: [row.room, row.dateIn && row.dateOut ? `${row.dateIn} - ${row.dateOut}` : '', row.meal].filter(Boolean).join(' · '),
          cost: row.cost,
          fee: 0,
        }, currency)),
      });
    });
    return variants.length ? variants : [{ name: 'Поезд + проживание', items: [] }];
  };
  const proposalDraftPayload = (proposal) => ({
    version: proposal.version,
    currency: resolveCurrency(proposal.currency),
    valid_until: kpValidUntilIso(proposal.validUntil),
    variants: proposal.docType === 'train' ? proposalTrainVariantsPayload(proposal) : (proposal.variants || []).map((variant) => ({
      name: variant.name,
      items: (variant.items || []).map((item) => proposalItemPayload(item, proposal.currency)),
    })),
  });
  const persistProposal = async (items, name) => {
    try {
      const validUntil = new Date(); validUntil.setDate(validUntil.getDate() + 7);
      const currency = resolveCurrency(items[0]?.currency, order.currency, order.base_currency);
      if (items.some(item => resolveCurrency(item.currency, currency) !== currency)) throw new Error('Разделите услуги разных валют по отдельным КП');
      const created = await proposalsApi.create({ order: order.id, recipient: order.client || '', type: 'standard', purpose: 'Предложение клиенту', currency, valid_until: validUntil.toISOString(), variants: [{ name, items: items.map((item) => proposalItemPayload(item, currency)) }] });
      const proposal = toLegacyProposal(created, [order]);
      setProposals((list) => [proposal, ...list]); setActiveId(proposal.id); setActiveVar(proposal.variants[0]?.id || null); setView('edit');
      toast('Черновик КП создан', 'ok');
    } catch (error) { toast(error.message || 'Не удалось создать КП', 'err'); }
  };
  const createProposal = () => {
    const items = services.map((s) => ({ id: uid('i'), service: s.serverId || s.id, kind: s.kind, title: s.title, sub: s.sub, cost: Number(s.sum ?? s.client_total ?? 0), fee: 0, currency: s.currency }));
    persistProposal(items, 'Вариант A');
  };
  const openEdit = (p) => { setActiveId(p.id); setActiveVar(p.docType === 'train' ? null : p.variants[0].id); setView('edit'); };
  const openPreview = (p) => { setActiveId(p.id); setView('preview-workspace'); };


  const createFromTemplate = (tpl) => {
    const items = tpl.items.map((s) => ({ id: uid('i'), kind: s.kind, title: s.title, sub: s.sub, cost: s.cost, fee: s.fee }));
    persistProposal(items, tpl.name);
  };
  const persistTemplate = async (template) => {
    const code = template.code || `kp-${Date.now().toString(36)}`;
    const created = await proposalsApi.createTemplate({
      code,
      name: template.name,
      body: JSON.stringify({ desc: template.desc, items: template.items }),
    });
    return { ...template, id: created.id, code, version: created.template_version };
  };
  const saveAsTemplate = async () => {
    const v = active.variants.find((x) => x.id === activeVar) || active.variants[0];
    const tpl = { name: v.name + ' · ' + active.id, desc: v.items.length + ' услуг(и) · ' + kpM(varTotal(v), active.currency),
      items: v.items.map((it) => ({ kind: it.kind, title: it.title, sub: it.sub, cost: it.cost, fee: it.fee })) };
    try {
      const saved = await persistTemplate(tpl);
      setTemplates((t) => [saved, ...t]); toast('Вариант сохранён как шаблон', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сохранить шаблон', 'err'); }
  };
  const delTemplate = async (id) => {
    try {
      await proposalsApi.deleteTemplate(id);
      setTemplates((t) => t.filter((x) => x.id !== id));
      toast('Шаблон удалён', 'ok');
    } catch (error) { toast(error.message || 'Не удалось удалить шаблон', 'err'); }
  };


  const addVariant = (dup) => {
    const nvId = uid('v'); const base = dup ? active.variants.find((v) => v.id === activeVar) : null;
    const nv = { id: nvId, name: 'Вариант ' + String.fromCharCode(65 + active.variants.length), items: base ? base.items.map((it) => ({ ...it, id: uid('i') })) : [] };
    patch(active.id, (p) => withHist({ ...p, variants: [...p.variants, nv] }, dup ? 'Дублирован вариант' : 'Добавлен новый вариант'));
    setActiveVar(nvId);
  };
  const delVariant = (vid) => {
    if (active.variants.length <= 1) { toast('Должен остаться хотя бы один вариант', 'err'); return; }
    const next = active.variants.find((v) => v.id !== vid);
    patch(active.id, (p) => ({ ...p, variants: p.variants.filter((v) => v.id !== vid) }));
    if (activeVar === vid) setActiveVar(next.id);
  };
  const renameVariant = (vid, name) => patch(active.id, (p) => ({ ...p, variants: p.variants.map((v) => (v.id === vid ? { ...v, name } : v)) }));


  const setItems = (fn) => patch(active.id, (p) => ({ ...p, variants: p.variants.map((v) => (v.id === activeVar ? { ...v, items: fn(v.items) } : v)) }));
  const updItem = (id, f, val) => setItems((items) => items.map((it) => (it.id === id ? { ...it, [f]: val } : it)));
  const delItem = (id) => setItems((items) => items.filter((it) => it.id !== id));
  const moveItem = (idx, dir) => setItems((items) => { const a = [...items]; const j = idx + dir; if (j < 0 || j >= a.length) return a; [a[idx], a[j]] = [a[j], a[idx]]; return a; });
  const addItem = (kind) => setItems((items) => [...items, { id: uid('i'), kind, title: 'Новая услуга', sub: '', cost: 0, fee: 0 }]);
  const addItemFromOffer = (kpItem) => setItems((items) => [...items, { id: uid('i'), ...kpItem }]);
  const saveTemplateFromBuilder = async (t) => {
    try {
      const saved = await persistTemplate(t);
      if (t.id) await proposalsApi.deleteTemplate(t.id);
      setTemplates((list) => [saved, ...list.filter((x) => x.id !== t.id)]);
      setTplBuilder(undefined);
      toast('Шаблон «' + t.name + '» сохранён', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сохранить шаблон', 'err'); }
  };

  const archiveProposal = async (proposal) => {
    try {
      const server = await proposalsApi.archive(proposal.serverId, proposal.version);
      setProposals((list) => list.filter((item) => item.id !== proposal.id));
      if (activeId === proposal.id) setActiveId(null);
      toast(`${server.number || proposal.id} архивировано`, 'ok');
    } catch (error) { toast(error.message || 'Не удалось архивировать КП', 'err'); }
  };
  const bookApprovedAvia = async () => {
    try {
      const payload = await servicesApi.list({ order: order.id, kind: 'avia' });
      const candidates = resultsOf(payload).filter((service) => ['proposed', 'approval'].includes(service.status));
      if (!candidates.length) return toast('Нет авиауслуг, готовых к бронированию', 'info');
      await Promise.all(candidates.map((service) => servicesApi.transition(service.id, { target_status: 'booked', version: service.version })));
      toast(`Забронировано авиауслуг: ${candidates.length}`, 'ok');
    } catch (error) { toast(error.message || 'Не удалось забронировать авиауслуги', 'err'); }
  };
  const generateApprovedDocuments = async () => {
    try {
      const document = await documentsApi.create({ order: order.id, kind: 'other', title: `Документы по ${active.id}`, source: 'generated' });
      await documentsApi.generate(document.id, { context: { proposal: active.id, order: order.no } });
      toast('Документы сформированы в backend', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сформировать документы', 'err'); }
  };

  const setStatus = () => toast('Статус КП меняется через backend-действия: отправка, согласование или архивирование', 'warn');
  const setField = (f, val) => patch(active.id, (p) => ({ ...p, [f]: val }));
  const saveActiveDraft = async () => {
    if (!active?.serverId) { toast('Сначала создайте КП в backend', 'err'); return; }
    try {
      const activeVariantName = active.variants?.find((variant) => variant.id === activeVar)?.name;
      const saved = await proposalsApi.replaceDraft(active.serverId, proposalDraftPayload(active));
      const proposal = toLegacyProposal(saved, [order]);
      patch(active.id, () => proposal);
      setActiveId(proposal.id);
      setActiveVar(proposal.variants.find((variant) => variant.name === activeVariantName)?.id || proposal.variants[0]?.id || null);
      toast('Изменения КП сохранены в backend', 'ok');
    } catch (error) { toast(error.message || 'Не удалось сохранить изменения КП', 'err'); }
  };
  const sendToClient = () => setSendTarget(active);
  const doSendProposal = async (p, channel) => {
    try {
      let server = await proposalsApi.detail(p.serverId);
      if (server.status === 'draft') server = await proposalsApi.prepare(server.id, server.version);
      if (server.status === 'prepared') server = await proposalsApi.send(server.id, server.version);
      patch(p.id, () => ({ ...toLegacyProposal(server, [order]), sentChannel: channel }));
      setSendTarget(null); toast(p.id + ' отправлено по каналу «' + channel + '»', 'ok', { title: 'КП отправлено клиенту', action: { label: 'Открыть «Ком. предложения»', route: 'offers' } });
    } catch (error) { toast(error.message || 'Не удалось отправить КП', 'err'); }
  };
  const sendPanel = sendTarget && <ProposalSendPanel proposal={sendTarget} participants={participants} onSend={(ch) => doSendProposal(sendTarget, ch)} onClose={() => setSendTarget(null)} />;
  const fixVariant = async (vid) => {
    const vname = (pVariants(active).find((v) => v.id === vid) || {}).name;
    try {
      const server = await proposalsApi.approve(active.serverId, active.version, vid, true);
      patch(active.id, () => toLegacyProposal(server, [order]));
      setFixOpen(false); toast('Вариант зафиксирован — услуги готовы к бронированию', 'ok');
      onApprove && onApprove(vid);
    } catch (error) { toast(error.message || ('Не удалось зафиксировать вариант ' + vname), 'err'); }
  };


  if (view === 'templates') {
    return (
      <div className="fade-in">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <Button variant="secondary" size="sm" icon="chevLeft" onClick={() => setView('list')}>Все КП</Button>
          <span style={{ fontWeight: 700, color: 'var(--ink)' }}>Шаблоны КП</span>
          <span style={{ color: 'var(--muted)', fontSize: 14 }}>· {templates.length} шаблон(ов)</span>
          <div style={{ flex: 1 }} />
          <Button icon="plus" onClick={() => setTplBuilder(null)}>Конструктор шаблона</Button>
        </div>
        {templates.length === 0
          ? <div><EmptyState icon="template" title="Шаблонов пока нет" sub="Соберите шаблон в конструкторе или сохраните вариант КП как шаблон" /><div style={{ display: 'flex', justifyContent: 'center', marginTop: -12 }}><Button icon="plus" onClick={() => setTplBuilder(null)}>Открыть конструктор шаблона</Button></div></div>
          : (
            <div className="grid-2" style={{ alignItems: 'start' }}>
              {templates.map((t) => (
                <div className="card card-pad" key={t.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                    <div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 16 }}>{t.name}</div>
                    <ActionMenu trigger={<button className="btn btn-ghost btn-icon btn-sm"><Icon name="more" /></button>}
                      items={[{ icon: 'edit', label: 'Изменить в конструкторе', onClick: () => setTplBuilder(t) }, { sep: true }, { icon: 'trash', label: 'Удалить шаблон', danger: true, onClick: () => delTemplate(t.id) }]} />
                  </div>
                  <div style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 12 }}>{t.desc}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                    {t.items.map((it, i) => {
                      const k = SERVICE_KIND[it.kind] || SERVICE_KIND['Авиа'];
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <span className="airline-logo sm" style={{ background: k.color, width: 26, height: 26, borderRadius: 7 }}><Icon name={k.icon} style={{ width: 14, height: 14 }} /></span>
                          <span style={{ fontSize: 13, color: 'var(--body)', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</span>
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{kpM(it.cost + it.fee)}</span>
                        </div>
                      );
                    })}
                  </div>
                  <Button icon="plus" className="btn-block" onClick={() => createFromTemplate(t)}>Создать КП по шаблону</Button>
                </div>
              ))}
            </div>
          )}
        {tplBuilder !== undefined && <KPTemplateBuilder template={tplBuilder} onClose={() => setTplBuilder(undefined)} onSave={saveTemplateFromBuilder} />}
      </div>
    );
  }


  if (view === 'list') {
    if (!proposals.length) {
      return (
        <div className="fade-in">
          <EmptyState icon="template" title="Коммерческих предложений ещё нет" sub="Соберите варианты из услуг заказа, по шаблону — и отправьте клиенту" />
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16 }}>
            <Button icon="plus" onClick={createProposal}>Создать КП из заказа</Button>
            <Button variant="secondary" icon="template" onClick={() => setView('templates')}>Из шаблона</Button>
          </div>
        </div>
      );
    }
    return (
      <div className="fade-in">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <span style={{ color: 'var(--muted)', fontSize: 14 }}>{proposals.length} {plural(proposals.length, ['предложение', 'предложения', 'предложений'])} по заказу</span>
          <div style={{ flex: 1 }} />
          <Button variant="secondary" icon="template" onClick={() => setView('templates')}>Шаблоны</Button>
          <ActionMenu trigger={<Button icon="plus">Создать КП</Button>}
            items={[
              { icon: 'orders', label: 'Пустое из услуг заказа', onClick: createProposal },
              { sep: true },
              ...templates.map((t) => ({ icon: 'template', label: 'Из шаблона: ' + t.name, onClick: () => createFromTemplate(t) })),
            ]} />
        </div>
        <div className="grid-2" style={{ alignItems: 'start' }}>
          {proposals.map((p) => {
            const details = proposalListDetails(p);
            return <div className="card card-pad kp-order-card" key={p.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div><div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 16 }}>{p.id}</div>{p.interactive?.title && <div style={{fontWeight:600,marginTop:4}}>{details.title}</div>}<div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 2 }}>{p.docType === 'train' && <><Pill tone="teal">Поезд + Проживание</Pill>{' '}</>}{details.counts || `${pVariants(p).length} ${plural(pVariants(p).length, ['вариант','варианта','вариантов'])}`} · до {p.validUntil}</div></div>
                <Pill tone={KP_STATUS[p.status]}>{details.status}</Pill>
              </div>
              {details.revisionLabel && <div className="kp-muted">{details.revisionLabel}</div>}
              {details.unpublished && <p className="kp-muted">Есть неопубликованные изменения</p>}
              <div className="kv-row" style={{ borderBottom: 'none', padding: '6px 0' }}><span className="k">Сумма</span><span className="v" style={{ fontSize: 17 }}>{proposalSummary(p)}</span></div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <Button variant="secondary" size="sm" icon="edit" onClick={() => openEdit(p)}>Открыть</Button>
                <Button variant="secondary" size="sm" icon="eye" onClick={() => openPreview(p)}>Предпросмотр</Button>
                <ActionMenu trigger={<button className="btn btn-ghost btn-icon btn-sm"><Icon name="more" /></button>}
                  items={[{ icon: 'clock', label: 'История', onClick: () => { setActiveId(p.id); setHistOpen(true); } }, { icon: 'send', label: 'Отправить клиенту', onClick: () => { setActiveId(p.id); setSendTarget(p); } }, { sep: true }, { icon: 'inbox', label: 'Архивировать', onClick: () => archiveProposal(p) }]} />
              </div>
            </div>;
          })}
        </div>
        <KPHistoryDrawer open={histOpen} proposal={active} onClose={() => setHistOpen(false)} />
        {sendPanel}
      </div>
    );
  }


  if (view === 'preview' && active) {
    return (
      <div className="fade-in">
        <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          <Button variant="secondary" size="sm" icon="chevLeft" onClick={() => setView('list')}>Назад</Button>
          <div style={{ flex: 1 }} />
          <Button variant="secondary" icon="download" disabled={pdfBusy} onClick={() => {
            setPdfBusy(true);
            exportKpToPdf(docRef.current, active.id + '.pdf', (ok) => { setPdfBusy(false); toast(ok ? 'PDF сохранён' : 'Не удалось сформировать PDF', ok ? 'ok' : 'err'); });
          }}>{pdfBusy ? 'Формируем…' : 'Скачать PDF'}</Button>
          <Button icon="send" onClick={() => setSendTarget(active)}>Отправить клиенту</Button>
        </div>
        <div ref={docRef}>{active.docType === 'train' ? <KPTrainPreviewDoc proposal={active} /> : <KPPreviewDoc proposal={active} participants={participants} />}</div>
        {sendPanel}
      </div>
    );
  }


  const updTrip = (tripId, f, val) => patch(active.id, (p) => ({ ...p, train: { ...p.train, trips: p.train.trips.map((t) => (t.id === tripId ? { ...t, [f]: val } : t)) } }));
  const addTrip = () => patch(active.id, (p) => ({ ...p, train: { ...p.train, trips: [...p.train.trips, { id: uid('t'), carrier: 'Поезд', number: '', route: '', dateDep: '', timeDep: '', dateArr: '', timeArr: '', price: 0, asb: 0, sa: 0, qty: 1, cost: 0, note: '', cls: '', extra: '' }] } }));
  const delTrip = (tripId) => patch(active.id, (p) => ({ ...p, train: { ...p.train, trips: p.train.trips.filter((t) => t.id !== tripId) } }));
  const setTrainField = (f, val) => patch(active.id, (p) => ({ ...p, train: { ...p.train, [f]: val } }));

  const updAccRow = (varId, rowId, f, val) => patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, variants: p.accommodation.variants.map((v) => (v.id !== varId ? v : { ...v, rows: v.rows.map((r) => (r.id === rowId ? { ...r, [f]: val } : r)) })) } }));
  const addAccRow = (varId) => patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, variants: p.accommodation.variants.map((v) => (v.id !== varId ? v : { ...v, rows: [...v.rows, { id: uid('r'), hotel: '', room: '', address: '', dateIn: '', timeIn: '', dateOut: '', timeOut: '', price: 0, asb: 0, sa: 0, qty: 1, cost: 0, note: '', meal: '', point: '' }] })) } }));
  const delAccRow = (varId, rowId) => patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, variants: p.accommodation.variants.map((v) => (v.id !== varId ? v : { ...v, rows: v.rows.filter((r) => r.id !== rowId) })) } }));
  const addAccVariant = () => patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, variants: [...p.accommodation.variants, { id: uid('av'), name: 'Вариант ' + (p.accommodation.variants.length + 1), rows: [] }] } }));
  const delAccVariant = (varId) => { if (active.accommodation.variants.length <= 1) { toast('Должен остаться хотя бы один вариант проживания', 'err'); return; } patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, variants: p.accommodation.variants.filter((v) => v.id !== varId) } })); };
  const renameAccVariant = (varId, name) => patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, variants: p.accommodation.variants.map((v) => (v.id === varId ? { ...v, name } : v)) } }));
  const setAccField = (f, val) => patch(active.id, (p) => ({ ...p, accommodation: { ...p.accommodation, [f]: val } }));


  if (['edit', 'preview-workspace'].includes(view) && active) {
    return <InteractiveProposal ServicePicker={KpServicePicker} OrderPicker={OrderPickerDrawer} proposalId={active.serverId} initialPreview={view === 'preview-workspace'} orders={[order]} onChanged={() => setReloadVersion(value => value + 1)} onClose={() => { setView('list'); setReloadVersion(value => value + 1); }} />;
  }
  if (view === 'legacy-edit' && active) {
    const isTrain = active.docType === 'train';
    const v = !isTrain ? (active.variants.find((x) => x.id === activeVar) || active.variants[0]) : null;
    const canFix = active.status === 'Отправлено клиенту' || active.status === 'На согласовании';
    const approved = active.status === 'Согласовано';
    return (
      <div className="fade-in">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" icon="chevLeft" onClick={() => setView('list')}>Все КП</Button>
          <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{active.id}</span>
          <KPStatusControl status={active.status} onChange={setStatus} />
          <div style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" icon="clock" onClick={() => setHistOpen(true)}>История</Button>
          {!isTrain && <Button variant="secondary" size="sm" icon="template" onClick={saveAsTemplate}>В шаблон</Button>}
          {!approved && <Button variant="secondary" size="sm" icon="check" onClick={saveActiveDraft}>Сохранить изменения</Button>}
          <Button variant="secondary" size="sm" icon="eye" onClick={() => setView('preview')}>Предпросмотр</Button>
          {!approved && !canFix && <Button size="sm" icon="send" onClick={sendToClient}>Отправить клиенту</Button>}
          {canFix && <Button size="sm" icon="check" onClick={() => setFixOpen(true)}>Зафиксировать вариант</Button>}
        </div>

        {approved && (
          <div className="kp-bulk">
            <Icon name="checkCircle" style={{ width: 24, height: 24, color: 'var(--green)' }} />
            <div style={{ flex: 1 }}><div style={{ fontWeight: 700, color: 'var(--ink)' }}>Вариант согласован клиентом</div><div style={{ fontSize: 13, color: 'var(--green)' }}>Запустите дальнейшее оформление по выбранным услугам</div></div>
            <Button size="sm" icon="plane" onClick={bookApprovedAvia}>Забронировать авиа</Button>
            <Button variant="secondary" size="sm" icon="docs" onClick={generateApprovedDocuments}>Сформировать документы</Button>
            <Button variant="secondary" size="sm" icon="finance" onClick={() => window.__toastNav && window.__toastNav('finance')}>Открыть финансы</Button>
          </div>
        )}

        {isTrain ? (
          <div className="kp2-doc kp2-doc-edit">
            <div className="kp2-section">
              <div className="kp2-tabs">
                <KPTab tone="gray" emoji="🚆"><div className="kp2-tab-title">Поезд</div></KPTab>
                <KPTab tone="amber" emoji=""><div className="kp2-tab-amber-row"><input className="kp2-tab-num kp2-tab-input" type="number" value={active.train.passengers} onChange={(e) => setTrainField('passengers', +e.target.value)} /><div className="kp2-tab-cap">пассажиров</div></div></KPTab>
                <KPTab tone="coral" emoji=""><div className="kp2-tab-cap kp2-tab-cap-light">направление</div><input className="kp2-tab-strong kp2-tab-input kp2-tab-input-light" value={active.train.direction} onChange={(e) => setTrainField('direction', e.target.value)} /></KPTab>
              </div>
              <div className="kp2-row">
                <div className="kp2-side">
                  <div className="kp2-side-label">В обе стороны</div>
                  <div className="kp2-side-total"><div className="kp2-side-total-l">Итого</div><div className="kp2-side-total-v">{kpM(trainTotal(active.train), active.currency)}</div></div>
                </div>
                <div className="kp2-table-wrap">
                  <table className="kp2-table kp2-table-edit">
                    <thead><tr><th>Перевозчик</th><th>Номер</th><th>Маршрут</th><th>Дата</th><th>Отправление</th><th>Дата</th><th>Прибытие</th><th>Цена</th><th>АСБ</th><th>СА</th><th>Кол-во</th><th>Стоимость</th><th>Примечание</th><th>Класс</th><th>Дополнительно</th><th style={{ width: 30 }}></th></tr></thead>
                    <tbody>
                      {active.train.trips.map((t) => (
                        <tr key={t.id}>
                          <td><input className="kp2-cell" value={t.carrier} onChange={(e) => updTrip(t.id, 'carrier', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.number} onChange={(e) => updTrip(t.id, 'number', e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-wide" value={t.route} onChange={(e) => updTrip(t.id, 'route', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.dateDep} onChange={(e) => updTrip(t.id, 'dateDep', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.timeDep} onChange={(e) => updTrip(t.id, 'timeDep', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.dateArr} onChange={(e) => updTrip(t.id, 'dateArr', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.timeArr} onChange={(e) => updTrip(t.id, 'timeArr', e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-num" type="number" value={t.price} onChange={(e) => updTrip(t.id, 'price', +e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-num" type="number" value={t.asb} onChange={(e) => updTrip(t.id, 'asb', +e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-num" type="number" value={t.sa} onChange={(e) => updTrip(t.id, 'sa', +e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-num" type="number" value={t.qty} onChange={(e) => updTrip(t.id, 'qty', +e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-num" type="number" value={t.cost} onChange={(e) => updTrip(t.id, 'cost', +e.target.value)} /></td>
                          <td><input className="kp2-cell kp2-cell-wide" value={t.note} onChange={(e) => updTrip(t.id, 'note', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.cls} onChange={(e) => updTrip(t.id, 'cls', e.target.value)} /></td>
                          <td><input className="kp2-cell" value={t.extra} onChange={(e) => updTrip(t.id, 'extra', e.target.value)} /></td>
                          <td><button className="icon-btn" onClick={() => delTrip(t.id)}><Icon name="trash" style={{ width: 16, height: 16 }} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button className="btn btn-ghost btn-sm kp2-add-row" onClick={addTrip}><Icon name="plus" style={{ width: 16, height: 16 }} />Рейс</button>
                </div>
              </div>
              <div style={{ marginTop: 12 }}><Field label="Примечание к стоимости"><Input value={active.train.note} onChange={(e) => setTrainField('note', e.target.value)} /></Field></div>
            </div>

            <div className="kp2-section">
              <div className="kp2-tabs">
                <KPTab tone="gray" emoji="🔑"><div className="kp2-tab-title">Проживание</div></KPTab>
                <KPTab tone="amber" emoji=""><div className="kp2-tab-amber-row"><input className="kp2-tab-num kp2-tab-input" type="number" value={active.accommodation.guests} onChange={(e) => setAccField('guests', +e.target.value)} /><div className="kp2-tab-cap">гостей</div></div></KPTab>
                <KPTab tone="coral" emoji=""><div className="kp2-tab-cap kp2-tab-cap-light">локация</div><textarea className="kp2-tab-strong kp2-tab-input kp2-tab-input-light kp2-tab-textarea" value={active.accommodation.location} onChange={(e) => setAccField('location', e.target.value)} /></KPTab>
              </div>
              {active.accommodation.variants.map((av) => (
                <div className="kp2-row" key={av.id}>
                  <div className="kp2-side">
                    <input className="kp2-side-label kp2-side-label-input" value={av.name} onChange={(e) => renameAccVariant(av.id, e.target.value)} />
                    {active.approvedVariant === av.id && <Pill tone="green">Выбран клиентом</Pill>}
                    <div className="kp2-side-total"><div className="kp2-side-total-l">Итого</div><div className="kp2-side-total-v">{kpM(accVarTotal(av), active.currency)}</div></div>
                    {active.accommodation.variants.length > 1 && <button className="btn btn-ghost btn-sm" onClick={() => delAccVariant(av.id)}><Icon name="trash" style={{ width: 14, height: 14 }} />Удалить</button>}
                  </div>
                  <div className="kp2-table-wrap">
                    <table className="kp2-table kp2-table-edit">
                      <thead><tr><th>Гостиница</th><th>Номер</th><th>Адрес</th><th>Дата</th><th>Заезд</th><th>Дата</th><th>Выезд</th><th>Цена</th><th>АСБ</th><th>СА</th><th>Кол-во</th><th>Стоимость</th><th>Примечание</th><th>Питание</th><th>Точка</th><th style={{ width: 30 }}></th></tr></thead>
                      <tbody>
                        {av.rows.map((r) => (
                          <tr key={r.id}>
                            <td><input className="kp2-cell" value={r.hotel} onChange={(e) => updAccRow(av.id, r.id, 'hotel', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.room} onChange={(e) => updAccRow(av.id, r.id, 'room', e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-wide" value={r.address} onChange={(e) => updAccRow(av.id, r.id, 'address', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.dateIn} onChange={(e) => updAccRow(av.id, r.id, 'dateIn', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.timeIn} onChange={(e) => updAccRow(av.id, r.id, 'timeIn', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.dateOut} onChange={(e) => updAccRow(av.id, r.id, 'dateOut', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.timeOut} onChange={(e) => updAccRow(av.id, r.id, 'timeOut', e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-num" type="number" value={r.price} onChange={(e) => updAccRow(av.id, r.id, 'price', +e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-num" type="number" value={r.asb} onChange={(e) => updAccRow(av.id, r.id, 'asb', +e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-num" type="number" value={r.sa} onChange={(e) => updAccRow(av.id, r.id, 'sa', +e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-num" type="number" value={r.qty} onChange={(e) => updAccRow(av.id, r.id, 'qty', +e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-num" type="number" value={r.cost} onChange={(e) => updAccRow(av.id, r.id, 'cost', +e.target.value)} /></td>
                            <td><input className="kp2-cell kp2-cell-wide" value={r.note} onChange={(e) => updAccRow(av.id, r.id, 'note', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.meal} onChange={(e) => updAccRow(av.id, r.id, 'meal', e.target.value)} /></td>
                            <td><input className="kp2-cell" value={r.point} onChange={(e) => updAccRow(av.id, r.id, 'point', e.target.value)} /></td>
                            <td><button className="icon-btn" onClick={() => delAccRow(av.id, r.id)}><Icon name="trash" style={{ width: 16, height: 16 }} /></button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <button className="btn btn-ghost btn-sm kp2-add-row" onClick={() => addAccRow(av.id)}><Icon name="plus" style={{ width: 16, height: 16 }} />Номер</button>
                  </div>
                </div>
              ))}
              <Button variant="secondary" size="sm" icon="plus" onClick={addAccVariant} style={{ marginTop: 6 }}>Вариант проживания</Button>
            </div>

            <div className="card card-pad" style={{ marginTop: 18 }}>
              <Field label="Валюта"><Select options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` }))} value={active.currency} onChange={(e) => setField('currency', e.target.value)} /></Field>
              <div style={{ height: 14 }} />
              <ValidUntilField value={active.validUntil} onChange={(v) => setField('validUntil', v)} />
            </div>
          </div>
        ) : (
          <>
            <div className="kp-var-tabs">
              {active.variants.map((vr) => (
                <button key={vr.id} className={'tab' + (vr.id === activeVar ? ' active' : '')} onClick={() => setActiveVar(vr.id)}>
                  {vr.name}{active.approvedVariant === vr.id && ' ✓'}<span className="tab-count">{kpM(varTotal(vr), active.currency)}</span>
                </button>
              ))}
              <ActionMenu trigger={<button className="btn btn-ghost btn-icon btn-sm"><Icon name="plus" /></button>}
                items={[{ icon: 'plus', label: 'Новый вариант', onClick: () => addVariant(false) }, { icon: 'copy', label: 'Дублировать текущий', onClick: () => addVariant(true) }]} />
            </div>

            <div className="kp-edit">
              <div className="kp-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <input className="cell-input" style={{ maxWidth: 320, fontWeight: 600 }} value={v.name} onChange={(e) => renameVariant(v.id, e.target.value)} />
                  <div style={{ flex: 1 }} />
                  <Button size="sm" icon="search" onClick={() => setPickerOpen(true)}>Подобрать услугу</Button>
                  <ActionMenu trigger={<Button variant="secondary" size="sm" icon="plus">Вручную</Button>}
                    items={KP_ADD_TYPES.map((t) => ({ icon: SERVICE_KIND[t].icon, label: 'Пустая строка: ' + t, onClick: () => addItem(t) }))} />
                  {active.variants.length > 1 && <Button variant="ghost" size="sm" icon="trash" onClick={() => delVariant(v.id)}>Удалить вариант</Button>}
                </div>

                <div className="table-card">
                  <table className="tbl">
                    <thead><tr><th style={{ width: 36 }}></th><th>Тип</th><th>Услуга</th><th style={{ width: 110, textAlign: 'right' }}>Стоимость</th><th style={{ width: 110, textAlign: 'right' }}>Сервис. сбор</th><th style={{ width: 100, textAlign: 'right' }}>Итого</th><th style={{ width: 40 }}></th></tr></thead>
                    <tbody>
                      {v.items.length === 0 ? (
                        <tr><td colSpan={7}><EmptyState icon="inbox" title="В варианте нет услуг" sub="Добавьте услугу через кнопку «Услуга»" /></td></tr>
                      ) : v.items.map((it, idx) => {
                        const k = SERVICE_KIND[it.kind] || SERVICE_KIND['Авиа'];
                        return (
                          <tr key={it.id}>
                            <td><div className="row-handle"><button disabled={idx === 0} onClick={() => moveItem(idx, -1)}><Icon name="chevUp" style={{ width: 16, height: 16 }} /></button><button disabled={idx === v.items.length - 1} onClick={() => moveItem(idx, 1)}><Icon name="chevDown" style={{ width: 16, height: 16 }} /></button></div></td>
                            <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><span className="airline-logo sm" style={{ background: k.color, width: 28, height: 28, borderRadius: 8 }}><Icon name={k.icon} style={{ width: 16, height: 16 }} /></span><Pill tone={k.tone}>{it.kind}</Pill></span></td>
                            <td><input className="cell-input" value={it.title} onChange={(e) => updItem(it.id, 'title', e.target.value)} style={{ marginBottom: 5 }} /><input className="cell-input" value={it.sub} placeholder="Описание" onChange={(e) => updItem(it.id, 'sub', e.target.value)} style={{ fontSize: 12, color: 'var(--muted)' }} /></td>
                            <td><input className="cell-input cell-num" type="number" value={it.cost} onChange={(e) => updItem(it.id, 'cost', +e.target.value)} /></td>
                            <td><input className="cell-input cell-num" type="number" value={it.fee} onChange={(e) => updItem(it.id, 'fee', +e.target.value)} /></td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--ink)' }}>{kpM(it.cost + it.fee, active.currency)}</td>
                            <td><button className="icon-btn" onClick={() => delItem(it.id)}><Icon name="trash" /></button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="kp-aside">
                <div className="card card-pad">
                  <h3 className="card-title" style={{ fontSize: 16, marginBottom: 10 }}>Итог варианта</h3>
                  <div className="oc-kpi"><span className="l">Стоимость услуг</span><span className="v">{kpM(varCost(v), active.currency)}</span></div>
                  <div className="oc-kpi"><span className="l">Сервисные сборы</span><span className="v">{kpM(varFee(v), active.currency)}</span></div>
                  <div className="oc-kpi"><span className="l" style={{ fontWeight: 700, color: 'var(--ink)' }}>Итого</span><span className="v" style={{ fontSize: 18 }}>{kpM(varTotal(v), active.currency)}</span></div>
                </div>
                <div className="card card-pad">
                  <Field label="Валюта"><Select options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` }))} value={active.currency} onChange={(e) => setField('currency', e.target.value)} /></Field>
                  <div style={{ height: 14 }} />
                  <ValidUntilField value={active.validUntil} onChange={(v) => setField('validUntil', v)} />
                </div>
                <div className="card card-pad">
                  <h3 className="card-title" style={{ fontSize: 16, marginBottom: 10 }}>Участники</h3>
                  {(participants || ORDER_PARTICIPANTS).map((p, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}><Avatar name={p.name} size={30} /><div><div style={{ fontSize: 14, fontWeight: 600 }}>{p.name}</div><div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.role}</div></div></div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        <FixVariantModal open={fixOpen} proposal={active} onClose={() => setFixOpen(false)} onFix={fixVariant} />
        <KPHistoryDrawer open={histOpen} proposal={active} onClose={() => setHistOpen(false)} />
        {pickerOpen && <KpServicePicker participants={participants} onAdd={addItemFromOffer} onClose={() => setPickerOpen(false)} />}
        {sendPanel}
      </div>
    );
  }
  return null;
}


function KPTemplateBuilder({ template, onClose, onSave }) {
  const toast = useToast();
  const uid = (p) => p + Math.random().toString(36).slice(2, 7);
  const [name, setName] = useState(template ? template.name : '');
  const [desc, setDesc] = useState(template ? template.desc : '');
  const [items, setItems] = useState(template ? template.items.map((it) => ({ id: uid('i'), ...it })) : []);
  const total = items.reduce((s, it) => s + (+it.cost || 0) + (+it.fee || 0), 0);
  const upd = (id, f, val) => setItems((xs) => xs.map((it) => (it.id === id ? { ...it, [f]: val } : it)));
  const add = (kind) => setItems((xs) => [...xs, { id: uid('i'), kind, title: 'Новая услуга', sub: '', cost: 0, fee: 0 }]);
  const del = (id) => setItems((xs) => xs.filter((it) => it.id !== id));
  const save = () => {
    if (!name.trim()) { toast('Введите название шаблона', 'err'); return; }
    onSave({ id: template ? template.id : 'TPL-' + Date.now().toString(36).slice(-4).toUpperCase(), name: name.trim(), desc: desc.trim() || (items.length + ' услуг(и)'), items: items.map((it) => ({ kind: it.kind, title: it.title, sub: it.sub, cost: +it.cost || 0, fee: +it.fee || 0 })) });
  };
  return (
    <StackPanel title={template ? 'Конструктор шаблона · ' + template.name : 'Конструктор шаблона КП'} width="min(1040px,96vw)" onClose={onClose}
      footer={<><div style={{ flex: 1, alignSelf: 'center', color: 'var(--muted)', fontSize: 13 }}>Позиций: {items.length} · Итого {kpM(total)}</div><Button variant="secondary" onClick={onClose}>Отмена</Button><Button icon="check" onClick={save}>Сохранить шаблон</Button></>}>
      <div className="form-grid" style={{ marginBottom: 16 }}>
        <Field label="Название шаблона" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Напр. «Стамбул · пакет Стандарт»" /></Field>
        <Field label="Описание"><Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Кратко о составе" /></Field>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <PanelSub style={{ margin: 0, flex: 1 }}>Состав шаблона</PanelSub>
        <ActionMenu trigger={<Button size="sm" icon="plus">Добавить позицию</Button>}
          items={KP_ADD_TYPES.map((t) => ({ icon: SERVICE_KIND[t].icon, label: t, onClick: () => add(t) }))} />
      </div>
      <div className="table-card">
        <table className="tbl">
          <thead><tr><th>Тип</th><th>Услуга</th><th style={{ width: 110, textAlign: 'right' }}>Стоимость</th><th style={{ width: 110, textAlign: 'right' }}>Сервис. сбор</th><th style={{ width: 100, textAlign: 'right' }}>Итого</th><th style={{ width: 40 }}></th></tr></thead>
          <tbody>
            {items.length === 0
              ? <tr><td colSpan={6}><EmptyState icon="inbox" title="Позиций нет" sub="Добавьте услуги в шаблон" /></td></tr>
              : items.map((it) => {
                const k = SERVICE_KIND[it.kind] || SERVICE_KIND['Авиа'];
                return (
                  <tr key={it.id}>
                    <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><span className="airline-logo sm" style={{ background: k.color, width: 28, height: 28, borderRadius: 8 }}><Icon name={k.icon} style={{ width: 16, height: 16 }} /></span><Pill tone={k.tone}>{it.kind}</Pill></span></td>
                    <td><input className="cell-input" value={it.title} onChange={(e) => upd(it.id, 'title', e.target.value)} style={{ marginBottom: 5 }} /><input className="cell-input" value={it.sub} placeholder="Описание" onChange={(e) => upd(it.id, 'sub', e.target.value)} style={{ fontSize: 12, color: 'var(--muted)' }} /></td>
                    <td><input className="cell-input cell-num" type="number" value={it.cost} onChange={(e) => upd(it.id, 'cost', +e.target.value)} /></td>
                    <td><input className="cell-input cell-num" type="number" value={it.fee} onChange={(e) => upd(it.id, 'fee', +e.target.value)} /></td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--ink)' }}>{kpM((+it.cost || 0) + (+it.fee || 0))}</td>
                    <td><button className="icon-btn" onClick={() => del(it.id)}><Icon name="trash" /></button></td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </StackPanel>
  );
}

function KPHistoryDrawer({ open, proposal, onClose }) {
  return (
    <Drawer open={open && !!proposal} onClose={onClose} title={proposal ? 'История · ' + proposal.id : 'История'}>
      {proposal && (
        <div className="timeline">
          {[...proposal.history].reverse().map((h, i) => (
            <div className="tl-item" key={i}><span className="tl-dot" /><span className="tl-line" />
              <div><div className="tl-time">{h.t} · {h.who}</div><div className="tl-text">{h.text}</div></div></div>
          ))}
        </div>
      )}
    </Drawer>
  );
}


const KP_DOC_TYPES = [{ value: 'generic', label: 'Обычное (услуги: авиа, гостиница, трансфер…)' }, { value: 'train', label: 'Поезд + Проживание' }];


const KP_SOURCES = [
  { value: 'order', label: 'Из заказа', icon: 'briefcase' },
  { value: 'request', label: 'Из заявки / обращения', icon: 'inbox' },
  { value: 'chat', label: 'Из чата с клиентом', icon: 'chat' },
  { value: 'email', label: 'Из письма / мессенджера', icon: 'mail' },
  { value: 'manual', label: 'Вручную (без исходных данных)', icon: 'edit' },
];
const KP_SOURCE_FLOW = {
  order: {
    title: 'Выберите заказ',
    text: 'Данные клиента и услуги берём из карточки заказа. После создания можно сразу открыть подбор или конструктор КП.',
    inputLabel: '',
    inputPlaceholder: '',
    base: 'services',
    steps: ['Выбрать заказ', 'Проверить получателя и срок', 'Использовать услуги заказа или открыть подбор', 'Собрать и сохранить КП'],
  },
  request: {
    title: 'Заявка или обращение',
    text: 'Вставьте краткое содержание обращения и привяжите его к рабочему заказу. Далее проверьте параметры и переходите к подбору услуг.',
    inputLabel: 'Текст заявки / обращения',
    inputPlaceholder: 'Например: клиент просит Бишкек — Стамбул на 2 пассажиров, даты 12-18 августа, багаж нужен...',
    base: 'recognize',
    steps: ['Вставить текст заявки', 'Выбрать рабочий заказ', 'Проверить распознанные параметры', 'Подобрать услуги и собрать КП'],
  },
  chat: {
    title: 'Чат с клиентом',
    text: 'Вставьте сообщение или выжимку из чата. CRM покажет, какие данные нужно проверить перед подбором.',
    inputLabel: 'Сообщение из чата',
    inputPlaceholder: 'Скопируйте сюда сообщение клиента из чата...',
    base: 'recognize',
    steps: ['Вставить сообщение', 'Выбрать рабочий заказ', 'Подтвердить маршрут/даты/пассажиров', 'Перейти к подбору услуг'],
  },
  email: {
    title: 'Письмо или мессенджер',
    text: 'Вставьте текст письма/сообщения, затем привяжите КП к заказу и проверьте недостающие параметры.',
    inputLabel: 'Текст письма / сообщения',
    inputPlaceholder: 'Скопируйте сюда письмо или сообщение из мессенджера...',
    base: 'recognize',
    steps: ['Вставить письмо', 'Выбрать рабочий заказ', 'Проверить извлеченные данные', 'Сформировать варианты КП'],
  },
  manual: {
    title: 'Ручное создание',
    text: 'Заполните задачу своими словами, выберите заказ и переходите к ручному подбору услуг.',
    inputLabel: 'Что нужно подобрать',
    inputPlaceholder: 'Например: подобрать авиа + гостиницу для клиента, 1 пассажир, даты ориентировочные...',
    base: 'manual',
    steps: ['Описать задачу', 'Выбрать рабочий заказ', 'Вручную подобрать услуги', 'Собрать КП'],
  },
};
const KP_PURPOSE_TYPES = ['Обычное предложение', 'Альтернативный вариант', 'Предложение по обмену', 'После изменения стоимости', 'Повторное предложение', 'По вынужденному изменению', 'По задержке или отмене', 'Комбинированное'];
function kpDefaultValidDate() {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString('ru-RU');
}
function KPCreateModal({ open, onClose, onCreated, orders = [] }) {
  const toast = useToast();
  const [travellers, setTravellers] = useDraftState('proposal-create', 'travellers', []);
  const [travellersDeferred, setTravellersDeferred] = useDraftState('proposal-create', 'travellers_deferred', false);
  const [pendingRecipient, setPendingRecipient] = useState(null);
  const [contact, setContact] = useDraftState('proposal-create', 'contact_ref', null);
  const [payer, setPayer] = useDraftState('proposal-create', 'payer_ref', null);
  const [recipientRef, setRecipientRef] = useDraftState('proposal-create', 'recipientRef', null);
  const [recipient, setRecipient] = useDraftState('proposal-create', 'recipient', '');
  const [title, setTitle] = useDraftState('proposal-create', 'title', '');
  const [route, setRoute] = useDraftState('proposal-create', 'route', '');
  const [start, setStart] = useDraftState('proposal-create', 'start', '');
  const [end, setEnd] = useDraftState('proposal-create', 'end', '');
  const [orderNo, setOrderNo] = useDraftState('proposal-create', 'orderNo', '');
  const [orderChoice, setOrderChoice] = useDraftState('proposal-create', 'orderChoice', null);
  const [manualRecipient, setManualRecipient] = useState(false);
  const [currency, setCurrency] = useDraftState('proposal-create', 'currency', getDefaultCurrency);
  const [note, setNote] = useDraftState('proposal-create', 'note', '');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [entityPickerOpen, setEntityPickerOpen] = useState(false);
  const [createdId, setCreatedId] = useDraftState('proposal-create', 'createdId', '');
  const controls = useDraftControls('proposal-create');
  const [closePrompt, setClosePrompt] = useState(false);
  const close = () => { if (busy) return; if (travellers.length || recipient || title || route || start || end || orderNo || note) setClosePrompt(true); else onClose(); };
  const selected = orders.find(order => String(order.no) === String(orderNo)) || (orderChoice && String(orderChoice.no) === String(orderNo) ? orderChoice : null);
  const unlinkOrder = () => { setOrderNo(''); setOrderChoice(null); };
  const companyId = recipientRef?.type === 'company' ? recipientRef.id : selected?.client_company;
  const applyRecipient = value => {
    setManualRecipient(false);
    if (value.mode === 'manual') {
      unlinkOrder(); setRecipientRef(null); setRecipient(value.label || ''); setManualRecipient(true);
    } else if (value.mode === 'order') {
      setOrderNo(String(value.order.no)); setOrderChoice(value.order);
      setRecipient(value.order.client || ''); setRecipientRef(null);
    } else {
      unlinkOrder(); setRecipient(value.mode === 'person' ? value.client : value.company.name);
      setRecipientRef({ type: value.mode, id: value.id });
    }
    setErrors(current => ({ ...current, recipient: '' })); setEntityPickerOpen(false);
  };
  const pickRecipient = value => {
    const nextCompany = value.mode === 'company' ? value.id : value.mode === 'order' ? value.order.client_company : null;
    if (travellers.length && (String(nextCompany || '') !== String(companyId || '') || (nextCompany && travellers.some(person => person.source?.type !== 'organization' || String(person.source.id) !== String(nextCompany))))) {
      setPendingRecipient(value); setEntityPickerOpen(false); return;
    }
    applyRecipient(value);
  };
  async function submit() {
    if (busy) return;
    const invalid = {};
    if (!recipient.trim() && !selected?.client) invalid.recipient = 'Выберите клиента или укажите получателя';
    if (!travellers.length && !travellersDeferred) invalid.travellers = 'Выберите командируемых или отметьте «Добавить командируемых позже»';
    if (!title.trim()) invalid.title = 'Укажите название предложения';
    const points = splitProposalRoute(route);
    if (route && !points.from.trim()) invalid.from = 'Укажите город отправления';
    if (route && !points.to.trim()) invalid.to = 'Укажите город назначения';
    if (end && (!start || ufDateIso(end) < ufDateIso(start))) invalid.end = 'Окончание должно быть не раньше начала поездки';
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      requestAnimationFrame(() => document.querySelector('.kp-create-drawer [aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    try {
      // Retain the created ID if the second request fails, so Retry cannot duplicate a proposal.
      const created = createdId ? await proposalsApi.detail(createdId) : await proposalsApi.create({ order: selected?.id || null, currency, recipient: (recipient || selected?.client || '').trim(), purpose: title.trim() || route.trim() || 'Предложение поездки', source: selected ? 'order' : 'manual', source_text: note.trim(), brief: { travellers, travellers_deferred: !travellers.length && travellersDeferred, recipient_ref: recipientRef, contact_ref: contact, payer_ref: payer }, variants: [] });
      setCreatedId(created.id);
      const workspace = await interactiveApi.get(created.id);
      await interactiveApi.save(created.id, workspace.version, { ...workspace.draft, title: title.trim() || route.trim() || 'Предложение поездки', recipient: (recipient || selected?.client || '').trim(), route: route.trim(), travel_start: ufDateIso(start), travel_end: ufDateIso(end), intro: note.trim(), currency, recipient_ref: recipientRef, travellers, travellers_deferred: !travellers.length && travellersDeferred, contact_ref: contact, payer_ref: payer });
      // The draft is already persisted. Open its constructor immediately;
      // a redundant detail refresh must not strand the user in creation.
      onCreated?.(toLegacyProposal(created, selected ? [selected] : []), 'builder');
      controls.clear(); onClose();
    } catch (error) { toast(error.message || 'Не удалось создать КП', 'err'); }
    finally { setBusy(false); }
  }
  if (!open) return null;
  return <Drawer open onClose={close} title="Создать коммерческое предложение" sub="Укажите клиента и поездку, затем подберите услуги в конструкторе." width="min(760px,96vw)" className="kp-workspace-drawer kp-create-drawer" footer={<div className="kp-inline-actions"><Button variant="secondary" disabled={busy} onClick={close}>Закрыть</Button><Button disabled={busy} onClick={submit}>{busy ? 'Создаём…' : 'Открыть конструктор'}</Button></div>}>
    <div className="kp-workspace">
      <section className="kp-section"><h2>Клиент и поездка</h2>
        <div className="kp-form-grid">
          <div className="kp-form-full"><Field label="Название предложения" required error={errors.title}><Input error={errors.title} aria-invalid={Boolean(errors.title)} locationAutocomplete={false} value={title} maxLength={255} onChange={e => setTitle(e.target.value)} placeholder={route || 'Например: Командировка в Стамбул'} /></Field></div>
          <div className="kp-recipient-field">
            <Field label="Для кого предложение" required error={errors.recipient}>
              <Button type="button" className="kp-recipient-button" variant="secondary" size="field" icon={selected ? 'briefcase' : recipientRef?.type === 'company' ? 'building' : 'user'} iconRight="chevRight" aria-invalid={Boolean(errors.recipient)} disabled={busy} onClick={() => setEntityPickerOpen(true)}>
                <span className="kp-recipient-value"><span>{recipient || 'Выбрать клиента, юрлицо или заказ'}</span>{selected && <small>Заказ {selected.no}</small>}</span>
              </Button>
              <div className="kp-recipient-actions">{selected ? <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={unlinkOrder}>Отвязать заказ</Button> : <span className="kp-field-note">Можно создать без привязки к заказу</span>}<Button type="button" variant="ghost" size="sm" disabled={busy} aria-expanded={manualRecipient} onClick={() => {if (!manualRecipient && companyId && travellers.length) setPendingRecipient({mode:'manual',label:recipient}); else setManualRecipient(value => !value);}}>{manualRecipient ? 'Скрыть ручной ввод' : 'Получатель вне картотеки'}</Button></div>
              {manualRecipient && <><p className="kp-field-note">Только подпись в КП. Карточка клиента и связь с заказом не создаются. Для учёта клиента выберите его из картотеки.</p><Input aria-label="Получатель вручную" error={errors.recipient} locationAutocomplete={false} value={recipient} maxLength={255} onChange={e => { setRecipient(e.target.value); setRecipientRef(null); unlinkOrder(); setErrors(current => ({ ...current, recipient: '' })); }} placeholder="Имя или компания для подписи КП" /></>}
            </Field>
          </div>
          <ProposalRouteFields errors={errors} value={route} onChange={setRoute} />
          <Field label="Даты поездки" error={errors.end}><TripDateRangeField startVal={start} endVal={end} error={errors.end} onChange={(from, to) => { setStart(from); setEnd(to); }} placeholder="Начало — окончание" /></Field>

          <Field label="Валюта предложения"><Select value={currency} options={CURRENCIES.map(item => ({ value: item.code, label: `${item.code} · ${item.name}` }))} onChange={e => setCurrency(e.target.value)} /></Field>
        </div>
      </section>
      <ProposalPeopleSection value={travellers} onChange={rows => {setTravellers(rows);setTravellersDeferred(!rows.length);setErrors(current=>({...current,travellers:''}));}} deferred={travellersDeferred} onDeferredChange={value => {setTravellersDeferred(value);setErrors(current=>({...current,travellers:''}));}} error={errors.travellers} companyId={companyId} orderId={selected?.id} disabled={busy} contact={contact} payer={payer} onRoleChange={(role,value)=>(role==='contact'?setContact:setPayer)(value)} />
      <section className="kp-section"><Field label="Комментарий для клиента" hint="Необязательно, попадёт в предложение"><textarea className="input" rows={3} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} placeholder="Цель поездки и важные условия…" /></Field></section>
      <p className="kp-explanation">Сейчас создаётся только черновик в CRM. В конструкторе добавьте варианты услуг и создайте ссылку для клиента. Письмо не отправляется, бронирование не запускается.</p>
    </div>
    {entityPickerOpen && <UnifiedBindPicker open title="Клиент, юрлицо или заказ" onClose={() => setEntityPickerOpen(false)} onPick={pickRecipient} />}
    <ConfirmDialog open={Boolean(pendingRecipient)} title="Изменить компанию КП?" message="Выбранные командируемые относятся к прежнему составу. Для нового получателя список будет очищен; сотрудников можно выбрать позже." confirmLabel="Изменить получателя" onCancel={() => setPendingRecipient(null)} onConfirm={() => {setTravellers([]);setTravellersDeferred(true);applyRecipient(pendingRecipient);setPendingRecipient(null);}} />
    <ConfirmDialog open={closePrompt} title="Сохранить форму создания КП?" message="Введённые данные сохранятся в черновиках на этом устройстве. Позже нажмите «Продолжить» в блоке черновиков. Клиенту ничего не отправляется." confirmLabel="Сохранить и закрыть" confirmVariant="primary" onCancel={() => setClosePrompt(false)} onConfirm={() => { setClosePrompt(false); onClose(); }} />
  </Drawer>;
}



function LegacyProposalSendPanel({ proposal, participants = [], onSend, onClose }) {
  const defChannel = proposal.order ? orderClientChannel(proposal.order) : 'email';
  const [channel, setChannel] = useState(defChannel);
  const meta = sendChannelMeta(channel);
  const cur = resolveCurrency(proposal.currency);
  const variants = proposal.variants || [];
  const multi = variants.length > 1;
  return (
    <StackPanel title={'Отправка КП ' + proposal.id + ' клиенту'} width="min(1020px,96vw)" onClose={onClose}
      footer={<>
        <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="lock" style={{ width: 14, height: 14 }} />Внутренние расчёты клиенту не отправляются
        </div>
        <div style={{ flex: 1 }} />
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <Button icon="send" onClick={() => onSend(channel)}>Отправить по каналу «{channel}»</Button>
      </>}>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{proposal.order ? `Канал связи, закреплённый за заказом № ${proposal.order}` : 'Выберите канал для самостоятельного КП'}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <Pill tone={meta.tone}><ChannelIcon channel={channel} size={14} style={{ verticalAlign: -2 }} /> {channel}</Pill>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>· {meta.adapt}</span>
            </div>
          </div>
          <div className="seg-toggle" style={{ flexWrap: 'wrap' }}>
            {Object.keys(SEND_CHANNELS).map((c) => (
              <button key={c} type="button" className={'seg-btn' + (channel === c ? ' active' : '')} style={{ flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 13 }} onClick={() => setChannel(c)}>
                <ChannelIcon channel={c} size={14} /><span>{c}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 10 }}>
        {multi ? 'Клиент получит альтернативные варианты и сможет выбрать один.' : 'Клиент получит комплект услуг одной поездки.'} Срок действия — до {proposal.validUntil}.
      </div>

      {proposal.docType === 'train'
        ? <div className="card card-pad">Документ «Поезд + Проживание» · заказ № {proposal.order}</div>
        : variants.map((vr) => (
          <div className="card card-pad" key={vr.id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <h3 className="card-title" style={{ fontSize: 15, margin: 0 }}>{vr.name}</h3>
              <Pill tone="blue">{(vr.items || []).length} карточек услуг</Pill>
              <div style={{ flex: 1 }} />
              <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{kpM(varTotal(vr), cur)}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(vr.items || []).map((it) => {
                const k = SERVICE_KIND[it.kind] || SERVICE_KIND['Авиа'];
                return (
                  <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span className="airline-logo sm" style={{ background: k.color, width: 26, height: 26, borderRadius: 7 }}><Icon name={k.icon} style={{ width: 14, height: 14 }} /></span>
                    <span style={{ flex: 1, minWidth: 0 }}>{it.title}{it.sub ? <span style={{ color: 'var(--muted)', fontSize: 12 }}> · {it.sub}</span> : ''}</span>
                    <span style={{ fontWeight: 600 }}>{kpM(it.cost + it.fee, cur)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
    </StackPanel>
  );
}




function LegacyStandaloneKPEditor({ proposal, orders = [], onClose, onSaved, onSend }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(proposal)));
  const [activeVariant, setActiveVariant] = useState(proposal.variants?.[0]?.id || null);
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(proposal)));
    setActiveVariant(proposal.variants?.[0]?.id || null);
  }, [proposal.serverId, proposal.version]);

  const uid = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const selectedOrder = orders.find((order) => String(order.no) === String(draft.order) || String(order.id) === String(draft.order));
  const variant = draft.variants.find((item) => item.id === activeVariant) || draft.variants[0];
  const editable = ['Черновик', 'Подготовлено'].includes(draft.status);
  const patch = (values) => setDraft((current) => ({ ...current, ...values }));
  const patchVariant = (variantId, updater) => setDraft((current) => ({
    ...current,
    variants: current.variants.map((item) => item.id === variantId ? updater(item) : item),
  }));
  const addVariant = () => {
    const id = uid('variant');
    setDraft((current) => ({
      ...current,
      variants: [...current.variants, { id, name: `Вариант ${current.variants.length + 1}`, items: [] }],
    }));
    setActiveVariant(id);
  };
  const removeVariant = (variantId) => {
    if (draft.variants.length === 1) return toast('В КП должен остаться хотя бы один вариант', 'err');
    const remaining = draft.variants.filter((item) => item.id !== variantId);
    patch({ variants: remaining });
    if (activeVariant === variantId) setActiveVariant(remaining[0].id);
  };
  const addItem = (kind = 'Авиа') => patchVariant(variant.id, (current) => ({
    ...current,
    items: [...current.items, { id: uid('item'), kind, title: '', sub: '', cost: 0, fee: 0 }],
  }));
  const patchItem = (itemId, values) => patchVariant(variant.id, (current) => ({
    ...current,
    items: current.items.map((item) => item.id === itemId ? { ...item, ...values } : item),
  }));
  const removeItem = (itemId) => patchVariant(variant.id, (current) => ({
    ...current,
    items: current.items.filter((item) => item.id !== itemId),
  }));
  const save = async () => {
    if (!editable || saving) return;
    if (draft.variants.some((item) => !item.name.trim())) return toast('Укажите названия вариантов', 'err');
    if (draft.variants.some((item) => item.items.some((entry) => !entry.title.trim()))) return toast('Заполните названия всех услуг', 'err');
    setSaving(true);
    try {
      const saved = await proposalsApi.replaceDraft(draft.serverId, {
        version: draft.version,
        order: selectedOrder?.id || null,
        purpose: draft.purpose || '',
        source: draft.source || 'manual',
        source_text: draft.source_text || '',
        recipient: draft.recipient || '',
        payment_terms: draft.payment_terms || '',
        brief: draft.brief || {},
        currency: resolveCurrency(draft.currency),
        valid_until: kpValidUntilIso(draft.validUntil),
        variants: draft.variants.map((item) => ({
          name: item.name,
          items: item.items.map((entry) => ({
            service_kind: KP_KIND_CODE[entry.kind] || entry.kind || entry.service_kind || '',
            title: entry.title,
            description: entry.sub || entry.description || '',
            quantity: 1,
            price_amount: String(Number(entry.cost || 0) + Number(entry.fee || 0)),
            price_currency: resolveCurrency(draft.currency),
          })),
        })),
      });
      const normalized = toLegacyProposal(saved, orders);
      onSaved(normalized);
      toast('КП сохранено', 'ok');
    } catch (error) {
      toast(error.message || 'Не удалось сохранить КП', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title={`Редактирование · ${draft.id}`}
      sub={selectedOrder ? `Связано с заказом № ${selectedOrder.no}` : 'Самостоятельное КП без обязательной привязки к заказу'}
      width="min(1120px,98vw)"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Закрыть</Button>
        <Button variant="secondary" icon="send" onClick={() => onSend(draft)}>Отправить клиенту</Button>
        <Button icon="check" disabled={!editable || saving} onClick={save}>{saving ? 'Сохраняем…' : 'Сохранить изменения'}</Button>
      </>}>
      {!editable && <div className="notice warn" style={{ marginBottom: 16 }}>После отправки КП зафиксировано. Для изменений создайте новый вариант предложения.</div>}
      <div className="form-grid" style={{ marginBottom: 18 }}>
        <Field label="Получатель"><Input value={draft.recipient || ''} disabled={!editable} onChange={(event) => patch({ recipient: event.target.value, client: event.target.value || 'Без получателя' })} placeholder="Клиент или компания" /></Field>
        <Field label="Назначение КП"><Input value={draft.purpose || ''} disabled={!editable} onChange={(event) => patch({ purpose: event.target.value })} /></Field>
        <Field label="Заказ" hint="необязательно">
          <div className="kp-order-control">
            <button type="button" className="input kp-order-button" disabled={!editable} onClick={() => setOrderPickerOpen(true)}>
              <Icon name="briefcase" />{selectedOrder ? <><b>№ {selectedOrder.no}</b><span>· {selectedOrder.client}</span></> : <span>Без заказа — выбрать…</span>}<Icon name="chevRight" />
            </button>
            {selectedOrder && editable && <button type="button" className="kp-order-clear" onClick={() => patch({ order: null })}>Отвязать</button>}
          </div>
        </Field>
        <Field label="Валюта"><Select disabled={!editable} options={CURRENCIES.map((item) => ({ value: item.code, label: `${item.code} · ${item.name}` }))} value={draft.currency} onChange={(event) => patch({ currency: event.target.value })} /></Field>
        <div className="full"><ValidUntilField value={draft.validUntil} onChange={(value) => patch({ validUntil: value })} /></div>
        <div className="full"><Field label="Условия оплаты" hint="необязательно"><Input disabled={!editable} value={draft.payment_terms || ''} onChange={(event) => patch({ payment_terms: event.target.value })} placeholder="Например: 100% до подтверждения" /></Field></div>
        <div className="full"><Field label="Исходный запрос / комментарий"><textarea disabled={!editable} className="input kp-source-text" rows={3} value={draft.source_text || ''} onChange={(event) => patch({ source_text: event.target.value })} /></Field></div>
      </div>

      <div className="kp-var-tabs">
        {draft.variants.map((item) => (
          <button key={item.id} type="button" className={'tab' + (item.id === variant?.id ? ' active' : '')} onClick={() => setActiveVariant(item.id)}>
            {item.name}<span className="tab-count">{kpM(varTotal(item), draft.currency)}</span>
          </button>
        ))}
        {editable && <Button variant="ghost" size="sm" icon="plus" onClick={addVariant}>Вариант</Button>}
      </div>

      {variant && <div className="card card-pad">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
          <Input disabled={!editable} value={variant.name} onChange={(event) => patchVariant(variant.id, (item) => ({ ...item, name: event.target.value }))} style={{ maxWidth: 360, fontWeight: 700 }} />
          <div style={{ flex: 1 }} />
          {editable && <ActionMenu trigger={<Button size="sm" icon="plus">Добавить услугу</Button>}
            items={KP_ADD_TYPES.map((kind) => ({ icon: SERVICE_KIND[kind]?.icon, label: kind, onClick: () => addItem(kind) }))} />}
          {editable && draft.variants.length > 1 && <Button variant="ghost" size="sm" icon="trash" onClick={() => removeVariant(variant.id)}>Удалить вариант</Button>}
        </div>
        <div className="table-card">
          <table className="tbl">
            <thead><tr><th>Тип</th><th>Услуга и описание</th><th style={{ width: 130 }}>Стоимость</th><th style={{ width: 130 }}>Сервисный сбор</th><th style={{ width: 120, textAlign: 'right' }}>Итого</th><th style={{ width: 42 }} /></tr></thead>
            <tbody>
              {variant.items.length ? variant.items.map((item) => (
                <tr key={item.id}>
                  <td><Select disabled={!editable} options={KP_ADD_TYPES} value={KP_KIND_LABEL[item.kind] || (KP_ADD_TYPES.includes(item.kind) ? item.kind : 'Авиа')} onChange={(event) => patchItem(item.id, { kind: event.target.value })} /></td>
                  <td><Input disabled={!editable} value={item.title} onChange={(event) => patchItem(item.id, { title: event.target.value })} placeholder="Название услуги" /><Input disabled={!editable} value={item.sub || ''} onChange={(event) => patchItem(item.id, { sub: event.target.value })} placeholder="Описание, маршрут, условия" style={{ marginTop: 6, fontSize: 12 }} /></td>
                  <td><Input disabled={!editable} type="number" min="0" value={item.cost} onChange={(event) => patchItem(item.id, { cost: Number(event.target.value) })} /></td>
                  <td><Input disabled={!editable} type="number" min="0" value={item.fee} onChange={(event) => patchItem(item.id, { fee: Number(event.target.value) })} /></td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{kpM(Number(item.cost || 0) + Number(item.fee || 0), draft.currency)}</td>
                  <td>{editable && <button type="button" className="icon-btn" onClick={() => removeItem(item.id)}><Icon name="trash" /></button>}</td>
                </tr>
              )) : <tr><td colSpan={6}><EmptyState icon="inbox" title="Вариант пока пуст" sub="Добавьте авиа, ЖД, гостиницу, трансфер или другую услугу" /></td></tr>}
            </tbody>
          </table>
        </div>
      </div>}
      {orderPickerOpen && <OrderPickerDrawer orders={orders} title="Связать КП с заказом" onPick={(order) => { patch({ order: order.no, client: order.client }); setOrderPickerOpen(false); }} onClose={() => setOrderPickerOpen(false)} />}
    </Drawer>
  );
}


function ProposalSendPanel({ proposal, onClose }) {
  return <InteractiveProposal ServicePicker={KpServicePicker} OrderPicker={OrderPickerDrawer} proposalId={proposal.serverId} onClose={onClose} />;
}

function StandaloneKPEditor({ proposal, orders = [], onClose, onSaved }) {
  return <InteractiveProposal ServicePicker={KpServicePicker} OrderPicker={OrderPickerDrawer} proposalId={proposal.serverId} orders={orders} onClose={onClose} onChanged={onSaved} />;
}

function OffersRegistry({ onOpenOrder, intent, onConsume, initialProposals = [], orders = [], onChanged }) {
  const toast = useToast();
  const normalizeProposal = (item) => item?.serverId ? item : toLegacyProposal(item, orders);
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [preview, setPreview] = useState(null);
  const [proposals, setProposals] = useState(() => initialProposals.map(normalizeProposal));
  const [createOpen, setCreateOpen] = useState(false);
  const [sendTarget, setSendTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const kpNow2 = () => (typeof kpNow === 'function' ? kpNow() : new Date().toLocaleString('ru-RU', RU_DATE_TIME));
  useEffect(() => { setProposals(initialProposals.map(normalizeProposal)); }, [initialProposals, orders]);
  const doSendProposal = async (p, channel) => {
    try {
      let server = await proposalsApi.detail(p.serverId);
      if (server.status === 'draft') server = await proposalsApi.prepare(server.id, server.version);
      if (server.status === 'prepared') server = await proposalsApi.send(server.id, server.version);
      const next = toLegacyProposal(server, orders);
      setProposals((items) => items.map((item) => item.serverId === server.id ? { ...next, sentChannel: channel } : item));
      onChanged?.(next);
      setSendTarget(null); toast(p.id + ' отправлено по каналу «' + channel + '»', 'ok', { title: 'КП отправлено клиенту', action: { label: 'Открыть «Ком. предложения»', route: 'offers' } });
    } catch (error) { toast(error.message, 'err'); }
  };
  const previewDocRef = useRef(null);
  const { sort, setSort, onSort, apply } = useSort({ col: 'created', dir: 'desc' });

  useEffect(() => { if (intent && intent.type === 'create') { setCreateOpen(true); onConsume && onConsume(); } }, [intent]);

  useEffect(() => {
    if (intent?.type !== 'open' || !intent.id) return;
    const proposal = proposals.find(p => String(p.serverId) === String(intent.id));
    if (proposal) { setEditTarget(proposal); onConsume?.(); return; }
    const controller = new AbortController();
    proposalsApi.detail(intent.id, controller.signal).then(server => {
      const next = toLegacyProposal(server, orders);
      setProposals(current => [next, ...current.filter(item => item.serverId !== next.serverId)]);
      setEditTarget(next); onChanged?.(next); onConsume?.();
    }).catch(error => { if (error.name !== 'AbortError') { toast(error.message, 'err'); onConsume?.(); } });
    return () => controller.abort();
  }, [intent?.type, intent?.id]);

  let rows = proposals.filter((p) => {
    if (fStatus && p.status !== fStatus) return false;
    if (q && !(`${p.id} ${p.client} ${p.order} ${p.interactive?.title || ""} ${p.interactive?.recipient || ""} ${p.interactive?.route || ""}`.toLowerCase().includes(q.toLowerCase()))) return false;
    return true;
  });
  rows = apply(rows, { id: (r) => r.id, order: (r) => r.order, created: (r) => r.created, total: (r) => r.interactive ? proposalListDetails(r).sortAmount : Math.max(...pVariants(r).map((v) => v.total)) });

  const counts = (st) => proposals.filter((p) => !st || p.status === st).length;
  const STATS = [['Всего', counts()], ['Ссылка создана', counts('Отправлено клиенту')], ['На согласовании', counts('На согласовании')], ['Согласовано', counts('Согласовано')]];

  return (
    <RegistryWorkspace route="offers" filterState={{ q, fStatus, sort }} onApplyFilters={saved => { setQ(saved.q); setFStatus(saved.fStatus); setSort(saved.sort); }} extraEntries={proposalDraftEntries(proposals, setEditTarget)} stats={<div className="grid-4">
          {STATS.map(([l, v]) => (<div className="stat-card" key={l}><div className="s-label">{l}</div><div className="s-value">{v}</div></div>))}
        </div>} toolbarItems={<>


          <FilterChip label="Статус" value={fStatus} onChange={setFStatus} options={KP_STATUS_FLOW} />
          <SearchBox value={q} onChange={setQ} placeholder="Поиск: № КП, клиент, заказ…" />
        </>}><div className="fade-in proposals-registry">
      <PageActions><Button icon="plus" onClick={() => setCreateOpen(true)}>Создать КП</Button></PageActions>
      <section className="section-workspace" aria-label="Рабочая область списка"><div className="table-card">
        {rows.length ? (
          <RegistryTable selectionLabel="КП" className="tbl">
            <thead><tr>
              <Th label="№ КП" col="id" sort={sort} onSort={onSort} />
              <Th label="Заказ" col="order" sort={sort} onSort={onSort} />
              <th>Клиент и поездка</th><th>Вариантов</th>
              <Th label="Сумма" col="total" sort={sort} onSort={onSort} style={{ textAlign: 'right' }} />
              <th>Действует до</th><th>Статус</th><th></th>
            </tr></thead>
            <tbody>
              {rows.map((p) => {
                const details = proposalListDetails(p);
                return <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setEditTarget(p)}>
                  <td className="t-strong">{p.id}</td>
                  <td>{p.order ? <span style={{ color: 'var(--blue)', fontWeight: 600 }}>№ {p.order}</span> : <span style={{ color: 'var(--muted)' }}>Без заказа</span>}</td>
                  <td><div className="kp-registry-context"><strong>{p.interactive?.recipient || p.client}</strong>{details.lines.map(line => <span key={line}>{line}</span>)}<small>{proposalContext(p.interactive || {}).dates}</small></div></td>
                  <td>{details.counts || pVariants(p).length}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{proposalSummary(p)}</td>
                  <td>{p.validUntil}</td>
                  <td><Pill tone={KP_STATUS[p.status]}>{details.status}</Pill>{details.revisionLabel && <div className="kp-muted">{details.revisionLabel}</div>}{details.unpublished && <small className="kp-muted">Есть неопубликованные изменения</small>}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <ActionMenu trigger={<button className="btn btn-ghost btn-icon btn-sm"><Icon name="more" /></button>}
                      items={[
                        { icon: 'edit', label: 'Редактировать', onClick: () => setEditTarget(p) },

                        ...(p.order ? [{ icon: 'orders', label: 'Перейти в заказ', onClick: () => { const o = orderByNo(p.order, orders); if (o) onOpenOrder(o); else toast('Заказ № ' + p.order + ' не найден', 'warn'); } }] : []),
                      ]} />
                  </td>
                </tr>;
              })}
            </tbody>
          </RegistryTable>
        ) : <EmptyState icon="template" title="Предложений не найдено" sub="Измените поиск или фильтры" />}
      </div></section>

      {preview && (
        <Drawer open onClose={() => setPreview(null)}
          width={preview.docType === 'train' ? 'min(1040px,97vw)' : 'min(780px,96vw)'}
          title={preview.id + (preview.order ? ' · заказ № ' + preview.order : ' · без заказа')}
          footer={<>
            <Button variant="secondary" icon="download" disabled={pdfBusy} onClick={() => {
              setPdfBusy(true);
              exportKpToPdf(previewDocRef.current, preview.id + '.pdf', (ok) => { setPdfBusy(false); toast(ok ? 'PDF сохранён' : 'Не удалось сформировать PDF', ok ? 'ok' : 'err'); });
            }}>{pdfBusy ? 'Формируем…' : 'Скачать PDF'}</Button>
            {preview.order && <Button variant="secondary" icon="orders" onClick={() => { const o = orderByNo(preview.order, orders); if (!o) { toast('Заказ № ' + preview.order + ' не найден', 'warn'); return; } setPreview(null); onOpenOrder(o); }}>Перейти в заказ</Button>}
          </>}>
          <div ref={previewDocRef} style={{ margin: '-28px -32px', padding: 24, background: 'var(--surface-2)' }}>{preview.docType === 'train' ? <KPTrainPreviewDoc proposal={preview} /> : <KPPreviewDoc proposal={preview} />}</div>
        </Drawer>
      )}

      <KPCreateModal open={createOpen} onClose={() => setCreateOpen(false)}
        onCreated={(np, mode) => {
          setProposals((ps) => [np, ...ps]);
          setEditTarget(np);
          onChanged?.(np);
        }} onOpenOrder={onOpenOrder} orders={orders} />
      {editTarget && <StandaloneKPEditor proposal={editTarget} orders={orders} onClose={() => setEditTarget(null)}
        onSaved={async () => {
          const saved = toLegacyProposal(await proposalsApi.detail(editTarget.serverId), orders);
          setProposals((items) => items.map((item) => item.serverId === saved.serverId ? saved : item));
          setEditTarget(current => current?.serverId === saved.serverId ? saved : current);
          onChanged?.(saved);
        }}
        onSend={(proposal) => { setEditTarget(null); setSendTarget(proposal); }} />}
      {sendTarget && <ProposalSendPanel proposal={sendTarget} onSend={(ch) => doSendProposal(sendTarget, ch)} onClose={() => setSendTarget(null)} />}
    </div></RegistryWorkspace>
  );
}

function OffersPage({ onOpenOrder, intent, onConsume, proposals = [], orders = [], onChanged }) {
  return (
    <PageActionProvider>
      <Topbar title="Коммерческие предложения" />
      <div className="content">
        <SectionInfo section="offers" /><OffersRegistry initialProposals={proposals} orders={orders} onOpenOrder={onOpenOrder} intent={intent} onConsume={onConsume} onChanged={onChanged} />

      </div>
    </PageActionProvider>
  );
}

Object.assign(window, { KPModule, KPPreviewDoc, KPCreateModal, ProposalSendPanel, OffersRegistry, OffersPage, FixVariantModal, KPHistoryDrawer, OrderPickerDrawer, KpServicePicker, KPTemplateBuilder });



export { kpM, varCost, varFee, varTotal, kpNow, trainTotal, accRowTotal, accVarTotal, pVariants, proposalSummary, exportKpToPdf, KPStatusControl, KPPreviewDoc, KPTab, TrainTableView, AccTableView, KPTrainPreviewDoc, FixVariantModal, KP_ADD_TYPES, orderDateLabel, OrderPickerDrawer, KpServicePicker, KPModule, KPTemplateBuilder, KPHistoryDrawer, KP_DOC_TYPES, KP_SOURCES, KP_PURPOSE_TYPES, KPCreateModal, ProposalSendPanel, StandaloneKPEditor, OffersRegistry, OffersPage };
