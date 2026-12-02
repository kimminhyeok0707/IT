import test from 'node:test';
import assert from 'node:assert/strict';
import { openDemo } from './ui-fixture.js';
import { readFileSync } from 'node:fs';
const ingredient=(app,id)=>app.state().ingredients.find(i=>i.id===id);
const pending=(app,id)=>app.state().orders.filter(o=>o.ingredientId===id&&o.status==='pending');
async function using(fn){const app=await openDemo();try{await fn(app);assert.equal(app.errors.length,0,app.errors.map(String).join('\n'));}finally{await app.close();}}

test('UI: main menus and auxiliary routes open without runtime errors',()=>using(async a=>{
 for(const page of ['orders','newOrder','inventory','production','waste','tasks','recurring','receipts','recipes','settings','mobile','dashboard']){
  await a.navigate(page);assert.ok(a.find('#app').textContent.includes('발주노트'));assert.ok(!a.text().includes('NaN'));
 }
}));
test('UI: inventory filters and list search reflect current ingredients',()=>using(async a=>{
 await a.navigate('inventory');await a.click('[data-action="inventory-filter"][data-id="low"]');
 assert.equal(a.w.document.querySelectorAll('#view .workspace-grid > .card:first-child tbody tr').length,5);
 await a.click('[data-action="inventory-filter"][data-id="enough"]');
 assert.equal(a.w.document.querySelectorAll('#view .workspace-grid > .card:first-child tbody tr').length,3);
 await a.click('[data-action="inventory-filter"][data-id="all"]');await a.fill('#search','버터');
 assert.equal([...a.w.document.querySelectorAll('#view [data-search]')].filter(row=>!row.hidden).length,1);
}));
test('UI: stocktake saves quantity and leaves an audit trail',()=>using(async a=>{
 await a.navigate('inventory');await a.click('[data-action="ingredient"][data-id="butter"]');
 assert.ok(a.find('#modal').classList.contains('drawer'));await a.click('#modal [data-action="stock"]');
 await a.fill('#stock-form input[name="stock"]','1.05');await a.submit('#stock-form');
 assert.equal(ingredient(a,'butter').stock,1.05);await a.navigate('receipts');assert.ok(a.text().includes('1.2 → 1.05'));
}));
test('UI: adding an ingredient works and duplicate names are rejected',()=>using(async a=>{
 await a.navigate('inventory');await a.click('[data-action="add-ingredient"]');
 await a.fill('#ingredient-form [name="name"]','박력분');await a.fill('#ingredient-form [name="stock"]',2);
 await a.submit('#ingredient-form');assert.equal(a.state().ingredients.length,9);
 await a.click('[data-action="add-ingredient"]');await a.fill('#ingredient-form [name="name"]','박력분');await a.submit('#ingredient-form');
 assert.equal(a.state().ingredients.length,9);assert.match(a.find('#ingredient-form .form-error').textContent,/이미/);
}));
test('UI: telephone order and receipt change butter 1.2 -> 4.2 exactly once',()=>using(async a=>{
 await a.navigate('orders');await a.click('[data-select="butter"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="butter"]',3);await a.click('[data-action="channel-phone"][data-id="butter"]');
 a.w.document.querySelectorAll('#channel-form input[type="checkbox"]').forEach(n=>n.checked=true);await a.submit('#channel-form');
 assert.equal(ingredient(a,'butter').stock,1.2);assert.equal(pending(a,'butter').length,1);
 await a.click('#modal [data-action="close"]');await a.navigate('inventory');await a.click('[data-action="receive"]');
 a.find(`#receive-form [value="${pending(a,'butter')[0].id}"]`).checked=true;await a.submit('#receive-form');
 assert.equal(ingredient(a,'butter').stock,4.2);assert.equal(pending(a,'butter').length,0);
 await a.click('#modal [data-action="close"]');await a.click('[data-action="receive"]');
 assert.ok(!a.w.document.querySelector('#receive-form [aria-label="버터 입고 확인"]'));
}));
test('UI regression: SMS from one selected item must not include other supplier items',()=>using(async a=>{
 await a.navigate('orders');await a.click('[data-select="flour"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="flour"]',3);await a.click('[data-action="channel-sms"][data-id="flour"]');
 const message=a.find('#channel-form textarea').value;assert.match(message,/강력분 3kg/);assert.ok(!message.includes('블루베리'));
 await a.submit('#channel-form');assert.equal(pending(a,'flour').length,1);assert.equal(pending(a,'blueberry').length,0);
}));
test('UI: online order records a pending order without changing stock',()=>using(async a=>{
 await a.navigate('orders');await a.click('[data-select="flour"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="flour"]',2);await a.click('[data-action="channel-web"][data-id="flour"]');await a.submit('#channel-form');
 assert.equal(ingredient(a,'flour').stock,8);assert.equal(pending(a,'flour')[0].quantity,2);
}));
test('UI: multi-item new order recalculates costs and converts pack units',()=>using(async a=>{
 await a.navigate('newOrder');assert.match(a.find('#order-grand-total').textContent,/63,000/);
 await a.click('[data-action="step-order-plus"][data-id="flour"]');assert.match(a.find('#order-grand-total').textContent,/78,000/);
 await a.fill('#new-order-form [name="date"]','2026-11-02');await a.fill('#new-order-form [name="memo"]','문 앞 배송');
 await a.submit('#new-order-form');assert.equal(pending(a,'flour')[0].quantity,15);assert.equal(pending(a,'blueberry')[0].quantity,2);
 assert.equal(pending(a,'flour')[0].arrivalDate,'2026-11-02');assert.equal(pending(a,'flour')[0].memo,'문 앞 배송');
}));
test('UI regression: new order summary follows selected arrival date',()=>using(async a=>{
 await a.navigate('newOrder');await a.fill('#new-order-form [name="date"]','2026-11-02');
 assert.match(a.find('.order-summary').textContent,/11월 2일|2026-11-02/);
}));
test('UI: weekly production plan saves all seven dates',()=>using(async a=>{
 await a.navigate('production');await a.click('[data-action="production-plan"][data-id="muffin"]');
 await a.fill('#weekly-plan-form [name="2026-10-30"]',20);await a.submit('#weekly-plan-form');
 assert.equal(a.state().plans.length,7);assert.equal(a.state().plans.find(p=>p.date==='2026-10-30').quantity,20);
 assert.equal(ingredient(a,'butter').stock,1.2);
}));
test('UI: web waste entry, list filter, edit and pattern-to-plan flow',()=>using(async a=>{
 await a.navigate('waste');await a.click('[data-page="wasteEntry"]');await a.fill('#waste-form [name="qty-muffin"]',1);
 assert.match(a.find('[data-total-cost]').textContent,/2,000/);await a.submit('#waste-form');
 await a.fill('#waste-filter','muffin');assert.equal(a.w.document.querySelectorAll('#view tbody tr').length,3);
 const current=a.state().waste.find(w=>w.date==='2026-10-29');await a.click(`[data-action="edit-waste"][data-id="${current.id}"]`);
 await a.fill('#edit-waste-form [name="quantity"]',2);await a.submit('#edit-waste-form');
 await a.click('[data-action="waste-product"][data-id="muffin"]');await a.click('[data-page="pattern"]');await a.click('[data-page="plan"]');
 await a.fill('#plan-form [name="quantity"]',20);await a.submit('#plan-form');assert.equal(a.state().plans[0].quantity,20);
}));
test('UI: mobile quantity buttons, reason and save update shared waste records',()=>using(async a=>{
 await a.navigate('mobile');await a.click('[data-action="step-waste"][data-id="muffin"]');
 assert.match(a.find('[data-mobile-total]').textContent,/1개.*2,000/);
 a.find('#mobile-waste-form [value="품질 저하"]').checked=true;await a.submit('#mobile-waste-form');
 const w=a.state().waste.find(w=>w.date==='2026-10-29');assert.equal(w.quantity,1);assert.equal(w.reason,'품질 저하');
}));
test('UI regression: closing updates recent-week sales and dashboard sales count',()=>using(async a=>{
 await a.navigate('production');await a.click('[data-action="closing"]');await a.fill('#closing-form [name="muffin"]',3);await a.submit('#closing-form');
 assert.equal(a.state().products.find(p=>p.id==='muffin').sold,19);
 const row=[...a.w.document.querySelectorAll('.production-table tbody tr')].find(r=>r.textContent.includes('블루베리머핀'));
 assert.match(row.textContent,/139개/);await a.navigate('dashboard');assert.match(a.find('.overview').textContent,/869개/);
}));
test('UI: scheduled orders save and empty production period is usable',()=>using(async a=>{
 await a.navigate('recurring');await a.fill('#recurring-form [name="quantity"]',4);await a.submit('#recurring-form');
 assert.ok(a.state().orders.some(o=>o.ingredientId==='butter'&&o.status==='scheduled'&&o.quantity===4));
 await a.navigate('production');await a.fill('#period','empty');assert.match(a.find('#view').textContent,/데이터가 없습니다/);await a.click('#view [data-action="upload"]');assert.ok(a.find('#pos-file'));
}));
test('UI: uploaded UTF-8 CSV maps products and replaces today sales',()=>using(async a=>{
 await a.navigate('production');await a.click('[data-action="upload"]');
 const file=new a.w.File(['메뉴,판매수량\n블루베리머핀,19\n'],'sales.csv',{type:'text/csv'}),transfer=new a.w.DataTransfer();transfer.items.add(file);
 a.find('#pos-file').files=transfer.files;a.find('#pos-file').dispatchEvent(new a.w.Event('change',{bubbles:true}));await a.tick();
 await a.submit('#match-form');assert.equal(a.state().products.find(p=>p.id==='muffin').sold,19);assert.equal(a.state().posImports.length,1);
}));
test('UI: refresh restores saved quantities and reset restores initial sample',async()=>{
 const a=await openDemo();let saved;
 try{await a.navigate('inventory');await a.click('[data-action="ingredient"][data-id="butter"]');await a.click('#modal [data-action="stock"]');await a.fill('#stock-form [name="stock"]',2.5);await a.submit('#stock-form');saved=a.stored();}finally{await a.close();}
 const b=await openDemo(saved);try{assert.equal(ingredient(b,'butter').stock,2.5);await b.click('[data-action="reset"]');await b.click('[data-action="confirm-reset"]');assert.equal(ingredient(b,'butter').stock,1.2);assert.equal(b.state().plans.length,0);}finally{await b.close();}
});

