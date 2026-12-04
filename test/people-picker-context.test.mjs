import test from 'node:test';
import assert from 'node:assert/strict';
import {departmentIds,departmentOptions,matchesPeopleQuery,refreshPickedPerson,policyForPerson} from '../src/modules/clients/model/people-picker-context.js';

test('nested departments count their full branch and cycles terminate',()=>{
 const deps=[{id:'a',name:'Компания'},{id:'b',parent:'a',name:'Продажи'},{id:'c',parent:'b',name:'Регион'}];
 assert.deepEqual([...departmentIds(deps,'a')],['a','b','c']);
 assert.equal(departmentOptions(deps,[{departmentId:'b'},{departmentId:'c'}])[0].label,'Компания · 2');
 assert.equal(departmentOptions(deps,[])[2].label,'Компания / Продажи / Регион · 0');
 assert.equal(departmentOptions([{id:'a',parent:'b',name:'А'},{id:'b',parent:'a',name:'Б'}],[]).length,2);
});
test('one query matches Cyrillic, Latin, partial words and identifiers',()=>{
 assert.equal(matchesPeopleQuery('Иванов Пётр 12345','ivanov petr'),true);
 assert.equal(matchesPeopleQuery('Иванов Пётр 12345','петр 123'),true);
 assert.equal(matchesPeopleQuery('Иванов Пётр','несуществующий'),false);
});
test('refresh keeps the person and participant identities and source while updating live CRM details',()=>{
 const row={id:'p',personId:'p',participantId:'member',selectionSource:{type:'order',id:'order'},source:{id:'member'}};
 const result=refreshPickedPerson(row,{id:'p',full_name:'Новое имя',birth_date:'1990-01-01'});
 assert.equal(result.id,'p');assert.equal(result.participantId,'member');assert.equal(result.selectionSource.id,'order');assert.equal(result.birthDate,'1990-01-01');
});
test('policy preview follows parent departments and ignores inactive/expired rules',()=>{
 const deps=[{id:'a',name:'Руководство',travel_policy:'parent'},{id:'b',name:'Дочерний отдел',parent:'a',travel_policy:'expired'}];
 const policies=[{id:'expired',is_active:true,effective_to:'2020-01-01'},{id:'parent',is_active:true,name:'Руководство'},{id:'company',scopes:[{scope:'Вся компания'}]}];
 assert.equal(policyForPerson({departmentId:'b'},deps,policies,'2026-12-04').policy.id,'parent');
 assert.equal(policyForPerson({departmentId:''},deps,policies,'2026-12-04').policy.id,'parent'); // legacy unscoped policy is a company-wide rule
 assert.equal(policyForPerson({},[],[]),null);
});
