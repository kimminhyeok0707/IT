// UI 이벤트와 DOM을 재현합니다. 실제 Chrome/Edge의 화면 배치 검사는 아닙니다.
import { Window } from 'happy-dom';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createStore, isExpiring } from '../src/store.js';
import * as data from '../src/data.js';
import * as views from '../src/modern.js';
import * as modals from '../src/modern-modals.js';
import * as selectors from '../src/selectors.js';
import { modernAux } from '../src/modern-aux.js';
import { parseCsv } from '../src/csv.js';
import { renderKakaoPreview } from '../src/kakao-preview.js';
import * as orderLinks from '../src/order-links.js';

export async function openDemo(saved) {
 const w=new Window({url:'http://127.0.0.1:5181/',settings:{disableCSSFileLoading:true,disableJavaScriptFileLoading:true}});
 const errors=[];w.addEventListener('error',event=>errors.push(event.error??event.message));
 w.document.body.innerHTML='<div id="app"></div><dialog id="modal"></dialog><div id="toast" role="status"></div>';
 Object.assign(w,{createStore,isExpiring,parseCsv,modernAux,renderKakaoPreview,...data,...views,...modals,...selectors,...orderLinks,structuredClone});
 if(saved)w.localStorage.setItem(data.STORAGE_KEY,saved);
 const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
 w.eval(source+'\nwindow.__demoQA={state:()=>store.getState(),store,go,render};');
 const parsedSelects=new WeakSet();
 const normalizeSelects=()=>{
  // Happy DOM's parser currently ignores option[selected] in innerHTML.
  // Emulate HTML's initial single-select selection once per new element.
  for(const select of w.document.querySelectorAll('select')){
   if(parsedSelects.has(select))continue;
   parsedSelects.add(select);
   const chosen=[...select.options].filter(option=>option.hasAttribute('selected')).at(-1)??select.options[0];
   if(chosen)select.value=chosen.value;
  }
 };
 const tick=async()=>{await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));normalizeSelects();};
 normalizeSelects();
 const find=selector=>{const node=w.document.querySelector(selector);assert.ok(node,'Missing UI: '+selector);return node;};
 const click=async selector=>{const node=typeof selector==='string'?find(selector):selector;assert.ok(!node.disabled,'Disabled control: '+selector);node.click();await tick();};
 const fill=async(selector,value)=>{const node=find(selector);node.value=String(value);node.dispatchEvent(new w.Event('input',{bubbles:true}));node.dispatchEvent(new w.Event('change',{bubbles:true}));await tick();};
 const submit=async selector=>{
  const form=find(selector);
  // Happy DOM uses floating-point modulo for step validation. Accept only
  // mathematically aligned number values when stepMismatch is the sole error.
  for(const node of form.elements){
   if(node.checkValidity())continue;
   const flags=['badInput','customError','patternMismatch','rangeOverflow','rangeUnderflow','tooLong','tooShort','typeMismatch','valueMissing'];
   const quotient=(Number(node.value)-Number(node.min||node.getAttribute('value')||0))/Number(node.step||1);
   assert.ok(node.type==='number'&&node.validity.stepMismatch&&!flags.some(k=>node.validity[k])&&Math.abs(quotient-Math.round(quotient))<1e-7,'Invalid form control: '+selector+' '+node.name);
  }
  form.dispatchEvent(new w.SubmitEvent('submit',{bubbles:true,cancelable:true}));await tick();
 };
 const navigate=async page=>{const node=w.document.querySelector(`[data-page="${page}"]`);if(node)await click(node);else{w.__demoQA.go(page);await tick();}};
 return {w,errors,tick,find,click,fill,submit,navigate,state:()=>w.__demoQA.state(),stored:()=>w.localStorage.getItem(data.STORAGE_KEY),text:()=>w.document.body.textContent,toast:()=>find('#toast').textContent,close:async()=>{await w.happyDOM.abort();w.close();}};
}
