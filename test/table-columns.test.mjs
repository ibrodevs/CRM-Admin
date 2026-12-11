import test from 'node:test';
import assert from 'node:assert/strict';
import { readTableColumns, visibleColumnPlan, applyColumnVisibility } from '../src/shared/ui/table-columns.js';
const cell = (textContent, colSpan=1) => ({textContent,colSpan,hidden:false,toggleAttribute(name,on){assert.equal(name,'data-column-hidden');this.hidden=on;}});
const table = (headers,body) => {const head={cells:headers};return {tHead:{rows:[head]},rows:[head,...body.map(cells=>({cells}))]};};

test('columns cover every table and preserve one visible data column in each',()=>{
  const first=table([cell(''),cell('A'),cell('B')],[]),second=table([cell('C'),cell('D')],[]);
  const groups=[first,second].map(readTableColumns);
  const plan=visibleColumnPlan(groups,['A','B','C','D']);
  assert.deepEqual(plan.columns,['A','B','C','D']);assert.deepEqual(plan.hidden,['B','D']);assert.deepEqual(plan.locked,['A','C']);
  [first,second].forEach((t,i)=>applyColumnVisibility(t,plan.indexes[i]));
  assert.deepEqual(first.rows[0].cells.map(c=>c.hidden),[false,false,true]);assert.deepEqual(second.rows[0].cells.map(c=>c.hidden),[false,true]);
});

test('hiding and restoring columns keeps spanning rows aligned without losing their source span',()=>{
  const merged=cell('AB',2),last=cell('C value');const t=table([cell('A'),cell('B'),cell('C')],[[merged,last]]);
  applyColumnVisibility(t,new Set([0,2]));assert.equal(merged.colSpan,1);assert.equal(merged.hidden,false);assert.equal(last.hidden,true);
  applyColumnVisibility(t,new Set([0,1]));assert.equal(merged.hidden,true);assert.equal(last.hidden,false);
  applyColumnVisibility(t,new Set());assert.equal(merged.colSpan,2);assert.equal(merged.hidden,false);assert.equal(last.hidden,false);
  merged.colSpan=3;applyColumnVisibility(t,new Set([0]));assert.equal(merged.colSpan,2,'a changed source span replaces the cached one');
});

test('saved layouts normalize malformed values and never show an unchecked column that is kept visible',()=>{
  const group=readTableColumns(table([cell('A'),cell('B')],[]));
  const plan=visibleColumnPlan([group],['A','B','B',null,7]);assert.deepEqual(plan.hidden,['B']);assert.deepEqual(plan.locked,['A']);
});
