import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/modules/proposals/api/interactiveApi.js',import.meta.url),'utf8')
  .replace(/^import .*\n/,'').replace('export const interactiveApi','const interactiveApi')
  .replace('export async function publicQuote','async function publicQuote');
function setup(request){
 const events=[],calls=[],context={apiPath:v=>v,apiRequest:(path,body)=>{calls.push({path,...body});return request(path,body);},window:{dispatchEvent:e=>events.push(e.type)},Event:class{constructor(type){this.type=type;}}};
 vm.runInNewContext(source+'\nglobalThis.subject=interactiveApi;',context);
 return{api:context.subject,events,calls};
}
test('every successful workspace mutation invalidates the global registry; reads do not',async()=>{
 const result={version:7};const h=setup(async()=>result);
 for(const mutate of [api=>api.save('p',1,{title:'Новое название'}),api=>api.publish('p',2),api=>api.prepareServices('p',3),api=>api.restoreDraft('p',2,4),api=>api.internalApproval('p',{version:5,action:'approve'})]){
  const before=h.events.length;assert.equal(await mutate(h.api),result);assert.equal(h.events.length,before+1);
 }
 assert.deepEqual(h.events,Array(5).fill('proposals-changed'));
 await h.api.get('p');assert.equal(h.events.length,5);
 await h.api.refresh('p');assert.equal(h.events.length,6,'Explicit client refresh also updates registry state');
 assert.equal(h.calls[0].body.draft.title,'Новое название');assert.equal(h.calls[0].method,'PUT');
});
test('failed or pending saves never announce data as saved',async()=>{
 let resolve;const h=setup(()=>new Promise(r=>{resolve=r;}));
 const pending=h.api.save('p',1,{});assert.deepEqual(h.events,[]);resolve({version:2});await pending;assert.equal(h.events.length,1);
 const failed=setup(async()=>{throw new Error('Конфликт версии');});
 await assert.rejects(failed.api.publish('p',1),/Конфликт версии/);assert.deepEqual(failed.events,[]);
});
