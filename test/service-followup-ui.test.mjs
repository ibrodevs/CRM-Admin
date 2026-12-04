import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire,Module} from 'node:module';
import {ROUTE_LABELS,SERVICE_PARENT,ORDER_OPS_PARENT} from '../src/application/routing/labels.js';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];
function load(path,resolve){const m=new Module(import.meta.filename);m.require=n=>n.includes('runtime/')?require(n):resolve(n)||require(n);m._compile(babel.transformSync(readFileSync(new URL(path,import.meta.url),'utf8'),{filename:path,presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);return m.exports;}

test('hotel catalogue stays compact until requested, keeps real rooms/photos/export and has one missing-photo message',async()=>{
 const values=[],effects=[],deps=[];let cursor=0,calls=0;
 const react={...require('react'),useState:initial=>{const i=cursor++;if(!(i in values))values[i]=initial;return[values[i],v=>values[i]=typeof v==='function'?v(values[i]):v];},useEffect:(fn,conditions)=>{const i=cursor++;if(!deps[i]||conditions.some((v,j)=>v!==deps[i][j])){deps[i]=conditions;effects.push(fn);}}};
 const data={hotel:{id:'hotel-1',name:'Repeated hotel name',address:'Repeated address',description:'Test&nbsp;hotel',photos:[]},rooms:[{id:'a',name:'Эконом',photos:[],amenities:[]},{id:'b',name:'Стандарт',photos:[],amenities:[]}],selected_room_ids:['b']};
 const mod=load('../src/modules/services/hotels/HotelContent.jsx',n=>n==='react'?react:n.includes('servicesApi')?{servicesApi:{hotelContent:async()=>{calls++;return data;}}}:n.endsWith('.jsx')?new Proxy({},{get:(_,k)=>String(k)}):n.includes('client.js')?{}:n.includes('documents/api')?{}:undefined);
 const render=()=>{cursor=0;return mod.HotelContent({offerId:'offer-1'});};
 let tree=render();effects.splice(0).forEach(fn=>fn());
 assert.equal(calls,0);assert.equal(nodes(tree).find(n=>n.props.className==='hotel-catalog-trigger').props['aria-expanded'],false);
 assert.equal(nodes(tree).filter(n=>n.type==='article').length,0);
 nodes(tree).find(n=>n.props.className==='hotel-catalog-trigger').props.onClick();tree=render();effects.splice(0).forEach(fn=>fn());await new Promise(setImmediate);tree=render();
 assert.equal(calls,1);assert.equal(nodes(tree).filter(n=>n.props.className==='hotel-catalog-room-detail').length,0,'empty categories never create empty cards');
 assert.equal(nodes(tree).find(n=>n.type==='Drawer').props.open,true);
 assert.ok(nodes(tree).some(n=>n.props.children==='Эконом'));assert.ok(nodes(tree).some(n=>n.props.children==='Стандарт'));
 assert.equal(nodes(tree).filter(n=>n.props.children==='Фотографии не предоставлены поставщиком.').length,1);
 assert.ok(!nodes(tree).some(n=>n.props.children==='Repeated hotel name'||n.props.children==='Repeated address'));
 assert.ok(nodes(tree).some(n=>n.props.children==='Скачать CSV'));
 assert.equal(mod.hotelCatalogText('<p>Test&amp;nbsp;hotel</p>'),'Test hotel');
 nodes(tree).find(n=>n.type==='Drawer').props.onClose();tree=render();assert.equal(nodes(tree).find(n=>n.type==='Drawer').props.open,false);
});

test('service root and category breadcrumbs preserve real destinations and semantic keyboard buttons',()=>{
 const shell=load('../src/application/shell/Topbar.jsx',n=>n==='react'?require('react'):n.includes('routing/labels')?{ROUTE_LABELS,SERVICE_PARENT,ORDER_OPS_PARENT}:new Proxy({},{get:(_,k)=>String(k)}));
 const calls=[];
 const root=shell.Breadcrumbs({route:'services',onNavigate:v=>calls.push(v)});
 assert.deepEqual(root.props.items.map(i=>i.label),['Дашборд','Подбор услуг']);
 const category=shell.Breadcrumbs({route:'flights',onNavigate:v=>calls.push(v)});
 assert.deepEqual(category.props.items.map(i=>i.label),['Дашборд','Подбор услуг','Авиабилеты']);
 const shared=load('../src/shared/ui/Breadcrumbs.jsx',n=>n.includes('icons')?{Icon:'Icon'}:undefined);
 const tree=shared.Breadcrumbs({items:category.props.items});
 assert.equal(tree.type,'nav');assert.equal(nodes(tree).filter(n=>n.props['aria-current']==='page').length,1);
 const buttons=nodes(tree).filter(n=>n.type==='button');assert.equal(buttons.length,2);buttons[1].props.onClick();assert.deepEqual(calls,['services']);
});