test('UI: receipt starts unchecked and an empty submission cannot change stock',()=>using(async a=>{
 await a.navigate('inventory');await a.click('[data-action="receive"]');
 const boxes=[...a.w.document.querySelectorAll('#receive-form input[type="checkbox"]')];
 assert.equal(boxes.length,2);assert.ok(boxes.every(n=>!n.checked));const before=a.state();
 await a.submit('#receive-form');assert.deepEqual(a.state(),before);assert.match(a.find('#receive-form .form-error').textContent,/선택/);
}));

test('UI: changing supplier keeps order quantity and SMS uses that supplier',()=>using(async a=>{
 await a.navigate('orders');await a.click('[data-select="butter"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="butter"]',4);await a.click('[data-action="change-supplier"][data-id="butter"]');
 await a.fill('#supplier-form [name="supplier"]','C베이킹유통');await a.submit('#supplier-form');
 assert.equal(a.find('[data-order-qty="butter"]').value,'4');await a.click('[data-action="channel-sms"][data-id="butter"]');
 assert.match(a.find('#channel-form textarea').value,/버터 4kg/);await a.submit('#channel-form');assert.equal(pending(a,'butter')[0].quantity,4);
}));

test('UI: malformed CSV and overproduction sales show an error without changing state',()=>using(async a=>{
 await a.navigate('production');await a.click('[data-action="upload"]');const before=a.state();
 for(const body of ['잘못된머리글,수량\n머핀,1\n','메뉴,판매수량\n블루베리머핀,23\n']){
  const transfer=new a.w.DataTransfer();transfer.items.add(new a.w.File([body],'test.csv',{type:'text/csv'}));
  a.find('#pos-file').files=transfer.files;a.find('#pos-file').dispatchEvent(new a.w.Event('change',{bubbles:true}));await a.tick();
  if(a.w.document.querySelector('#match-form'))await a.submit('#match-form');
  assert.deepEqual(a.state(),before);assert.ok(a.find('#modal .form-error').textContent.length>0);
 }
}));

