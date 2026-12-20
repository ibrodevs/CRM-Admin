import { parseRosterDate } from '../src/modules/clients/model/roster-dates.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatMoney} from '../src/shared/lib/money.js';
import {validateFreeFlightSearch} from '../src/modules/services/flights/free-flight-search.js';
const source=readFileSync(new URL('../src/modules/clients/ui/PassengerTools.jsx',import.meta.url),'utf8');
const extract=name=>source.slice(source.indexOf(`function ${name}(`),source.indexOf('\n}',source.indexOf(`function ${name}(`))+2);
const sex=Function(`${extract('fmtPaxSex')};return fmtPaxSex;`)();
const validate=Function('paxParseDate','PAX_TODAY',`${extract('validatePaxRow')};return validatePaxRow;`)(()=>null,new Date());
test('empty sex stays empty in every passenger export style',()=>{for(const style of ['RU','MF','WORD']){assert.equal(sex('',style),'');assert.ok(sex('F',style));}});
test('required document number is rejected for both document-specific and corporate lists',()=>{for(const doc of [null,'Загранпаспорт'])assert.ok(validate({_useDoc:{type:'Загранпаспорт',no:''}}, {columns:[{key:'docNo',req:true}]},doc).some(x=>x.includes('номер')));});
test('fare prices retain kopecks',()=>assert.match(formatMoney(632.81,'RUB'),/632,81/));
test('one adult cannot search for two infants without seats',()=>assert.match(validateFreeFlightSearch({from:'SVO',to:'LED',depDate:'2027-01-28',trip:'ow',pax:{adt:1,infNoSeat:2}},new Date(2026,11,18)),/сопровождающий/));

const cellsValidation=Function('parseRosterDate',`${extract('validatePaxCells')};return validatePaxCells;`)(parseRosterDate);
test('roster validation checks the actual edited export cells rather than stale profile values',()=>{
 const tpl={columns:[{key:'given',label:'Имя',req:true},{key:'docNo',label:'Документ',req:true},{key:'sex',label:'Пол',req:true},{key:'docExpiry',label:'Срок',req:true}]};
 const p={_useDoc:{type:'Паспорт РФ',no:'12345'}};
 const cells={given:'Иван',docNo:'12345',sex:'М',docExpiry:'2031-01-01'};
 assert.deepEqual(cellsValidation(p,tpl,'Паспорт РФ',cells,new Date(2027,0,1)),[]);
 assert.ok(cellsValidation(p,tpl,'Паспорт РФ',{...cells,docNo:'  '}).some(x=>x.includes('Документ')));
 assert.ok(cellsValidation(p,tpl,'Паспорт РФ',{...cells,sex:''}).some(x=>x.includes('Пол')));
 assert.ok(cellsValidation(p,tpl,'Паспорт РФ',{...cells,docExpiry:'31.02.2031'}).some(x=>x.includes('Некорректный')));
 assert.ok(cellsValidation(p,tpl,'Паспорт РФ',{...cells,docExpiry:'01JAN20'},new Date(2027,0,1)).some(x=>x.includes('просрочен')));
});

const docsOf=Function(`${extract('paxDocsOf')};return paxDocsOf;`)();
test('domestic and international documents use normalized API types, not the first passport in the profile',()=>{
 const docs=docsOf({docType:'Загранпаспорт',docNo:'FOREIGN',documents:[{type:'foreign_passport',number:'FOREIGN'},{type:'national_passport',docType:'Общегражданский паспорт',number:'DOMESTIC'}]});
 assert.equal(docs.find(d=>d.type==='Паспорт РФ').no,'DOMESTIC');
 assert.equal(docs.find(d=>d.type==='Загранпаспорт').no,'FOREIGN');
});
