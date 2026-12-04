import { useEffect, useRef, useState } from 'react';
import { PeoplePickerDrawer } from '../../clients/index.js';
import { servicesApi } from '../api.js';
import { StackPanel } from '../../locations/index.js';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { InfoNotice } from '../../../shared/ui/InfoNotice.jsx';
import { SelectionSummary } from '../../../shared/ui/SelectionSummary.jsx';
import { freeFlightDraft, freeFlightFareDetails, freeFlightFareOptions, freeFlightLocalPassengers, searchFreeFlightOffers } from './free-flight-search.js';
import { FlightFareSelector } from './FlightFareSelector.jsx';
import { FlightFareRulesPanel } from './FlightFareRulesPanel.jsx';
import { liveFlightOffer } from './live-flight-offer.js';
import { useFlightFareData } from './useFlightFareData.jsx';
import { formatMoney } from '../../../shared/lib/money.js';

export function PassengerFaresPanel({ offer, params, onClose, onAdd, selectionMode = 'booking', participants }) {
  const pax = freeFlightLocalPassengers(params.pax);
  const adultsOnly = pax.length > 0 && pax.every(p=>p.id.startsWith('adt-'));
  const [storedOffers,setOffers]=useState([]),[assignments,setAssignments]=useState({}),[people,setPeople]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [personSlot,setPersonSlot]=useState(null),[fareSlot,setFareSlot]=useState(null),[fareClass,setFareClass]=useState(null);
  const [inspected,setInspected]=useState(null),[rules,setRules]=useState(null),[rulesBusy,setRulesBusy]=useState(false),[rulesError,setRulesError]=useState('');
  const fareData=useFlightFareData(raw=>{const item={...liveFlightOffer(raw,individual),backendOffer:raw};setOffers(current=>current.map(old=>old.id===item.id?item:old));});
  const offers=storedOffers.map(item=>{const raw=fareData.records[item.id]?.offer;return raw?{...liveFlightOffer(raw,individual),backendOffer:raw}:item;});
  const version=useRef(0);
  const rulesVersion=useRef(0);
  const individual = {...params,pax:{adt:1,chd:0,infNoSeat:0,infSeat:0,special:{},subsidized:{}}};
  const load = async()=>{
    const request=++version.current;setLoading(true);setError('');
    try { const raw=await searchFreeFlightOffers(individual,servicesApi,undefined,{shouldContinue:()=>version.current===request});
      if(request!==version.current||!raw)return;
      const found=raw.map(item=>({...liveFlightOffer(item,individual),backendOffer:item}));
      // Compare full itinerary/provider, never divide the group fare by headcount.
      const matching=freeFlightFareOptions(offer,found).filter(item=>item.id!==offer.id).sort((a,b)=>(a.fare+a.fee)-(b.fare+b.fee));
      setOffers(matching);
      if(!matching.length)setError('Поставщик не вернул индивидуальные тарифы на этот перелёт. Измените поиск или оставьте общий тариф.');
    }catch(e){if(request===version.current)setError(e.message);}finally{if(request===version.current)setLoading(false);}
  };
  useEffect(()=>{if(adultsOnly)load();else setLoading(false);return()=>{version.current++;rulesVersion.current++;};},[]);
  const update=(id,key,value)=>setAssignments(cur=>({...cur,[id]:{...cur[id],[key]:value}}));
  const nameOf=person=>person?.full_name||[person?.surname,person?.given_name,person?.middle_name].filter(Boolean).join(' ');
  const chosen=pax.map(p=>({p,person:people.find(person=>person.id===assignments[p.id]?.person),offer:offers.find(offer=>offer.id===assignments[p.id]?.offer)}));
  const valid=adultsOnly&&pax.length>0&&!loading&&chosen.every(row=>row.person&&row.offer&&row.offer.currency===offer.currency)&&new Set(chosen.map(row=>row.person?.id)).size===pax.length;
  const total=chosen.reduce((sum,row)=>sum+(row.offer?row.offer.fare+row.offer.fee:0),0);
  const ready=chosen.filter(row=>row.person&&row.offer).length;
  const farePassenger=chosen.find(row=>row.p.id===fareSlot);
  const classes=[...new Map(offers.map(item=>{const details=freeFlightFareDetails(item);return[details.code,{code:details.code,cabin:details.cabin,seatsLeft:item.seatsLeft}];})).values()];
  const activeClass=classes.some(item=>item.code===fareClass)?fareClass:classes[0]?.code;
  const base=offers.reduce((cheapest,item)=>!cheapest||item.fare+item.fee<cheapest.fare+cheapest.fee?item:cheapest,null);
  const tiers=offers.filter(item=>freeFlightFareDetails(item).code===activeClass).map(item=>({...freeFlightFareDetails(item),id:item.id,detailsStatus:fareData.records[item.id]?.status,offer:item,delta:item.fare+item.fee-(base?base.fare+base.fee:0)}));
  const closeRules=()=>{rulesVersion.current++;setRulesBusy(false);setInspected(null);};
  const inspect=async (tier,{retry=false}={})=>{
    const request=++rulesVersion.current;
    setInspected(tier);setRules(null);setRulesError('');setRulesBusy(true);
    const refresh=raw=>{if(!raw)return;const item={...liveFlightOffer(raw,individual),backendOffer:raw};setOffers(current=>current.map(old=>old.id===tier.id?item:old));setInspected({...tier,...freeFlightFareDetails(item),offer:item,priceChanged:item.fare+item.fee!==tier.offer.fare+tier.offer.fee});};
    try{const data=await fareData.load(tier,{retry});if(request===rulesVersion.current){setRules(data.rules);refresh(data.offer);}}
    catch(e){if(request===rulesVersion.current){refresh(e.offer);setRulesError(e.message||'Не удалось загрузить условия тарифа');}}
    finally{if(request===rulesVersion.current)setRulesBusy(false);}
  };
  const selectFare=id=>{if(!farePassenger?.person||!offers.some(item=>item.id===id))return;update(fareSlot,'offer',id);closeRules();setFareSlot(null);};
  return <StackPanel title="Тарифы по пассажирам" className="free-booking passenger-fares-panel" width="min(900px,96vw)" closeOnBackdrop onClose={onClose}
    footer={<><SelectionSummary amount={chosen.length && chosen.every(row=>row.offer&&row.offer.currency===offer.currency) ? total : null} currency={offer.currency} caption={`Итого · назначено ${ready} из ${pax.length}`}>Индивидуальные предложения · бронь ещё не создана</SelectionSummary><Button disabled={!valid} onClick={()=>{if(valid)onAdd(chosen.map(row=>({...freeFlightDraft(row.offer,individual),flightPersonIds:[row.person.id],passengers:[{person:row.person.id,name:nameOf(row.person)}]})));}}>{selectionMode === 'proposal' ? 'Добавить в КП' : 'В подборку'}</Button></>}>
    <InfoNotice>Каждому пассажиру — отдельное предложение. Добавление в {selectionMode === 'proposal' ? 'КП' : 'подборку'} не создаёт бронь. Цены рассчитываются поставщиком на одного взрослого и перепроверяются перед оформлением.</InfoNotice>
    {!adultsOnly ? <p>Для детей и младенцев нужен совместный расчёт со взрослым. Используйте общий тариф на семью: самостоятельная детская бронь не создаётся.</p> : <>
      <p className="passenger-fare-help">Сначала выберите пассажира, затем назначьте ему тариф. Цена и условия выбранного предложения отображаются в его карточке.</p>
      {loading&&<p role="status">Получаем индивидуальные тарифы поставщика…</p>}
      {error&&<div role="alert"><p>{error}</p><Button variant="secondary" disabled={loading} onClick={load}>Повторить расчёт</Button></div>}
      <div className="passenger-fare-rows">{chosen.map(row=>{
        const details=row.offer?freeFlightFareDetails(row.offer):null;
        return <section className="passenger-fare-row" key={row.p.id} aria-label={row.person?nameOf(row.person):row.p.name}>
          <div className="passenger-fare-row-head"><strong>{row.p.name}</strong><span>{row.person&&row.offer?'Тариф назначен':'Заполните данные'}</span></div>
          <Field label="Пассажир"><Button variant="secondary" className="passenger-fare-person" icon="user" iconRight="chevRight" onClick={()=>setPersonSlot(row.p.id)}>{row.person?nameOf(row.person):'Выбрать из картотеки'}</Button></Field>
          <Field label="Тариф для этого пассажира"><Button variant="secondary" className="passenger-fare-person" iconRight="chevRight" disabled={!row.person||loading||!offers.length} onClick={()=>{setFareClass(details?.code||classes[0]?.code);setFareSlot(row.p.id);}}>{details?`${details.name} · ${formatMoney(row.offer.fare+row.offer.fee,row.offer.currency)}`:'Выбрать тариф и посмотреть условия'}</Button></Field>
          {details?<div className="passenger-fare-assignment"><div className="passenger-fare-assignment-head"><div><strong>{nameOf(row.person)}</strong><span>{details.cabin} · {details.name} · класс {details.code}</span></div><div><strong>{formatMoney(row.offer.fare+row.offer.fee,row.offer.currency)}</strong><span>За одного взрослого · весь маршрут</span></div></div>
            <dl className="passenger-fare-conditions">{details.rules.map(rule=><div key={rule.k}><dt>{rule.k}</dt><dd>{rule.segments?rule.segments.map((segment,i)=><span key={i}>{segment.route}: {segment.v}</span>):rule.v}</dd></div>)}</dl>
            <Button variant="secondary" size="sm" onClick={()=>{setFareSlot(row.p.id);inspect({...details,id:row.offer.id,offer:row.offer});}}>Подробные условия тарифа</Button>
            {row.offer.currency!==offer.currency&&<p role="alert">Поставщик изменил валюту. Повторите расчёт перед добавлением.</p>}
          </div>:<p className="passenger-fare-empty">{row.person?'Выберите тариф: он будет назначен только этому пассажиру.':'Выберите человека из картотеки. Один пассажир не может занимать несколько строк.'}</p>}
        </section>;
      })}</div>
    </>}
    {personSlot&&<PeoplePickerDrawer options={participants?.length ? participants : undefined} open title="Выберите пассажира" sub={pax.find(p=>p.id===personSlot)?.name} multiple={false} value={people.filter(row=>row.id===assignments[personSlot]?.person)} excludeIds={chosen.filter(row=>row.p.id!==personSlot&&row.person).map(row=>row.person.id)} onClose={()=>setPersonSlot(null)} onApply={rows=>{
      const choice=rows[0],person=choice?.person;
      if(!person||chosen.some(row=>row.p.id!==personSlot&&row.person?.id===choice.personId))return false;
      setPeople(current=>[...current.filter(row=>row.id!==choice.personId),{...person,id:choice.personId}]);update(personSlot,'person',choice.personId);
    }} />}
    {farePassenger?.person&&<Drawer open title={`Тариф для ${nameOf(farePassenger.person)}`} sub="Цена за одного взрослого на весь выбранный маршрут" width="min(1000px,96vw)" className="flight-tariff-choice-drawer" onClose={()=>{closeRules();setFareSlot(null);}} footer={<Button variant="secondary" onClick={()=>{closeRules();setFareSlot(null);}}>Назад к пассажирам</Button>}>
      <FlightFareSelector inline classes={classes} classCode={activeClass} cabin={classes.find(item=>item.code===activeClass)?.cabin} tiers={tiers} selectedId={assignments[fareSlot]?.offer} currency={offer.currency} passengerCount={1} priceCaption="Стоимость за одного взрослого и все сегменты маршрута. Доплата указана относительно самого дешёвого индивидуального предложения." onClassChange={setFareClass} onSelect={selectFare} onInspect={tier=>inspect(tier,{retry:fareData.records[tier.id]?.status==='error'})} onLoadDetails={fareData.preload} />
    </Drawer>}
    {inspected&&<FlightFareRulesPanel fare={inspected} route={`${farePassenger?.person?nameOf(farePassenger.person)+' · ':''}${(inspected.offer.itinerary?.segments||[]).map(segment=>`${segment.origin} → ${segment.destination}`).join(' · ')}`} priceCaption="За одного взрослого и весь маршрут" rules={rules} loading={rulesBusy} error={rulesError} onRetry={()=>inspect(inspected,{retry:true})} onClose={closeRules} onSelect={()=>selectFare(inspected.id)} />}
  </StackPanel>;
}
