import test from 'node:test';
import assert from 'node:assert/strict';
import { orderCustomerFromSelection } from '../src/modules/orders/model/customer-choice.js';
test('newly created clients and companies can be chosen before the registry reloads', () => {
 const person = { id:'person-id', surname:'Иванов', given_name:'Иван', birth_date:'1991-01-02' };
 const picked = orderCustomerFromSelection({mode:'person',id:person.id,label:'Иванов Иван',person});
 assert.equal(picked.id,person.id); assert.equal(picked.source,person); assert.equal(picked.dob,'1991-01-02');
 const profile = orderCustomerFromSelection({mode:'person',id:person.id,label:'Иванов Иван',person:{person_detail:person}});
 assert.equal(profile.source,person);
 const company = orderCustomerFromSelection({mode:'company',id:'company',label:'ООО Пример',company:{tax_id:'123'}});
 assert.equal(company.id,'company'); assert.equal(company.source.tax_id,'123');
 const known={id:person.id,name:'Из картотеки'};
 assert.equal(orderCustomerFromSelection({mode:'person',id:person.id},[known]),known);
});
