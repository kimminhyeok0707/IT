import test from 'node:test';
import assert from 'node:assert/strict';
import { openDemo } from './ui-fixture.js';
import { createStore } from '../src/store.js';
import { cloneInitialData, sampleSales } from '../src/data.js';
import { weeklyTotals, hasSalesFor } from '../src/selectors.js';

async function using(fn) {
 const a=await openDemo();
 try{await fn(a);assert.deepEqual(a.errors,[]);}finally{await a.close();}
}
async function selectButter(a) {
 await a.navigate('orders');await a.click('[data-select="butter"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="butter"]',3);
}

test('today sales start unrecorded; sample POS import supplies actual sample values',()=>using(async a=>{
 await a.navigate('production');assert.equal(a.find('#period').value,'today');
 assert.ok(a.state().products.every(p=>p.sold===0&&!p.salesRecorded));
 assert.match(a.find('.sales-pending').textContent,/집계/);
 assert.equal(a.w.document.querySelectorAll('.production-table tbody tr').length,5);
 assert.ok([...a.w.document.querySelectorAll('.production-table tbody tr')].every(r=>r.cells[2].textContent==='미입력'));
 assert.equal(a.w.document.querySelector('.header-actions [data-action="production-plan"]'),null);
 await a.click('[data-action="upload"]');await a.click('[data-action="sample-upload"]');await a.submit('#match-form');
 assert.ok(a.state().products.every(p=>p.salesRecorded&&p.sold===sampleSales[p.id]));
 assert.equal(a.w.document.querySelector('.sales-pending'),null);
 assert.equal(weeklyTotals(a.state()).todaySales,112);assert.equal(weeklyTotals(a.state()).sales,870);
 assert.match(a.find('#view').textContent,/152,000/);
 await a.click('[data-action="reset"]');await a.click('[data-action="confirm-reset"]');await a.navigate('production');assert.equal(a.find('#period').value,'today');assert.ok(a.state().products.every(p=>!p.salesRecorded));
}));

test('a recorded zero is different from a menu whose sales have not been entered',()=>using(async a=>{
 a.w.__demoQA.store.importSales([{productId:'muffin',quantity:0}],'zero.csv');await a.navigate('production');
 const rows=[...a.w.document.querySelectorAll('.production-table tbody tr')];
 assert.equal(rows.find(r=>r.textContent.includes('블루베리머핀')).cells[2].textContent,'0개');
 assert.equal(rows.find(r=>r.textContent.includes('크루아상')).cells[2].textContent,'미입력');
 assert.ok(!hasSalesFor(a.state(),'croissant'));assert.ok(hasSalesFor(a.state(),'muffin'));
}));

test('legacy prefilled sales migrate without discarding inventory or real imports',()=>{
 for(const recorded of [false,true]){
  const old=cloneInitialData();old.ingredients[0].stock=7;
  for(const p of old.products){delete p.salesRecorded;p.sold=sampleSales[p.id];}
  if(recorded)old.posImports=[{filename:'real.csv',date:'2026-10-29',rows:5}];
  const storage={getItem:()=>JSON.stringify(old),setItem(){}};
  const restored=createStore(storage).getState();assert.equal(restored.ingredients[0].stock,7);
  assert.ok(restored.products.every(p=>p.salesRecorded===recorded&&p.sold===(recorded?sampleSales[p.id]:0)));
 }
});

test('removed screens cannot be opened from navigation or old routes',()=>using(async a=>{
 assert.equal(a.w.document.querySelector('[data-page="newOrder"], [data-page="mobile"]'),null);
 assert.ok(!a.text().includes('새 발주 등록'));assert.ok(!a.text().includes('모바일 기록'));
 for(const route of ['newOrder','mobile']){await a.navigate(route);assert.equal(a.w.location.hash,'#dashboard');assert.ok(!a.w.document.querySelector('#new-order-form, #mobile-waste-form'));}
}));

