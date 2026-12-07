import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { weeklyTotals, weeklySalesFor, weeklyProductionFor, orderSummary } from '../src/selectors.js';
const store=()=>createStore({getItem:()=>null,setItem(){}});

test('weekly totals follow closing and POS edits without changing production',()=>{
 const s=store();const initial=weeklyTotals(s.getState());assert.equal(initial.sales,758);assert.equal(initial.produced,892);
 s.saveClosing([{productId:'muffin',remaining:3}]);
 assert.equal(weeklySalesFor(s.getState(),'muffin'),139);assert.equal(weeklyProductionFor(s.getState(),'muffin'),151);
 assert.equal(weeklyTotals(s.getState()).revenue,initial.revenue+76000);
 s.importSales([{productId:'muffin',quantity:18}],'sales.csv');
 assert.equal(weeklyTotals(s.getState()).sales,776);assert.equal(weeklyTotals(s.getState()).produced,892);
});

test('dashboard order summary counts each ingredient once after reordering',()=>{
 const s=store();const first=orderSummary(s.getState());assert.deepEqual(first,{need:3,scheduled:2,done:2,total:7});
 s.placeOrders([{ingredientId:'butter',quantity:3}],'전화');s.receiveOrders([s.getState().orders[0].id]);
 s.placeOrders([{ingredientId:'butter',quantity:3}],'전화');
 assert.equal(orderSummary(s.getState()).done,3);assert.equal(orderSummary(s.getState()).total,7);
});

test('receipt date records actual demo day instead of the original order day',()=>{
 const s=store();s.receiveOrders(['received-milk']);
 assert.equal(s.getState().orders.find(o=>o.id==='received-milk').receivedAt,'2026-10-29');
});
