import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { proposalListDetails } from '../src/modules/proposals/model/list-presentation.js';
import { formatMoney, resolveCurrency, currencySymbol } from '../src/shared/lib/money.js';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const source=readFileSync(new URL('../src/modules/proposals/ui/OffersPage.jsx',import.meta.url),'utf8');
const ast=babel.parseSync(source,{filename:'OffersPage.jsx',presets:['next/babel'],configFile:false,babelrc:false});
const names=['kpM','varCost','varFee','varTotal','trainTotal','accRowTotal','accVarTotal','pVariants','proposalSummary'];
const functions=ast.program.body.filter(n=>n.type==='FunctionDeclaration'&&names.includes(n.id.name)).map(n=>source.slice(n.start,n.end)).join('\n');
const api=Function('proposalListDetails','formatMoney','resolveCurrency','currencySymbol','CURRENCIES',functions+';return {kpM,proposalSummary};')(proposalListDetails,formatMoney,resolveCurrency,currencySymbol,[]);
test('proposal lists preserve kopecks, including numeric API strings and zero',()=>{
 assert.match(api.kpM('234.56','RUB'),/234,56/);assert.match(api.kpM(345.67,'RUB'),/345,67/);assert.equal(api.kpM(0,'RUB'),'0 ₽');
});
test('order and global lists use the interactive customer selection total, not the empty legacy variant',()=>{
 const base={currency:'RUB',variants:[{id:'legacy-empty',items:[]}],interactive:{total:'234.56',currency:'RUB'}};
 assert.match(api.proposalSummary(base),/234,56/);
 assert.equal(api.proposalSummary({...base,interactive:{...base.interactive,total:null}}),'Зависит от выбора');
 assert.equal(api.proposalSummary({...base,interactive:{...base.interactive,total:'0.00'}}),'0 ₽');
});
test('legacy proposal variants retain exact ranges and approved-variant totals',()=>{
 const base={currency:'RUB',variants:[{id:'a',items:[{cost:100.25,fee:0}]},{id:'b',items:[{cost:200.50,fee:0}]}]};
 assert.match(api.proposalSummary(base),/100,25 ₽ – 200,5 ₽/);
 assert.equal(api.proposalSummary({...base,approvedVariant:'a'}),'100,25 ₽');
});

test('list details bind the amount and status to the published revision while flagging an edited draft',()=>{
 const p={status:'Согласовано',interactive:{title:'Новая редакция',route:'Москва → Стамбул',total:'234.56',currency:'RUB',option_count:3,group_count:2,label:'Согласовано',revision:2,has_draft:true}};
 const value=proposalListDetails(p);assert.equal(value.amount,'234,56 ₽');assert.equal(value.counts,'3 услуги · 2 раздела');assert.equal(value.revisionLabel,'Версия 2');assert.equal(value.unpublished,true);assert.equal(value.sortAmount,234.56);
 assert.equal(proposalListDetails({...p,interactive:{...p.interactive,total:null,revision:0}}).unpublished,false);
 assert.equal(proposalListDetails({...p,interactive:{...p.interactive,total:null}}).sortAmount,null);
});
test('a title equal to the route is displayed once and unknown routes stay explicit',()=>{
 assert.deepEqual(proposalListDetails({interactive:{title:'Москва → Стамбул',route:'Москва → Стамбул'}}).lines,['Москва → Стамбул']);
 assert.deepEqual(proposalListDetails({interactive:{title:'Поездка'}}).lines,['Поездка','Направление не указано']);
});
