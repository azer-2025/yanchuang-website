import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import ts from 'typescript';

const source=await fs.readFile('src/prototype/navigation.ts','utf8');
const js='(function(exports){'+ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+'})(exports);';
let location,entries,index,store;
const update=url=>{location=new URL(url,'https://site.test');context.location=location;};
const history={get state(){return entries[index].state},get length(){return entries.length},replaceState(state,_,url){entries[index]={state,url};update(url)},pushState(state,_,url){entries=entries.slice(0,index+1);entries.push({state,url});index++;update(url)},go(delta){index+=delta;update(entries[index].url)}};
const context=vm.createContext({exports:{},URL,crypto:{randomUUID},history,sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},window:{dispatchEvent(){}},Event:class{}});
function fresh(url){entries=[{state:null,url:'https://outside.test/'},{state:null,url}];index=1;store=new Map();update(url);context.exports={};vm.runInContext(js,context);return context.exports;}
let nav=fresh('/cases/campus?from=software');nav.initializeNavigation();assert.equal(nav.returnToPreviousPage(),false,'Direct visits must not leave the site');assert.equal(nav.pageNavigation('/cases/campus').parent,'/cases');
nav.visitPage('/about');nav.visitPage('/directions/embedded');assert.equal(nav.returnToPreviousPage(),true);assert.equal(location.pathname,'/about','Actual source wins over a direction parent');nav.syncNavigation();
nav.visitPage('/cases');nav.visitPage('/cases/campus');const length=history.length;nav.visitPage('/cases/campus#contact');assert.equal(history.length,length,'Anchors do not create false page history');assert.equal(nav.returnToPreviousPage(),true);assert.equal(location.pathname,'/cases');nav.syncNavigation();
history.go(1);nav.syncNavigation();assert.equal(location.pathname,'/cases/campus');assert.equal(nav.returnToPreviousPage(),true);nav.syncNavigation();
nav.visitPage('/about/our-words');context.exports={};vm.runInContext(js,context);nav=context.exports;nav.initializeNavigation();assert.equal(nav.returnToPreviousPage(),true,'Reload retains verified navigation');nav.syncNavigation();
for(const route of ['/','/cases','/about','/other','/admin'])assert.equal(nav.pageNavigation(route).showBack,false);
for(const route of ['/directions/embedded','/directions/software','/directions/mechanical','/directions/management','/cases/campus','/about/our-words','/computer','/admin/cases','/admin/cases/new'])assert.equal(nav.pageNavigation(route).showBack,true);
assert.equal(nav.pageNavigation('/admin/cases/new').parent,'/admin/cases');assert.equal(nav.pageNavigation('/directions/software/design-detail').parent,'/directions/software');assert.equal(nav.pageNavigation('/cases/campus/media').parent,'/cases/campus');
nav=fresh('/admin/cases/new');nav.initializeNavigation();const fallbackLength=history.length;nav.visitPage('/admin/cases',true);assert.equal(history.length,fallbackLength);assert.equal(nav.returnToPreviousPage(),false,'Parent fallback does not create a child/parent return loop');
entries[index].state=null;assert.equal(nav.returnToPreviousPage(),false,'Unknown history must fall back safely');
console.log('PASS: internal history, external/direct entry safety, anchors, refresh, browser forward/back, hierarchy and future nested parent fallback.');
