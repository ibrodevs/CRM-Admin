import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire, Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {workspaceResourceAccess, WORKSPACE_RESOURCE_PERMISSIONS} from '../src/shared/auth/workspace-resource-access.js';
const require = createRequire(import.meta.url), React = require('react'), babel = require('next/dist/compiled/babel/core');

test('workspace permissions match effective rights, not role labels, including OR and superuser', () => {
  const operator = workspaceResourceAccess({roles:['admin'],permissions:['orders.view','offers.view','communications.view_client']});
  assert.equal(operator.orders,true); assert.equal(operator.proposals,true); assert.equal(operator.chats,true);
  for (const key of ['finance','transactions','integrationIncidents','integrationOperations','persons','clients','companies']) assert.equal(operator[key],false,key);
  assert.equal(operator.users,true,'the public staff directory remains available');
  assert.ok(Object.values(workspaceResourceAccess({is_superuser:true})).every(Boolean));
  assert.ok(Object.values(workspaceResourceAccess(null)).every(value=>value===false));
});

function harness() {
  let auth={status:'authenticated',locked:false,user:{is_superuser:true}}, cursor=0, failure;
  const cells=[], calls=[], overrides=new Map();
  const react={...React,useState(initial){const i=cursor++;if(!(i in cells))cells[i]=typeof initial==='function'?initial():initial;return[cells[i],v=>{cells[i]=typeof v==='function'?v(cells[i]):v;}];},useRef(initial){const i=cursor++;if(!(i in cells))cells[i]={current:initial};return cells[i];},useCallback:fn=>fn,useMemo:fn=>fn(),useEffect(){}};
  const apis=new Map();
  const bindings=new Proxy({}, {get:(_,name)=>{
    if(!name.endsWith('Api'))return value=>value;
    if(!apis.has(name))apis.set(name,new Proxy({}, {get:(_,method)=>async()=>{
      calls.push(`${name}.${String(method)}`);
      if(failure?.api===name)throw failure.error;
      if(overrides.has(name))return overrides.get(name)();
      return name==='financeOverviewApi'?{balance:42}:{results:[{id:`${name}-${String(method)}`}]};
    }}));
    return apis.get(name);
  }});
  const filename=new URL('../src/legacy/compatibility/workspace-provider.jsx',import.meta.url).pathname, mod=new Module(filename);
  mod.require=name=>name==='react'?react:!name.startsWith('.')?require(name):name.includes('workspace-resource-access')?{workspaceResourceAccess}:name.includes('auth-context')?{useAuth:()=>auth}:name.includes('workspace/context')?{WorkspaceContext:React.createContext(null)}:name.includes('client.js')?{resultsOf:v=>v?.results||[],resourceStatusFromError:e=>e.status===403?'forbidden':'error'}:bindings;
  mod._compile(babel.transformSync(readFileSync(filename,'utf8'),{filename,presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,filename);
  return {calls,setApi(name,fn){overrides.set(name,fn);},setUser(user){auth={...auth,user};},setFailure(value){failure=value;},render(){cursor=0;return mod.exports.WorkspaceProvider({children:'work'}).props.value;}};
}

test('workspace never starts forbidden requests and drops previously loaded restricted data', async () => {
  const h=harness();
  assert.deepEqual(Object.keys(h.render().resources).sort(),Object.keys(WORKSPACE_RESOURCE_PERMISSIONS).sort(),'every workspace resource needs an explicit permission policy');
  await h.render().reload(); assert.ok(h.calls.includes('userListApi.users')); assert.ok(h.render().finance);
  h.calls.length=0;h.setUser({roles:['operator'],permissions:['orders.view','crm.view','offers.view','documents.view','suppliers.view','communications.view_internal']});
  const loading=h.render().reload();
  assert.equal(h.render().finance,null);assert.deepEqual(h.render().integrationOperations,[]);
  await loading;
  for(const call of h.calls) assert.doesNotMatch(call,/^(integrationsApi|financeOverviewApi|transactionListApi)\./);
  assert.ok(h.calls.includes('userListApi.directory'));assert.ok(!h.calls.includes('userListApi.users'));
  assert.equal(h.render().resources.finance.status,'forbidden');assert.equal(h.render().error,null);
  assert.equal(h.render().resources.orders.status,'success');
  h.calls.length=0;h.setUser({roles:['accountant'],permissions:['orders.view','finance.view']});await h.render().reload();
  assert.ok(h.calls.includes('financeOverviewApi.financeOverview'));assert.ok(!h.calls.includes('proposalListApi.proposals'));
  assert.deepEqual(h.render().proposals,[]);assert.equal(h.render().resources.proposals.status,'forbidden');
});

test('allowed endpoint failures are still visible and retryable rather than converted to empty data', async () => {
  const h=harness();h.setUser({permissions:['orders.view','finance.view']});
  const error={status:500,message:'Finance failed'};h.setFailure({api:'financeOverviewApi',error});await h.render().reload();
  assert.equal(h.render().error,error);assert.equal(h.render().resources.finance.status,'error');
  h.setFailure(null);await h.render().reload();assert.equal(h.render().error,null);assert.equal(h.render().resources.finance.status,'success');
  h.calls.length=0;h.setUser(null);await h.render().reload();assert.equal(h.calls.length,0);
});


test('a late earlier refresh cannot replace the latest saved proposal snapshot',async()=>{
 const h=harness();let release;let n=0;
 h.setUser({permissions:['offers.view']});
 h.setApi('proposalListApi',()=>++n===1?new Promise(resolve=>{release=resolve;}):{results:[{id:'latest',interactive:{title:'Новая версия'}}]});
 const earlier=h.render().reload();await Promise.resolve();
 await h.render().reload();assert.equal(h.render().proposals[0].id,'latest');
 release({results:[{id:'old',interactive:{title:'Старый черновик'}}]});await earlier;
 assert.equal(h.render().proposals[0].id,'latest');
});
