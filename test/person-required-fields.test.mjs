import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/modules/clients/ui/UnifiedForms.jsx', import.meta.url), 'utf8');
const start = source.indexOf('function ufValidatePerson(');
const end = source.indexOf('\n}', start) + 2;
const validate = Function(`${source.slice(start, end)}; return ufValidatePerson;`)();
const person = { lastName: 'Иванов', firstName: 'Иван', email: '', kind: 'person', position: '' };

test('a person cannot be saved with only a first name or only a surname', () => {
  assert.deepEqual(validate({ ...person, lastName: ' ' }), { lastName: 'Укажите фамилию' });
  assert.deepEqual(validate({ ...person, firstName: ' ' }), { firstName: 'Укажите имя' });
  assert.deepEqual(validate({ ...person, lastName: undefined, firstName: undefined }), {
    lastName: 'Укажите фамилию', firstName: 'Укажите имя',
  });
  assert.deepEqual(validate(person), {});
});

test('required names do not bypass email and employee position checks', () => {
  assert.deepEqual(validate({ ...person, email: 'invalid', kind: 'employee' }), {
    email: 'Некорректный e-mail', position: 'Укажите должность',
  });
  assert.deepEqual(validate({ ...person, kind: 'employee', position: 'Оператор', email: 'qa@example.com' }), {});
});
