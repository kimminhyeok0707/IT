import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { STORAGE_KEY } from '../src/data.js';
import { parseCsv } from '../src/csv.js';

function memory() {
  const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
}
const butter=s=>s.getState().ingredients.find(i=>i.id==='butter').stock;
test('initial Figma sample: 22 discarded, material cost 42000',()=>{
  const s=createStore(memory()).getState();
  assert.equal(s.waste.reduce((n,w)=>n+w.quantity,0),22);
  assert.equal(s.waste.reduce((n,w)=>n+w.quantity*w.unitCost,0),42000);
});
test('order -> receipt -> reload: butter 1.2 -> 4.2, no early increment',()=>{
  const storage=memory(),s=createStore(storage);
  s.placeOrders([{ingredientId:'butter',quantity:3}],'문자');
  assert.equal(butter(s),1.2);
  const id=s.getState().orders[0].id;
  s.receiveOrders([id,id]);assert.equal(butter(s),4.2);
  assert.equal(butter(createStore(storage)),4.2);
  assert.throws(()=>s.receiveOrders([id]));assert.equal(butter(s),4.2);
});
test('batch orders are atomic and reject duplicate pending items',()=>{
  const s=createStore(memory());
  s.placeOrders([{ingredientId:'butter',quantity:3}],'전화');
  const before=s.getState();
  assert.throws(()=>s.placeOrders([{ingredientId:'flour',quantity:2},{ingredientId:'butter',quantity:3}],'전화'));
  assert.deepEqual(s.getState(),before);
});
test('receipt batch rolls back if one order does not exist',()=>{
  const s=createStore(memory());s.placeOrder('butter',3);const before=s.getState();
  assert.throws(()=>s.receiveOrders([before.orders[0].id,'missing']));assert.deepEqual(s.getState(),before);
});
test('reject negative and non-finite stock and order quantities',()=>{
  const s=createStore(memory());
  for(const value of [-1,NaN,Infinity]){assert.throws(()=>s.updateStock('butter',value));assert.throws(()=>s.placeOrder('butter',value));}
  assert.throws(()=>s.placeOrder('butter',0));assert.equal(butter(s),1.2);
});
test('waste edits and daily replacement keep costs consistent without double counting',()=>{
  const s=createStore(memory());const beforeStock=butter(s);
  s.importSales([{productId:'muffin',quantity:20}],'sales.csv');
  const rows=s.getState().products.map(p=>({productId:p.id,quantity:p.id==='muffin'?1:0,reason:'당일 미판매'}));
  s.saveWasteBatch(rows);s.saveWasteBatch(rows);
  assert.equal(s.getState().waste.filter(w=>w.date==='2026-10-29').length,1);
  assert.equal(s.getState().waste.reduce((n,w)=>n+w.quantity*w.unitCost,0),40000);
  assert.equal(butter(s),beforeStock);
  const id=s.getState().waste.find(w=>w.date==='2026-10-29').id;
  s.editWaste(id,2,'당일 미판매');assert.equal(s.getState().waste.reduce((n,w)=>n+w.quantity*w.unitCost,0),42000);
  assert.throws(()=>s.editWaste(id,3,'당일 미판매'));
});
test('production plans persist without consuming inventory',()=>{
  const s=createStore(memory());const beforeStock=butter(s);
  s.savePlans([{productId:'muffin',quantity:20,date:'2026-10-30'},{productId:'muffin',quantity:28,date:'2026-10-31'}]);
  assert.equal(s.getState().plans.length,2);assert.equal(butter(s),beforeStock);
  const before=s.getState();assert.throws(()=>s.savePlans([{productId:'muffin',quantity:-1,date:'2026-10-30'}]));assert.deepEqual(s.getState(),before);
});
test('closing updates sales and waste together; CSV import cannot exceed production',()=>{
  const s=createStore(memory());s.saveClosing([{productId:'muffin',remaining:3}]);
  assert.equal(s.getState().products.find(p=>p.id==='muffin').sold,19);
  assert.equal(s.getState().waste.find(w=>w.date==='2026-10-29'&&w.productId==='muffin').quantity,3);
  assert.throws(()=>s.importSales([{productId:'muffin',quantity:20}],'test.csv'));
  s.importSales([{productId:'muffin',quantity:18}],'test.csv');assert.equal(s.getState().posImports.length,1);
});
test('storage corruption recovers; failed writes do not mutate memory',()=>{
  const storage=memory();storage.setItem(STORAGE_KEY,'broken');assert.ok(createStore(storage).recovery);
  const s=createStore({getItem:()=>null,setItem:()=>{throw new Error('quota');}});
  assert.throws(()=>s.updateStock('butter',2));assert.equal(butter(s),1.2);
});
test('CSV handles BOM, CRLF and quoted commas; malformed quoting rejected',()=>{
  assert.deepEqual(parseCsv('\uFEFF메뉴,판매수량\r\n"블루베리,머핀",20\r\n'),[['메뉴','판매수량'],['블루베리,머핀','20']]);
  assert.throws(()=>parseCsv('메뉴,판매수량\n"머핀,20'));
});
test('multi-item order keeps requested quantities, arrival date and memo',()=>{
 const s=createStore(memory());
 s.placeOrders([{ingredientId:'flour',quantity:10},{ingredientId:'blueberry',quantity:2},{ingredientId:'sugar',quantity:5}],'온라인',{date:'2026-10-30',memo:'오전 배송'});
 const orders=s.getState().orders.filter(o=>['flour','blueberry','sugar'].includes(o.ingredientId)&&o.status==='pending');
 assert.equal(orders.length,3);assert.equal(orders.find(o=>o.ingredientId==='flour').quantity,10);
 assert.ok(orders.every(o=>o.arrivalDate==='2026-10-30'&&o.memo==='오전 배송'));
});
test('stocktake audit records actual before and after quantities',()=>{
 const s=createStore(memory());s.updateStock('butter',1.05);
 const event=s.getState().events[0];assert.equal(event.before,1.2);assert.equal(event.after,1.05);assert.equal(event.ingredientId,'butter');
});
test('scheduled order is saved once and does not change physical stock',()=>{
 const s=createStore(memory());s.scheduleOrder('butter',3,'2026-10-30');s.scheduleOrder('butter',4,'2026-11-06');
 const scheduled=s.getState().orders.filter(o=>o.status==='scheduled'&&o.ingredientId==='butter');
 assert.equal(scheduled.length,1);assert.equal(scheduled[0].quantity,4);assert.equal(butter(s),1.2);
});
