import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire, Module} from 'node:module';
import {participantPayloadFromUi} from '../src/modules/orders/api/order-card.js';
globalThis.window = {addEventListener() {},removeEventListener() {}};
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];
function harness(exportName,props,createOrder){
  const states=[],drafts=new Map();let cursor=0;
  const useState=initial=>{const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];};
  const react={...require('react'),useState,useRef:initial=>useState({current:initial})[0],useEffect(){}};
  const module=new Module(import.meta.filename);
  module.require=name=>{
    if(name.includes('runtime/'))return require(name);
    if(name==='react')return react;
    if(name.includes('Overlays'))return {useOverlayLayer(){},useOverlayZIndex:()=>100,overlayBackdropClose(){}};
    if(name.includes('Drafts'))return {useDraftState:(_scope,key,initial)=>{if(!drafts.has(key))drafts.set(key,initial);return[drafts.get(key),value=>drafts.set(key,typeof value==='function'?value(drafts.get(key)):value)];},useDraftControls:()=>({has:()=>false,clear(){}})};
    if(name.includes('ordersApi'))return {ordersApi:{create:createOrder || (async()=>({id:'order-1'}))}};
    if(name.includes('api/order-card'))return {participantPayloadFromUi,orderDateOnly:v=>v};
    if(name.includes('money.js'))return {getDefaultCurrency:()=> 'RUB'};
    if(name.includes('orders.mapper'))return {toUiOrder:row=>row};
    if(name.includes('Toast'))return {useToast:()=>()=>{}};
    if(name.includes('data/index'))return {AIRPORTS:[],CLIENT_STATUS:{}};
    return new Proxy({},{get:(_,key)=>String(key)});
  };
  module._compile(babel.transformSync(readFileSync(new URL('../src/modules/orders/ui/OrdersPage.jsx',import.meta.url),'utf8'),{filename:'OrdersPage.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
  return {render(){cursor=0;return module.exports[exportName](props);},drafts};
}
test('an order without an organization cannot open employee selection; company selection enables the shared picker',()=>{
  const h=harness('OrderCreateModal',{open:true,onClose(){},onCreated(){}});
  const elements=()=>nodes(h.render());
  elements().find(n=>n.props.label==='Юридическое лицо').props.onClick();
  let employee=elements().find(n=>n.type==='button'&&Array.isArray(n.props.children)&&n.props.children.includes('Выберите сотрудников'));
  assert.equal(employee.props.disabled,true);
  employee.props.onClick();
  assert.ok(!elements().some(n=>n.type?.name==='EmployeePanel'));
  h.drafts.set('company',{id:'company-1',name:'ООО Тест'});
  employee=elements().find(n=>n.type==='button'&&Array.isArray(n.props.children)&&n.props.children.includes('Выберите сотрудников'));
  assert.equal(employee.props.disabled,false);employee.props.onClick();
  const picker=elements().find(n=>n.type?.name==='EmployeePanel');
  assert.equal(picker.props.company.id,'company-1');
  picker.props.onApply([{id:'person-1',name:'Иванов Иван'}]);
  assert.equal(h.drafts.get('employees')[0].id,'person-1');
  assert.ok(!elements().some(n=>n.type?.name==='EmployeePanel'));
});
test('legacy empty company state shows a recoverable instruction instead of reading company.name',()=>{
  const h=harness('EmployeePanel',{company:null,onClose(){},onApply(){}});
  assert.doesNotThrow(()=>h.render());
  assert.ok(nodes(h.render()).some(n=>n.props.children==='Сначала выберите организацию в форме заказа.'));
});
test('employee selection is scoped to its company, preserves person identity and leaves parent unchanged until apply',async()=>{
  let applied,closed=0;
  const selected=[null,{id:'person-1',personId:'person-1',name:'Иванов Иван'}];
  const h=harness('EmployeePanel',{company:{id:'company-1',name:'ООО Тест'},selected,onApply:rows=>{applied=rows;},onClose:()=>closed++});
  const picker=h.render();
  assert.equal(picker.type,'PeoplePickerDrawer');assert.equal(picker.props.fixedCompanyId,'company-1');
  assert.equal(picker.props.allowMixedSources,false);assert.equal(picker.props.minSelected,0);
  assert.equal(picker.props.value.length,1);assert.equal(applied,undefined);
  picker.props.onClose();assert.equal(closed,1);assert.equal(applied,undefined);
  picker.props.onApply([{id:'person-2',personId:'person-2',name:'Петров Пётр',birthDate:'1990-02-15',person:{id:'person-2',full_name:'Петров Пётр'},source:{id:'employee-9',person:'person-2'},selectionSource:{type:'organization',id:'company-1'}}]);
  assert.equal(applied[0].birthDate,'1990-02-15');assert.equal(applied[0].dob,'1990-02-15');
  assert.equal(applied[0].source.id,'employee-9');assert.equal(applied[0].person.id,'person-2');
  let payload;
  const order=harness('OrderCreateModal',{open:true,onClose(){},onCreated(){}},async data=>{payload=data;return{id:'order-1'};});
  order.render();order.drafts.set('clientType','org');order.drafts.set('company',{id:'company-1'});order.drafts.set('employees',applied);order.drafts.set('pts',['MOW','LED']);
  await nodes(order.render()).find(n=>n.type==='Button'&&n.props.children==='Создать заказ и подобрать услуги').props.onClick();
  assert.equal(payload.client_company,'company-1');
  assert.equal(payload.participants[0].person,'person-2');
  assert.equal(payload.participants[0].guest_snapshot,null);
  assert.equal(selected.length,2);
});

test('a new order never selects an arbitrary customer from loaded registries',()=>{
  const h=harness('OrderCreateModal',{open:true,onClose(){},onCreated(){},
    clientOptions:[{person_detail:{id:'person-unrelated',full_name:'Посторонний Человек',phone:'+70000000000'}}],
    companyOptions:[{id:'company-unrelated',legal_name:'Посторонняя компания'}]});
  h.render();
  assert.deepEqual(h.drafts.get('selClients'),[],'The operator must explicitly select the customer');
  assert.equal(h.drafts.get('company'),null,'A company cannot be inferred from registry order');
});