test('cancel returns all three order channels to the same selection and quantities',()=>using(async a=>{
 await selectButter(a);await a.click('#modal [data-action="close"]');await a.click('[data-select="flour"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="butter"]',3);await a.fill('[data-order-qty="flour"]',8);
 const input=a.find('[data-order-qty="butter"]');assert.equal(input.step,'1');input.stepUp();assert.equal(input.value,'4');input.stepDown();assert.equal(input.value,'3');
 for(const method of ['phone','sms','web']){
  await a.click(`[data-action="channel-${method}"][data-id="butter"]`);
  await a.click('#modal .dialog-actions [data-action="back-to-order"]');
  assert.equal(a.find('#dialog-title').textContent,'선택 품목 발주');
  assert.equal(a.find('[data-order-qty="butter"]').value,'3');assert.equal(a.find('[data-order-qty="flour"]').value,'8');
 }
 assert.equal(a.state().orders.length,4);
}));

test('completion removes the continue button while keeping unsubmitted selections available',()=>using(async a=>{
 await selectButter(a);await a.click('[data-action="channel-web"][data-id="butter"]');await a.submit('#channel-form');
 assert.ok(!a.find('#modal').textContent.includes('다른 선택 품목 계속 발주'));
 assert.ok(a.find('#modal [data-page="inventory"]'));
}));

test('scheduled methods persist and their order replaces the schedule only after submission',async()=>{
 for(const [method,action] of [['전화','phone'],['문자','sms'],['온라인','web']])await using(async a=>{
  await a.navigate('recurring');const channel=a.find('[name="channel"]');assert.equal(channel.value,'');assert.equal(channel.required,true);
  await a.fill('[name="channel"]',method);await a.fill('#recurring-form [name="quantity"]',4);await a.submit('#recurring-form');
  const scheduled=a.state().orders.find(o=>o.ingredientId==='butter');assert.equal(scheduled.channel,method);assert.equal(scheduled.status,'scheduled');
  await a.click('[data-action="scheduled-order"][data-id="butter"]');assert.equal(a.find('[data-order-qty="butter"]').value,'4');
  assert.ok(a.find(`[data-action="channel-${action}"][data-id="butter"]`).classList.contains('primary'));
  await a.click(`[data-action="channel-${action}"][data-id="butter"]`);
  if(action==='phone')a.w.document.querySelectorAll('#channel-form input[type="checkbox"]').forEach(n=>n.checked=true);
  await a.submit('#channel-form');const orders=a.state().orders.filter(o=>o.ingredientId==='butter');
  assert.equal(orders.length,1);assert.equal(orders[0].channel,method);assert.equal(orders[0].quantity,4);assert.equal(orders[0].status,'pending');
  assert.equal(a.state().ingredients[0].stock,1.2);
 });
});

test('menu navigation and filters retain sidebar and document scroll offsets',()=>using(async a=>{
 a.find('.sidebar nav').scrollTop=175;a.w.scrollTo(0,350);await a.navigate('waste');
 assert.equal(a.find('.sidebar nav').scrollTop,175);assert.equal(a.w.scrollY,350);
 await a.navigate('inventory');a.find('.sidebar nav').scrollTop=220;
 await a.click('[data-action="inventory-filter"][data-id="low"]');assert.equal(a.find('.sidebar nav').scrollTop,220);
}));

test('Kakao responses are isolated previews and do not change real orders or the SMS draft',()=>using(async a=>{
 await selectButter(a);await a.click('[data-action="channel-sms"][data-id="butter"]');
 await a.click('[data-action="kakao-open"]');assert.match(a.find('.kakao-caption').textContent,/챗봇 대화를 시작/);
 const before=a.state();await a.fill('#channel-form textarea','사장님이 수정한 발주 문자');
 await a.click('[data-action="kakao-confirm"]');assert.match(a.find('.kakao-state').textContent,/발주 확정/);
 await a.click('[data-action="kakao-change"]');await a.fill('#kakao-change-form [name="butter"]',2);await a.submit('#kakao-change-form');
 assert.match(a.find('.kakao-state').textContent,/변경 요청/);assert.match(a.find('.kakao-reply').textContent,/2kg/);
 await a.click('[data-action="kakao-unavailable"]');assert.match(a.find('.kakao-state').textContent,/품절 안내/);
 assert.deepEqual(a.state(),before);assert.equal(a.find('#channel-form textarea').value,'사장님이 수정한 발주 문자');
 await a.click('[data-action="kakao-reset"]');assert.equal(a.find('.kakao-state').textContent,'거래처 확인 대기');
 await a.submit('#channel-form');assert.equal(a.state().orders[0].quantity,3);assert.equal(a.state().ingredients[0].stock,1.2);
}));