test('UI: reset clears in-progress order drafts as well as saved records',()=>using(async a=>{
 await a.navigate('orders');await a.click('[data-select="butter"]');await a.click('[data-action="bulk-order"]');await a.fill('[data-order-qty="butter"]',3);
 await a.click('[data-action="channel-phone"][data-id="butter"]');await a.click('#modal [data-action="close"]');
 await a.click('[data-action="reset"]');await a.click('[data-action="confirm-reset"]');
 await a.navigate('orders');await a.click('[data-select="butter"]');await a.click('[data-action="bulk-order"]');assert.equal(a.find('[data-order-qty="butter"]').value,'5');
}));

test('UI: calendar month navigation and auxiliary detail views open',()=>using(async a=>{
 await a.click('[data-action="calendar-next"]');assert.match(a.find('.calendar-head').textContent,/2026년 11월/);
 await a.click('[data-action="calendar-prev"]');await a.click('[data-action="calendar-day"][data-id="30"]:not([disabled])');
 for(const page of ['wasteList','wasteDetail','pattern','compare','results']){await a.navigate(page);assert.ok(!a.text().includes('NaN'));}
 await a.navigate('production');await a.fill('#period','today');assert.match(a.find('.production-table tbody').textContent,/20개/);
}));

test('UI: new order excludes pending receipts so a supplier order can be submitted',()=>using(async a=>{
 await a.navigate('newOrder');await a.fill('#new-order-supplier','A유제품');
 assert.ok(!a.w.document.querySelector('#new-order-form [name="item-milk"]'));
 assert.ok(!a.w.document.querySelector('#new-order-form [name="item-egg"]'));
 await a.submit('#new-order-form');assert.equal(pending(a,'butter').length,1);assert.equal(pending(a,'cream').length,1);
 assert.equal(pending(a,'milk').length,1);assert.equal(pending(a,'egg').length,1);
}));

