import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {flightFareConditions} from '../src/modules/services/flights/flight-fare-conditions.js';
import {fareRuleSections} from '../src/modules/services/flights/fare-rules.js';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
function apiHarness(getter,creator){const calls=[];const mod=new Module(import.meta.filename);mod.require=name=>name.includes('operations.js')?{get:async(path,signal)=>{calls.push(['get',path]);return getter(calls.filter(c=>c[0]==='get').length,signal);},create:async(path,body,options)=>{calls.push(['post',path]);return creator?.(options);}}:name.includes('client.js')?{}:require(name);mod._compile(babel.transformSync(readFileSync(new URL('../src/modules/services/api/servicesApi.js',import.meta.url),'utf8'),{filename:'servicesApi.js',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);return{api:mod.exports.servicesApi,calls};}
const preflight=()=>Object.assign(new Error('Сначала перепроверьте тариф'),{code:'PREFLIGHT_REQUIRED'});
test('fare rules perform required preflight once and return the refreshed price with rules',async()=>{const refreshed={id:'offer',price:{amount:'12000',currency:'RUB'}};const h=apiHarness(n=>{if(n===1)throw preflight();return{fare_rules:{refund:'Невозвратный'}};},()=>({offer:refreshed,revalidation:{status:'changed'}}));const result=await h.api.fareRules('offer');assert.deepEqual(h.calls.map(c=>c[0]),['get','post','get']);assert.equal(result.offer,refreshed);assert.equal(result.fare_rules.refund,'Невозвратный');});
test('rules failures do not loop or preflight unrelated errors; changed quotes survive a rules failure',async()=>{const h=apiHarness(()=>{throw preflight();},()=>({offer:{id:'offer',price:{amount:'12000'}}}));await assert.rejects(h.api.fareRules('offer'),e=>e.code==='PREFLIGHT_REQUIRED'&&e.offer.price.amount==='12000');assert.deepEqual(h.calls.map(c=>c[0]),['get','post','get']);const other=apiHarness(()=>{throw Object.assign(new Error('Timeout'),{code:'TIMEOUT'});});await assert.rejects(other.api.fareRules('offer'),/Timeout/);assert.equal(other.calls.length,1);});
test('closing a panel before preflight prevents further supplier calls',async()=>{const controller=new AbortController();const h=apiHarness(()=>{controller.abort();throw preflight();});await assert.rejects(h.api.fareRules('offer',controller.signal));assert.equal(h.calls.length,1);});
test('normalizer renders readable UPT sections and preserves zero penalties without raw transport metadata',()=>{assert.deepEqual(fareRuleSections({respond:{UPT:[{title:'Возврат',text:'До вылета<br>Штраф 1000 RUB'},{title:'Обмен',text:'Разрешён'}]},token:'hidden',status:'OK'}),[{title:'Возврат',text:'До вылета\nШтраф 1000 RUB'},{title:'Обмен',text:'Разрешён'}]);assert.deepEqual(fareRuleSections({refund:0}),[{title:'Возврат',text:'0'}]);assert.deepEqual(fareRuleSections({status:'OK',token:'private',rules:[]}),[]);assert.deepEqual(fareRuleSections({respond:{messages:{message:[{message:'Ошибка поставщика',code:'FAIL',type:'error'}]}}}),[]);assert.deepEqual(fareRuleSections(null),[]);});

const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];
function loadPanel(){const m=new Module(import.meta.filename);m.require=n=>n.includes('flight-fare-conditions')?{flightFareConditions}:n.includes('Breadcrumbs')?{Breadcrumbs:'Breadcrumbs'}:n.includes('locations')?{StackPanel:'StackPanel'}:n.includes('Button')?{Button:'Button'}:n.includes('icons')?{Icon:'Icon'}:n.includes('money')?{formatMoney:v=>String(v)}:n.includes('fare-rules.js')?{fareRuleSections}:require(n);m._compile(babel.transformSync(readFileSync(new URL('../src/modules/services/flights/FlightFareRulesPanel.jsx',import.meta.url),'utf8'),{filename:'rules.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);return m.exports.FlightFareRulesPanel;}
test('rules drawer presents retry and explicit missing-rules warnings, with safe text and its own close action',()=>{const render=loadPanel();let retried=0,closed=0;const props={fare:{name:'Класс Y',features:[],offer:{fare:12000,fee:0,currency:'RUB'}},onRetry:()=>retried++,onClose:()=>closed++};let tree=render({...props,error:'Поставщик недоступен'});assert.equal(tree.props.closeOnBackdrop,true);nodes(tree).find(n=>n.type==='Button'&&n.props.children==='Повторить загрузку').props.onClick();assert.equal(retried,1);tree.props.onClose();assert.equal(closed,1);tree=render({...props,rules:{status:'OK',token:'secret'}});assert.ok(nodes(tree).some(n=>n.type==='h4'&&n.props.children==='Подробные условия не предоставлены'));tree=render({...props,loading:true});assert.equal(nodes(tree.props.footer).find(n=>n.type==='Button'&&n.props.children==='Выбрать этот тариф').props.disabled,true);});


test('TTBooking remark groups retain route and rule titles without exposing segment metadata',()=>{
const rules={respond:{remarkGroups:{remarkGroup:[{segment:{fareBasis:'Y123',carrier:{code:'XX',name:'Авиакомпания'},locationBegin:{code:'MOW',name:'Москва'},locationEnd:{code:'IST',name:'Стамбул'},travelDate:'2026-11-25T00:00:00'},remarks:{remark:[{code:'PENALTIES',number:'16',title:'Штрафы',content:'Возврат со штрафом 1500 RUB'}]}}]}}};
assert.deepEqual(fareRuleSections(rules),[{title:'Штрафы',text:'Возврат со штрафом 1500 RUB',route:'Москва → Стамбул · 25.11.2026'}]);
});

test('rules summary is rebuilt from the loaded response instead of stale feature text',()=>{
 const render=loadPanel();
 const tree=render({fare:{name:'Класс U',features:[{text:'Ручная кладь: По условиям тарифа'}],offer:{fare:10000,fee:0,currency:'RUB',backendOffer:{fare:{},itinerary:{segments:[{baggage:'0PC'}]}}}},rules:{respond:{remarkGroups:{remarkGroup:[{segment:{locationBegin:{code:'DME'},locationEnd:{code:'IST'}},remarks:{remark:[{title:'FR1CAT0',content:'INCLUDED-\n -CABIN BAGGAGE UP TO 15 KG'}]}}]}}},onClose(){}});
 const all=nodes(tree);
 assert.ok(all.some(n=>n.type==='dd'&&Array.isArray(n.props.children)&&n.props.children.includes('До 15 кг')));
 assert.ok(!all.some(n=>n.props.className==='flight-rules-features'));
 assert.equal(all.filter(n=>n.type==='details').length,1);
 assert.ok(all.some(n=>n.props.children==='Зарегистрированный багаж не включён. Ручная кладь учитывается отдельно.'));
});
