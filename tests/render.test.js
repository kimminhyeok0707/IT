import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createStore, isExpiring } from '../src/store.js';
import { DEMO_DATE, weeklySold, previousCosts, sampleSales } from '../src/data.js';
import { parseCsv } from '../src/csv.js';
import * as modernViews from '../src/modern.js';
import * as modernModals from '../src/modern-modals.js';
import * as selectors from '../src/selectors.js';
import { modernAux } from '../src/modern-aux.js';
import { renderKakaoPreview } from '../src/kakao-preview.js';
import * as orderLinks from '../src/order-links.js';

test('all menu pages, filters and modal templates render with real sample state',()=>{
  const nodes=new Map();
  for(const id of ['#app','#modal','#toast'])nodes.set(id,{innerHTML:'',textContent:'',open:false,classList:{add(){},remove(){}},addEventListener(){},querySelector(){return null;},showModal(){this.open=true;},close(){this.open=false;}});
  const memory=new Map();
  const context=vm.createContext({...modernViews,...modernModals,...selectors,...orderLinks,modernAux,renderKakaoPreview,createStore,isExpiring,DEMO_DATE,weeklySold,previousCosts,parseCsv,structuredClone,localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},document:{querySelector:id=>nodes.get(id),addEventListener(){}},location:{hash:''},window:{addEventListener(){},scrollTo(){}},setTimeout:()=>0,clearTimeout(){},console});
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
  vm.runInContext(source,context);
  const rendered=vm.runInContext(`Object.keys(pageNames).map(key=>{page=key;render();return {key,html:app.innerHTML};})`,context);
  for(const key of ['dashboard','orders','inventory','production','waste','plan','results'])assert.ok(rendered.some(row=>row.key===key),key);
  for(const output of rendered){assert.ok(output.html.includes('발주노트'),output.key);assert.ok(!output.html.includes('NaN'),output.key);}
  const modalOutputs=vm.runInContext(`[
    ()=>ingredientModal('butter'),()=>stockModal('butter'),()=>addIngredientModal(),
    ()=>{selected=new Set(['butter','flour']);bulkOrderModal();},
    ()=>channelModal('butter','전화'),()=>channelModal('butter','문자'),()=>channelModal('butter','온라인'),
    ()=>receiveModal(),()=>productModal('muffin'),()=>planModal('muffin'),()=>closingModal(),
    ()=>uploadModal(),()=>{uploadedRows=[{name:'블루베리머핀',quantity:20}];matchModal();},()=>editWasteModal('w1'),
    ()=>nextPlanModal(),()=>smsPreview()
  ].map(fn=>{fn();return modal.innerHTML;})`,context);
  assert.equal(modalOutputs.length,16);
  for(const html of modalOutputs){assert.ok(html.includes('dialog-title'));assert.ok(!html.includes('NaN'));}
  for(const period of ['week','today','empty'])vm.runInContext(`period=${JSON.stringify(period)};page='production';render();`,context);
  for(const filter of ['all','low','expiring','enough'])vm.runInContext(`inventoryFilter=${JSON.stringify(filter)};page='inventory';render();`,context);
});