test('UI: telephone order shows the design QR card and leaves the checklist unchecked',()=>using(async a=>{
 await a.navigate('orders');await a.click('[data-select="butter"]');await a.click('[data-action="bulk-order"]');
 await a.fill('[data-order-qty="butter"]',3);await a.click('[data-action="channel-phone"][data-id="butter"]');
 assert.equal(a.find('.phone-qr-code').getAttribute('href'),'tel:01029108831');
 assert.equal(a.find('.phone-qr-code svg').dataset.phoneUri,'tel:01029108831');
 assert.match(a.find('.phone-qr-card').textContent,/A유제품\(010-2910-8831\)/);
 const checks=[...a.w.document.querySelectorAll('#channel-form input[type="checkbox"]')];assert.equal(checks.length,3);assert.ok(checks.every(n=>!n.checked));
 assert.equal(pending(a,'butter').length,0);checks.forEach(n=>n.checked=true);await a.submit('#channel-form');assert.equal(pending(a,'butter')[0].quantity,3);
}));

test('UI: online product preview is a new-tab link specific to each of the eight items',()=>using(async a=>{
 const items=a.state().ingredients;
 for(const item of items){
  await a.navigate('orders');await a.click(`[data-select="${item.id}"]`);await a.click('[data-action="bulk-order"]');
  await a.click(`[data-action="channel-web"][data-id="${item.id}"]`);
  const link=a.find('a.product-preview-link'),url=new URL(link.href);
  assert.equal(url.hostname,'www.coupang.com');assert.ok(url.searchParams.get('q'));assert.equal(link.target,'_blank');
  assert.ok(link.rel.includes('noopener'));assert.ok(link.rel.includes('noreferrer'));assert.ok(!a.w.document.querySelector('.phone-qr-card'));
  await a.click('#modal [data-action="close"]');await a.click(`[data-select="${item.id}"]`);
 }
 assert.equal(a.state().orders.length,4);
}));

test('UI: actual Excel-compatible sample uploads, auto-matches all names and imports',()=>using(async a=>{
 await a.navigate('production');await a.click('[data-action="upload"]');
 const bytes=readFileSync(new URL('../public/sample-sales.csv',import.meta.url)),transfer=new a.w.DataTransfer();
 transfer.items.add(new a.w.File([bytes],'sample-sales.csv',{type:'text/csv;charset=utf-8'}));
 a.find('#pos-file').files=transfer.files;a.find('#pos-file').dispatchEvent(new a.w.Event('change',{bubbles:true}));await a.tick();
 assert.equal(a.w.document.querySelectorAll('#match-form select').length,5);
 assert.deepEqual([...a.w.document.querySelectorAll('#match-form select')].map(n=>n.value),['croissant','saltbread','muffin','cookie','cake']);
 await a.submit('#match-form');assert.equal(a.state().posImports[0].rows,5);assert.equal(a.state().products.find(p=>p.id==='muffin').sold,20);
}));
