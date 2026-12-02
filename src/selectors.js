import { initialData, weeklySold } from './data.js';

export function weeklySalesFor(state,id) {
 const initial=initialData.products.find(p=>p.id===id),current=state.products.find(p=>p.id===id);
 return Math.max(0,(weeklySold[id]??0)-(initial?.sold??0)+(current?.sold??0));
}
export function weeklyProductionFor(state,id) {
 const initial=initialData.products.find(p=>p.id===id),current=state.products.find(p=>p.id===id);
 const initialWaste=initialData.waste.filter(w=>w.productId===id).reduce((n,w)=>n+w.quantity,0);
 return Math.max(0,(weeklySold[id]??0)+initialWaste-(initial?.produced??0)+(current?.produced??0));
}
export function weeklyTotals(state) {
 return {
  sales:state.products.reduce((n,p)=>n+weeklySalesFor(state,p.id),0),
  produced:state.products.reduce((n,p)=>n+weeklyProductionFor(state,p.id),0),
  todaySales:state.products.reduce((n,p)=>n+p.sold,0),
  revenue:3194400+state.products.reduce((n,p)=>n+(p.sold-(initialData.products.find(x=>x.id===p.id)?.sold??0))*p.price,0)
 };
}
export function latestOrderState(state,item) {
 const order=state.orders.find(o=>o.ingredientId===item.id);
 if(order)return order.status==='pending'?'pending':order.status==='scheduled'?'scheduled':'received';
 return item.stock<item.minimum?'need':'enough';
}
export function orderSummary(state) {
 const values=state.ingredients.map(i=>latestOrderState(state,i));
 const need=values.filter(v=>v==='need').length,scheduled=values.filter(v=>v==='scheduled').length;
 const done=values.filter(v=>['pending','received'].includes(v)).length;
 return {need,scheduled,done,total:need+scheduled+done};
}
