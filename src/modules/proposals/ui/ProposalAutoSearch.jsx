import { DateField } from '../../../shared/ui/DateFields.jsx';
import { ProposalTravellerValidation } from './ProposalTravellerValidation.jsx';
import { proposalPassengerCounts } from '../model/travellers.js';
import { useEffect, useRef, useState } from 'react';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { apiPath, apiRequest, resultsOf } from '../../../shared/api/client.js';
import { servicesApi } from '../../services/api.js';
import { KP_KINDS, kpMoney } from '../model/interactive.js';
import { proposalSearchPlan, autoProposalOption } from '../model/auto-search.js';
import { readableServiceTitle } from '../model/presentation.js';
export function ProposalAutoSearch({ proposalId, draft, companyId, onPolicySelect, onPersonUpdated, onAdd, onClose }) {
  const [prefs,setPrefs]=useDraftState(`proposal-auto/${proposalId}`,'preferences',{adults:1,cabin:'economy',direct:false,airlines:'',meal:'BB',flightTrip:'ow',flightDeparture:null,flightReturn:null});
  const [policies,setPolicies]=useState([]),[policyId,setPolicyId]=useState(draft.policy_id || ''),[policyError,setPolicyError]=useState('');
  const [policiesLoading,setPoliciesLoading]=useState(Boolean(companyId));
  const [rows,setRows]=useState([]),[messages,setMessages]=useState([]),[busy,setBusy]=useState(false),[added,setAdded]=useState([]);
  const departmentPolicies = [...new Set((draft.travellers || []).map(person=>person.source?.policy_id).filter(Boolean))];
  let peopleError = '';
  try { if (draft.travellers?.length) proposalPassengerCounts(draft.travellers, prefs.flightDeparture || draft.travel_start); } catch(error) { peopleError = error.message; }
  const request=useRef(null);
  const policySelect = useRef(onPolicySelect);
  policySelect.current = onPolicySelect;
  useEffect(() => {
    setPolicies([]); setPolicyError(''); setPolicyId('');
    setPoliciesLoading(Boolean(companyId));
    if (!companyId) { policySelect.current?.(null); return; }
    const c = new AbortController();
    apiRequest(apiPath(`companies/${companyId}/travel-policies/`), {signal:c.signal}).then(value => {
      if (c.signal.aborted) return;
      const active = resultsOf(value).filter(p => p.is_active && (!p.effective_from || p.effective_from <= draft.travel_start) && (!p.effective_to || p.effective_to >= draft.travel_end));
      setPolicies(active);
      const selected = active.find(p => departmentPolicies.length === 1 && p.id === departmentPolicies[0]) || active.find(p => p.id === draft.policy_id) || (active.length === 1 ? active[0] : null);
      setPolicyId(selected?.id || ''); policySelect.current?.(selected?.id || null);
    }).catch(e => { if (!c.signal.aborted) setPolicyError(e.message); })
      .finally(() => { if (!c.signal.aborted) setPoliciesLoading(false); });
    return () => c.abort();
  }, [companyId, draft.travel_start, draft.travel_end, JSON.stringify(departmentPolicies)]);
  const searchContext = JSON.stringify([companyId, draft.route, draft.travel_start, draft.travel_end, draft.currency, draft.travellers, (draft.groups || []).map(g => g.kind || g.options?.[0]?.kind), prefs, policyId]);
  useEffect(() => {
    request.current?.abort(); request.current = null;
    setRows([]); setMessages([]); setAdded([]); setBusy(false);
  }, [searchContext]);
  useEffect(()=>()=>request.current?.abort(),[]);
  const policy=policies.find(p=>p.id===policyId);
  const set=(key,value)=>setPrefs(current=>({...current,[key]:value}));
  const setFlightDate=(key,value)=>set(key,value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}` : value);
  const run=async()=>{
    if(busy || policiesLoading)return;
    if(departmentPolicies.length>1){setMessages(['Выбраны сотрудники с разными тревел-политиками отделов. Выполните раздельный подбор с проверкой каждой политики; единая политика для всего состава не подставляется.']);return;}
    if(departmentPolicies.length===1 && policyId!==departmentPolicies[0]){setMessages(['Примените тревел-политику выбранного отдела перед запуском']);return;}
    if(policyError || policies.length && !policy){setMessages(['Выберите применимую тревел-политику компании перед запуском']);return;}
    let plan;try{plan=proposalSearchPlan(draft,prefs);}catch(e){setMessages([e.message]);return;}
    const c=new AbortController();request.current=c;setBusy(true);setRows([]);setMessages([]);setAdded([]);
    try {
      for(const part of plan){
        if(c.signal.aborted)break;
        if(part.error){setMessages(current=>[...current,`${(part.label || KP_KINDS[part.kind])}: ${part.error}`]);continue;}
        const dates=[part.criteria.date,part.criteria.return_date,part.criteria.check_in,part.criteria.check_out].filter(Boolean);
        if(policy && dates.some(date=>policy.effective_from && date<policy.effective_from || policy.effective_to && date>policy.effective_to)){setMessages(current=>[...current,`${part.label || KP_KINDS[part.kind]}: тревел-политика не действует на выбранные даты услуги. Выберите подходящую политику или уточните даты.`]);continue;}
        setMessages(current=>[...current,`${(part.label || KP_KINDS[part.kind])}: запрашиваем поставщиков…`]);
        try{
          const created=await servicesApi.search({kind:part.kind,criteria:part.criteria});let offers=[],terminal=false;
          for(let n=0;n<90;n++){
            if(c.signal.aborted)break;
            const [status,payload]=await Promise.all([servicesApi.searchStatus(created.search_id,c.signal),servicesApi.offers(created.search_id,{page_size:100,sort:'cheap'},c.signal)]);
            offers=resultsOf(payload);terminal=['complete','completed','partial','failed','cancelled','error','done','expired'].includes(String(status.status||status.state).toLowerCase());
            if(terminal)break;
            await new Promise(resolve=>{const timer=setTimeout(resolve,1000);c.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve();},{once:true});});
          }
          if(c.signal.aborted)break;
          const comparable=offers.filter(o=>o.price?.currency===draft.currency && o.price?.amount!=null).sort((a,b)=>Number(a.price.amount)-Number(b.price.amount)).slice(0,20);
          const checked=await Promise.all(comparable.map(async offer=>{
            if(!policy)return{offer,check:null,flight_direction:part.flight_direction,label:part.label};
            const seg=offer.itinerary?.segments?.[0]||{},fare=offer.fare||{};
            const nights=Math.max(1,Math.round((new Date(draft.travel_end)-new Date(draft.travel_start))/86400000));
            const policyPrice=offer.kind==='hotel'?{...offer.price,amount:String(Number(offer.price.amount)/nights)}:offer.price;
            const check=await apiRequest(apiPath(`travel-policies/${policy.id}/check/`),{method:'POST',signal:c.signal,body:{offer:{kind:offer.kind,price:policyPrice,cabin:fare.cabin||seg.cabin,airline:seg.airline,hotel_category:offer.itinerary?.stars,meal_plan:fare.meal_plan||offer.itinerary?.meal_plan,advance_days:Math.max(0,Math.floor((new Date(part.criteria.date || draft.travel_start)-new Date())/86400000))}}});
            return{offer,check,flight_direction:part.flight_direction,label:part.label};
          }));
          if(!c.signal.aborted){setRows(current=>[...current,...checked]);setMessages(current=>[...current,`${(part.label || KP_KINDS[part.kind])}: найдено ${offers.length}, для сравнения показано ${checked.length}${terminal?'':'; поиск ещё выполняется, результаты предварительные'}`]);}
        }catch(e){if(!c.signal.aborted)setMessages(current=>[...current,`${(part.label || KP_KINDS[part.kind])}: ${e.message}`]);}
      }
    }finally{if(request.current===c)setBusy(false);}
  };
  return <Drawer open title="Автоматический подбор для КП" sub="Система ищет варианты по маршруту и датам. Добавление в КП и бронирование остаются под контролем оператора." width="min(980px,98vw)" className="kp-workspace-drawer" onClose={()=>{request.current?.abort();onClose();}} footer={<><Button variant="secondary" onClick={()=>{request.current?.abort();onClose();}}>Закрыть</Button><Button disabled={busy || policiesLoading} icon="search" onClick={run}>{busy?'Ищем предложения…':'Найти варианты'}</Button></>}>
    <div className="kp-workspace"><ProposalTravellerValidation error={peopleError} travellers={draft.travellers} date={prefs.flightDeparture || draft.travel_start} onPersonUpdated={onPersonUpdated} /><section className="kp-section"><h2>Предпочтения поездки</h2><div className="kp-form-grid"><Field label="Взрослые"><Input disabled={Boolean(draft.travellers?.length)} type="number" min="1" max="50" value={draft.travellers?.length || prefs.adults} onChange={e=>set('adults',e.target.value)} /></Field><Field label="Класс авиа"><Select value={prefs.cabin} options={[{value:'economy',label:'Эконом'},{value:'business',label:'Бизнес'}]} onChange={e=>set('cabin',e.target.value)} /></Field><Field label="Предпочтительные авиакомпании"><Input locationAutocomplete={false} value={prefs.airlines} onChange={e=>set('airlines',e.target.value)} placeholder="Коды через запятую: TK, SU" /></Field><Field label="Питание в отеле"><Select value={prefs.meal} options={['RO','BB','HB','FB','AI']} onChange={e=>set('meal',e.target.value)} /></Field></div><label className="kp-check"><input type="checkbox" checked={prefs.direct} onChange={e=>set('direct',e.target.checked)} />Только прямые перелёты</label><p className="kp-muted">Для детей, нескольких номеров, точного адреса трансфера и специальных категорий используйте ручной подбор в блоке услуги.</p></section>
    {draft.groups.some(group=>(group.kind || group.options?.[0]?.kind)==='avia') && <section className="kp-section">
      <h2>Авиабилеты</h2>
      <p className="kp-muted">Период командировки — ориентир. Даты перелётов задаются отдельно; раздельные билеты добавляются в разные блоки КП.</p>
      <div className="kp-form-grid">
        <Field label="Как подобрать билеты"><Select value={prefs.flightTrip || 'ow'} onChange={event=>set('flightTrip',event.target.value)}><option value="ow">Только туда</option><option value="rt">Туда-обратно одним билетом</option><option value="split">Туда и обратно раздельными билетами</option></Select></Field>
        <Field label="Вылет туда"><DateField value={prefs.flightDeparture || draft.travel_start} onChange={value=>setFlightDate('flightDeparture',value)} /></Field>
        {(prefs.flightTrip || 'ow') !== 'ow' && <Field label="Вылет обратно"><DateField value={prefs.flightReturn || draft.travel_end} onChange={value=>setFlightDate('flightReturn',value)} /></Field>}
      </div>
    </section>}
    <section className="kp-section"><h2>Тревел-политика</h2>{policiesLoading?<p role="status">Загружаем политики компании…</p>:policyError?<p className="kp-error">{policyError}</p>:policies.length?<><Field label="Применимая политика компании"><Select value={policyId} options={[{value:'',label:'Выберите политику'},...policies.map(p=>({value:p.id,label:`${p.name} · версия ${p.policy_version}`}))]} onChange={e=>{setPolicyId(e.target.value);onPolicySelect?.(e.target.value || null);}} /></Field>{policy&&<p className="kp-muted">Цепочка согласования: {policy.approver_chain?.join(' → ')||'В политике не задана'}. Нарушения показаны отдельно; проверка не считается согласованием.</p>}</>:<p className="kp-muted">{companyId?'Действующая тревел-политика для периода поездки не найдена.':'Получатель не связан с компанией. Тревел-политика не применяется.'}</p>}</section>
    {messages.length>0&&<section className="kp-section" role="status">{messages.map((message,i)=><p key={i}>{message}</p>)}{busy&&<Button variant="secondary" size="sm" onClick={()=>request.current?.abort()}>Остановить поиск</Button>}</section>}
    {rows.map(({offer,check,flight_direction,label})=><section className="kp-section kp-auto-offer" key={offer.id}><div className="kp-section-title"><div><span className="kp-kind">{label || KP_KINDS[offer.kind]}</span><h3>{readableServiceTitle(autoProposalOption(offer).title)}</h3></div><strong>{kpMoney(offer.price.amount,offer.price.currency)}</strong></div>{check&&<div className="kp-explanation"><strong>{check.verdict==='allowed'?'Соответствует проверенным условиям политики':'Требуется проверка по политике'}</strong>{(check.violations || []).map((v,i)=><p key={i}>{v.message}</p>)}{check.approver_chain?.length>0&&<p>Согласующие: {check.approver_chain.join(' → ')}</p>}</div>}<Button variant="secondary" disabled={added.includes(offer.id)||check?.verdict==='forbidden'} onClick={()=>{if(onAdd({...autoProposalOption(offer),flight_direction})!==false)setAdded(current=>[...current,offer.id]);}}>{added.includes(offer.id)?'Добавлено в КП':'Добавить вариант'}</Button></section>)}
    </div></Drawer>;
}
