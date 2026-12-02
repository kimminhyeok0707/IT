import { weeklySalesFor, weeklyProductionFor, weeklyTotals, orderSummary } from './selectors.js';
import { modernIngredientDetail, modernProductDetail, modernPlanModal } from './modern-modals.js';
import { modernDashboard, modernOrders, modernInventory, modernProduction, modernWaste, modernNewOrder, modernMobile, modernShell, modernIcon } from './modern.js';
import { modernAux } from './modern-aux.js';
import './modern.css';
import { createStore, isExpiring } from './store.js';
import { DEMO_DATE, weeklySold, previousCosts } from './data.js';
import { parseCsv } from './csv.js';
import { renderPhoneQrCard, coupangProductUrl } from './order-links.js';

const store = createStore({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) });
const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = value => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 3 });
const won = value => `₩${num(value)}`;
const quantity = item => `${num(item.stock)}${esc(item.unit)}`;
const reasonOptions = ['당일 미판매', '품질 저하', '유통기한 초과', '과다 생산'];
const pageNames = { dashboard: '대시보드', orders: '발주 관리', inventory: '재고 관리', production: '생산 분석', waste: '폐기 분석', mobile: '모바일 폐기 기록', wasteEntry: '마감 폐기 기록', wasteList: '전체 폐기 내역', wasteDetail: '메뉴별 폐기 상세', pattern: '요일·사유별 폐기 분석', compare: '주간 폐기 비용 비교', plan: '다음 생산량 조정', results: '생산량 조정 결과', newOrder: '새 발주 등록', settings: '시연 설정' };
Object.assign(pageNames, { tasks: '오늘 확인할 업무', receipts: '입고 · 실사 기록', recurring: '정기 발주 설정', recipes: '메뉴 · 레시피 관리' });
const menu = [['dashboard', '⌂'], ['orders', '▱'], ['inventory', '◇'], ['production', '▥'], ['waste', '♧']];
let page = pageNames[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
let inventoryFilter = 'all', orderFilter = 'all', period = 'week', wasteFilter = 'all';
let selected = new Set(), channelIds = [], channel = '전화', uploadedRows = [], uploadedName = '';
let toastTimer;
const button = (label, action, id = '', cls = '') => `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
const link = (label, target) => `<button type="button" class="text-link" data-page="${target}">${label} ›</button>`;
const badge = (text, kind = '') => `<span class="badge ${kind}">${text}</span>`;
const options = (values, selectedValue) => values.map(value => `<option ${value === selectedValue ? 'selected' : ''}>${esc(value)}</option>`).join('');
const stat = (label, value, note = '', cls = '') => `<section class="stat ${cls}"><span>${label}</span><strong>${value}</strong><small>${note}</small></section>`;
const empty = message => `<div class="empty"><strong>${message}</strong><p>다른 조건을 선택하거나 새 기록을 추가해보세요.</p></div>`;
const itemById = id => store.getState().ingredients.find(x => x.id === id);
const productById = id => store.getState().products.find(x => x.id === id);
const totalWaste = (data, productId) => data.waste.filter(w => !productId || w.productId === productId).reduce((n, w) => n + w.quantity, 0);
const wasteCost = (data, productId) => data.waste.filter(w => !productId || w.productId === productId).reduce((n, w) => n + w.quantity * w.unitCost, 0);
const todayWaste = (data, id) => data.waste.filter(w => w.date === DEMO_DATE && w.productId === id).reduce((n, w) => n + w.quantity, 0);
function orderState(data, item) {
  const order = data.orders.find(o => o.ingredientId === item.id);
  if (order?.status === 'pending') return 'pending';
  if (order?.status === 'scheduled') return 'scheduled';
  if (order?.status === 'received') return 'received';
  return item.stock < item.minimum ? 'need' : 'enough';
}
function stockBadge(item) {
  return item.stock < item.minimum ? badge('부족', 'danger') : isExpiring(item) ? badge('충분 · 유통기한 임박', 'warning') : badge('충분', 'success');
}
function orderBadge(status) {
  return { need: badge('발주 필요', 'danger'), pending: badge('발주 완료 · 입고 대기', 'success'), scheduled: badge('발주 예정 10.30', 'warning'), received: badge('입고 완료', 'success'), enough: badge('충분') }[status];
}
function go(target) { if(target==='plan'&&page!=='plan'){nextPlanModal();return;} modal.close(); page=target; location.hash=target; render(); window.scrollTo(0,0); }
function notify(message) { const t = document.querySelector('#toast'); t.textContent = message; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3500); }
function openModal(title, body, wide=false, kind='') {
 modal.className=kind==='drawer'?'drawer':wide?'wide':'';
 modal.innerHTML=`<header class="dialog-head"><h2 id="dialog-title">${title}</h2>${button('×','close','','dialog-close')}</header><div class="dialog-content">${body}</div>`;
 if(!modal.open)modal.showModal();
}

function lineChart() {
  return `<svg class="line-chart" viewBox="0 0 600 170" role="img" aria-label="최근 7일 예시 판매 추이"><g stroke="#eee7df"><path d="M25 25H575M25 70H575M25 115H575M25 155H575"/></g><path d="M25 95L115 35L205 50L295 135L385 130L475 115L575 105L575 155H25Z" fill="#f5f0e8"/><path d="M25 95L115 35L205 50L295 135L385 130L475 115L575 105" fill="none" stroke="#97602e" stroke-width="3"/><path d="M25 105L115 48L205 60L295 140L385 137L475 125L575 118" fill="none" stroke="#a99f91" stroke-width="2" stroke-dasharray="6 4"/></svg><div class="chart-labels"><span>금</span><span>토</span><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span></div>`;
}
function dashboard(s) { return modernDashboard(s, modernContext()); }
function inventory(s) { return modernInventory(s, modernContext()); }
function todayTable(s) { return `<table><thead><tr><th>메뉴</th><th>생산</th><th>판매</th><th>폐기</th></tr></thead><tbody>${s.products.map(p => `<tr><td>${esc(p.name)}</td><td>${p.produced}</td><td>${p.sold}</td><td>${todayWaste(s,p.id)}</td></tr>`).join('')}</tbody></table>`; }
function orders(s) { return modernOrders(s, modernContext()); }
function production(s) { return modernProduction(s, modernContext()); }
function waste(s) { return modernWaste(s, modernContext()); }
function bars(values, money=false) { const max=Math.max(...values.map(x=>x.value),1);return `<div class="bars">${values.map(v=>`<div><strong>${money?won(v.value):num(v.value)+'개'}</strong><i style="height:${Math.max(v.value/max*140,3)}px"></i><span>${esc(v.label)}</span></div>`).join('')}</div>`; }
function wasteEntry(s, mobile=false) {
  const form=`<form id="waste-form"><div class="section-head"><h2>메뉴별 폐기 입력</h2><span>2026.10.29 (목)</span></div><p>오늘 생산·판매 기록을 기준으로 폐기 수량과 사유를 입력하세요.</p><div class="table-scroll"><table><thead><tr><th>메뉴</th><th>생산</th><th>판매</th><th>폐기 수량</th><th>폐기 사유</th><th>폐기 비용</th></tr></thead><tbody>${s.products.map(p=>`<tr><td><strong>${esc(p.name)}</strong></td><td>${p.produced}개</td><td>${p.sold}개</td><td><input class="qty" name="qty-${p.id}" type="number" min="0" max="${p.produced-p.sold}" step="1" value="${todayWaste(s,p.id)}" data-cost="${p.materialCost}" aria-label="${esc(p.name)} 폐기 수량" required></td><td><select name="reason-${p.id}" aria-label="${esc(p.name)} 폐기 사유">${options(reasonOptions,s.waste.find(w=>w.date===DEMO_DATE&&w.productId===p.id)?.reason)}</select></td><td data-row-cost>${won(todayWaste(s,p.id)*p.materialCost)}</td></tr>`).join('')}</tbody></table></div><div class="note">같은 날짜의 마감 기록을 수정해 저장합니다. 이미 생산에 사용한 원재료를 다시 차감하지 않습니다.</div><div class="form-footer"><strong>오늘 폐기 비용 <span data-total-cost>${won(s.waste.filter(w=>w.date===DEMO_DATE).reduce((n,w)=>n+w.quantity*w.unitCost,0))}</span></strong><button class="primary" type="submit">폐기 기록 저장</button></div><p class="form-error" role="alert"></p></form>`;
  return mobile?`<div class="mobile-shell"><div class="mobile-brand">발주노트 · 뚜래빵 베이커리 본점</div><h2>마감 폐기 기록</h2>${form}</div>`:`<section class="card">${form}</section>`;
}
function wasteList(s) {
  const rows=s.waste.filter(w=>wasteFilter==='all'||w.productId===wasteFilter);
  return `<section class="card"><div class="section-head"><h2>폐기 내역 <small>10.23 ~ 10.29</small></h2><div><select id="waste-filter" aria-label="폐기 메뉴 필터"><option value="all">전체 메뉴</option>${s.products.map(p=>`<option value="${p.id}" ${wasteFilter===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select>${link('+ 폐기 기록','wasteEntry')}</div></div><table><thead><tr><th>날짜</th><th>메뉴</th><th>수량</th><th>폐기 사유</th><th>폐기 비용</th><th>기록 상세</th></tr></thead><tbody>${rows.map(w=>`<tr data-search="${esc(productById(w.productId).name)}"><td>${esc(w.date.slice(5).replace('-','.'))}</td><td>${button(esc(productById(w.productId).name)+' ›','waste-product',w.productId,'row-link')}</td><td>${w.quantity}개</td><td>${esc(w.reason)}</td><td>${won(w.quantity*w.unitCost)}</td><td>${button('상세·수정 ›','edit-waste',w.id,'row-link')}</td></tr>`).join('')}</tbody></table></section>`;
}
let wasteProduct='muffin';
function wasteDetail(s) {
  const p=productById(wasteProduct), records=s.waste.filter(w=>w.productId===p.id);
  return `<div class="stats four">${stat('메뉴',esc(p.name))}${stat('판매 수량',weeklySalesFor(s,p.id)+'개')}${stat('폐기 수량',totalWaste(s,p.id)+'개')}${stat('폐기 비용',won(wasteCost(s,p.id)))}</div><section class="card"><h2>${esc(p.name)} 일별 폐기</h2>${bars(['23','24','25','26','27','28','29'].map(d=>({label:'10.'+d,value:records.filter(w=>w.date==='2026-10-'+d).reduce((n,w)=>n+w.quantity,0)})))}</section><div class="two-col"><section class="card"><h2>폐기 사유</h2>${reasonOptions.map(r=>`<div class="summary-row"><span>${r}</span><strong>${records.filter(w=>w.reason===r).reduce((n,w)=>n+w.quantity,0)}개</strong></div>`).join('')}</section><section class="card"><h2>금요일에 반복해서 남아요</h2><p>최근 3주 금요일 기록을 비교해 생산 수량을 정하세요.</p>${link('금요일 폐기 패턴 보기','pattern')}${link('다음 생산량 조정','plan')}</section></div>${wasteList({...s,waste:records})}`;
}
function pattern() { return `<div class="stats three">${stat('금요일 평균 폐기','6개','최근 3주 예시 기록')}${stat('폐기 비용',won(36000),'금요일 3주 합계')}${stat('가장 많은 사유','당일 미판매')}</div><section class="card"><h2>최근 3주 금요일 폐기 · 블루베리머핀</h2>${bars([{label:'10.09 금',value:7},{label:'10.16 금',value:5},{label:'10.23 금',value:6}])}<table><thead><tr><th>날짜</th><th>생산</th><th>판매</th><th>폐기</th><th>폐기 비용</th></tr></thead><tbody>${[[9,26,19,7],[16,24,19,5],[23,24,18,6]].map(([day,a,b,c])=>`<tr><td>10.${day} 금</td><td>${a}개</td><td>${b}개</td><td>${c}개</td><td>${won(c*2000)}</td></tr>`).join('')}</tbody></table>${link('생산 분석 보기','production')}${link('다음 생산량 조정','plan')}</section>`; }
function compare(s) { return `<div class="tabs">${link('주간 비용 비교','compare')}${link('생산량 조정 결과','results')}</div><div class="stats three">${stat('지난주 폐기 비용',won(62000))}${stat('이번 주 폐기 비용',won(wasteCost(s)))}${stat('전주 대비',won(wasteCost(s)-62000))}</div><section class="card"><h2>메뉴별 비용 변화</h2><table><thead><tr><th>메뉴</th><th>지난주</th><th>이번 주</th><th>증감</th></tr></thead><tbody>${s.products.map(p=>`<tr><td>${button(esc(p.name),'waste-product',p.id,'row-link')}</td><td>${won(previousCosts[p.id])}</td><td>${won(wasteCost(s,p.id))}</td><td>${won(wasteCost(s,p.id)-previousCosts[p.id])}</td></tr>`).join('')}</tbody></table></section>`; }
function planPage(s) { const plan=s.plans.find(p=>p.productId==='muffin'&&p.date==='2026-10-30');return `<div class="main-grid"><section class="card"><h2>블루베리머핀 생산 계획</h2><p>최근 금요일 기록을 보고 다음 생산 수량을 정하세요.</p><form id="plan-form"><label>메뉴<input value="블루베리머핀" readonly></label><label>생산일<input type="date" name="date" value="2026-10-30" required></label><label>생산 계획 수량<input type="number" name="quantity" value="${plan?.quantity??20}" min="1" step="1" required></label><div class="note">지난 금요일 생산 24개 → 다음 금요일 계획 <span>${plan?.quantity??20}</span>개</div><button class="primary" type="submit">생산 계획 저장</button><p class="form-error" role="alert"></p></form>${plan?badge('생산 계획 저장 완료','success'):''}</section><section class="card"><h2>최근 금요일 판매·폐기</h2>${bars([{label:'10.09',value:7},{label:'10.16',value:5},{label:'10.23',value:6}])}<p>판매 18–19개 · 평균 폐기 6개</p>${link('금요일 폐기 패턴 다시 보기','pattern')}${link('생산량 조정 결과','results')}</section></div>`; }
function resultsPage(s) { return `<div class="note">아래 조정 전후 결과는 피그마의 시연용 예시입니다. 계획을 저장했다고 판매 실적이 자동으로 생기지는 않습니다.</div><div class="stats three">${stat('폐기 수량','6개 → 1개','5개 감소')}${stat('폐기 비용','₩12,000 → ₩2,000','₩10,000 감소')}${stat('품절 여부','미발생 → 미발생')}</div><section class="card"><h2>금요일 마감 기록 비교 · 블루베리머핀</h2><table><thead><tr><th>날짜</th><th>생산</th><th>판매</th><th>폐기</th><th>폐기 비용</th></tr></thead><tbody><tr><td>조정 전 · 10.23</td><td>24개</td><td>18개</td><td>6개</td><td>₩12,000</td></tr><tr><td>조정 후 · 10.30 (예시)</td><td>20개</td><td>19개</td><td>1개</td><td>₩2,000</td></tr></tbody></table>${link('저장한 생산 계획 보기','plan')}${link('주간 폐기 비용 비교','compare')}</section>`; }
function newOrder(s) { return modernNewOrder(s, modernContext()); }
let calendarDay=29, calendarMonth=10, draftSupplier='B식자재몰', draftExtra=false;
const orderDraft={};
function modernContext() { return {orderState,isExpiring,empty,inventoryFilter,orderFilter,period,selected,calendarDay,calendarMonth,draftSupplier,draftExtra,orderDraft}; }
function render() {
 const s=store.getState();
 const section=page.startsWith('waste')||['pattern','compare','plan','results'].includes(page)?'waste':page==='newOrder'?'orders':page;
 const views={dashboard,inventory,orders,production,waste,wasteEntry,wasteList,wasteDetail,pattern,compare,plan:planPage,results:resultsPage,newOrder,mobile:state=>modernMobile(state,modernContext())};
 const body=views[page]?views[page](s):modernAux(page,s,modernContext());
 app.innerHTML=modernShell({page,section,state:s,body,names:pageNames,selectedCount:selected.size});
 const select=document.querySelector('#period');if(select)select.value=period;
}

function ingredientModal(id) {
 const i=itemById(id);openModal(esc(i.name),modernIngredientDetail(store.getState(),id),false,'drawer');
}

function stockModal(id) {
  const i=itemById(id);
  openModal(`${esc(i.name)} 재고 실사`, `<p>실제로 남아 있는 수량을 입력하세요.</p><form id="stock-form" data-id="${esc(id)}"><label>현재 수량 (${esc(i.unit)})<input name="stock" type="number" min="0" step="0.001" value="${i.stock}" required></label><div class="dialog-actions">${button('취소','close')}<button class="primary" type="submit">재고 수량 저장</button></div><p class="form-error" role="alert"></p></form>`);
}
function addIngredientModal() {
  openModal('식자재 추가', `<form id="ingredient-form"><label>식자재 이름<input name="name" maxlength="40" required placeholder="예: 박력분"></label><div class="two-col"><label>현재 재고<input name="stock" type="number" min="0" step="0.001" value="0" required></label><label>최소 재고<input name="minimum" type="number" min="0" step="0.001" value="2" required></label></div><label>단위<select name="unit">${options(['kg','L','판','개'])}</select></label><label>거래처<input name="supplier" maxlength="40" value="B식자재몰" required></label><label>유통기한<input type="date" name="expires" value="2026-11-20" required></label><div class="dialog-actions">${button('취소','close')}<button class="primary" type="submit">식자재 저장</button></div><p class="form-error" role="alert"></p></form>`);
}
function bulkOrderModal(ids=[...selected]) {
  if(!ids.length)throw new Error('발주할 품목을 먼저 체크해주세요.');
  const s=store.getState(), items=s.ingredients.filter(i=>ids.includes(i.id));
  openModal('선택 품목 발주', `<p>${items.length}개 품목 · 거래처별 주문을 확인하세요.</p>${items.map(i=>`<section class="order-card"><div class="section-head"><strong>${esc(i.supplier)}</strong>${button('거래처 변경','change-supplier',i.id)}</div><label>${esc(i.name)} 주문 수량 (${esc(i.unit)})<input type="number" data-order-qty="${esc(i.id)}" min="0.001" step="0.001" value="${orderQuantities[i.id]??({butter:5,flour:20,blueberry:2})[i.id]??3}"></label><div class="dialog-actions">${button('전화 발주','channel-phone',i.id)}${button('문자 발주','channel-sms',i.id)}${button('온라인 발주','channel-web',i.id)}</div></section>`).join('')}<p class="muted">입력 수량을 확인한 뒤 품목별 발주 방식을 선택하세요.</p>`,true);
}
let orderQuantities={};
function captureOrderQuantities(){modal.querySelectorAll('[data-order-qty]').forEach(input=>orderQuantities[input.dataset.orderQty]=Number(input.value));}
function channelModal(id,type){
 if(type==='문자'){smsPreview(itemById(id).supplier,[id]);return;}
 channelIds=[id];channel=type;
 const i=itemById(id),amount=orderQuantities[id]??3;
 const content=type==='전화'?`${renderPhoneQrCard(i.supplier)}<h3>주문 체크리스트</h3>${['품목과 주문 수량 확인','납품일 확인','담당자에게 주문 내용 확인'].map((t,index)=>`<label class="check"><input type="checkbox" name="check-${index}" required>${t}</label>`).join('')}`:`<div class="note purple"><strong>${esc(i.name)}</strong> · 쿠팡 상품 찾기</div><p>주문 수량 ${num(amount)}${esc(i.unit)}</p><a class="product-preview-link" href="${esc(coupangProductUrl(i))}" target="_blank" rel="noopener noreferrer">상품 페이지 미리보기 <span aria-hidden="true">↗</span></a><p>쿠팡의 해당 품목 검색 결과를 새 탭에서 엽니다.</p>`;
 openModal(type+' 발주',`<form id="channel-form"><p><strong>${esc(i.name)} ${num(amount)}${esc(i.unit)}</strong></p>${content}<p>${type==='전화'?'통화 후 아래 확인 항목을 체크해 발주 내역을 등록하세요.':'쿠팡에서 주문을 마친 뒤 완료를 확인해 발주 내역을 등록하세요.'}</p><div class="dialog-actions">${button('취소','close')}<button type="submit" class="primary">${type==='전화'?'전화 주문 확인':'온라인 주문 완료 확인'}</button></div><p class="form-error" role="alert"></p></form>`);
}
function receiveModal() {
  const s=store.getState(), pending=s.orders.filter(o=>o.status==='pending');
  openModal('입고 확인', pending.length?`<form id="receive-form"><p>받은 물건의 품목과 수량을 확인한 뒤 체크하세요.</p><table><thead><tr><th>확인</th><th>식자재</th><th>입고 수량</th><th>거래처</th></tr></thead><tbody>${pending.map(o=>{const i=itemById(o.ingredientId);return `<tr><td><input type="checkbox" name="order" value="${esc(o.id)}" aria-label="${esc(i.name)} 입고 확인"></td><td>${esc(i.name)}</td><td>${o.quantity}${esc(i.unit)}</td><td>${esc(i.supplier)}</td></tr>`;}).join('')}</tbody></table><div class="dialog-actions">${button('취소','close')}<button class="primary" type="submit">선택 품목 입고 완료</button></div><p class="form-error" role="alert"></p></form>`:`${empty('입고 대기 중인 발주가 없습니다.')}<p>발주 관리에서 품목을 주문한 뒤 입고를 확인하세요.</p>${link('발주 관리로 이동','orders')}`,true);
}
function productModal(id) {
 const p=productById(id);openModal(esc(p.name),modernProductDetail(store.getState(),id),false,'drawer');
}

function planModal(id) {
 const p=productById(id);openModal(esc(p.name)+' 생산량 조정',modernPlanModal(store.getState(),id),true);
}

function closingModal() {
  const s=store.getState();
  openModal('오늘 마감 잔량 입력', `<form id="closing-form"><p>시연에서는 마감 직전 남은 제품을 전부 폐기하는 상황으로 저장합니다.</p><table><thead><tr><th>메뉴</th><th>오늘 생산</th><th>마감 잔량</th></tr></thead><tbody>${s.products.map(p=>`<tr><td>${esc(p.name)}</td><td>${p.produced}개</td><td><input class="qty" name="${p.id}" type="number" min="0" max="${p.produced}" step="1" value="${p.produced-p.sold}" required></td></tr>`).join('')}</tbody></table><div class="note">생산 − 마감 직전 잔량 = 판매. 잔량 전부를 당일 폐기로 기록합니다. 이월·증정은 이 시연 범위에 포함하지 않습니다.</div><div class="dialog-actions">${button('취소','close')}<button class="primary" type="submit">저장하고 마감</button></div><p class="form-error" role="alert"></p></form>`,true);
}
function uploadModal() {
  openModal('POS 매출 파일 업로드', `<p>시연용 CSV 형식: <strong>메뉴,판매수량</strong> (오늘 판매 수량)</p><label class="upload-box">CSV 파일 선택<input id="pos-file" type="file" accept=".csv,text/csv"></label><p>UTF-8 CSV · 최대 10MB. 원본 파일은 서버로 전송하지 않습니다.</p><a class="text-link" href="/sample-sales.csv" download>예시 CSV 다운로드</a><div class="dialog-actions">${button('예시 파일로 메뉴 확인','sample-upload','','primary')}</div><p class="form-error" role="alert"></p>`,true);
}
function matchModal() {
  const products=store.getState().products;
  openModal('POS 메뉴 매칭 확인', `<p>${esc(uploadedName)} · 상품명을 매장 메뉴와 연결하세요.</p><form id="match-form"><table><thead><tr><th>POS 상품명</th><th>판매 수량</th><th>연결할 매장 메뉴</th></tr></thead><tbody>${uploadedRows.map((r,index)=>`<tr><td>${esc(r.name)}</td><td>${num(r.quantity)}개</td><td><select name="match-${index}"><option value="">분석 제외</option>${products.map(p=>`<option value="${p.id}" ${r.name.includes(p.name)?'selected':''}>${esc(p.name)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table><p>반영하면 오늘 판매 수량을 교체합니다. 같은 메뉴가 여러 줄이면 합산합니다.</p><div class="dialog-actions">${button('이전 단계','upload')}<button class="primary" type="submit">판매 내역 반영</button></div><p class="form-error" role="alert"></p></form>`,true);
}
function editWasteModal(id) {
  const w=store.getState().waste.find(w=>w.id===id),p=productById(w.productId);
  openModal('폐기 기록 상세·수정', `<h3>${esc(p.name)}</h3><p>${esc(w.date)} · 개당 재료비 ${won(w.unitCost)}</p><form id="edit-waste-form" data-id="${esc(id)}"><label>폐기 수량<input type="number" name="quantity" value="${w.quantity}" min="1" step="1" required></label><label>폐기 사유<select name="reason">${options(reasonOptions,w.reason)}</select></label><div class="dialog-actions">${button('취소','close')}<button class="primary" type="submit">수정 내용 저장</button></div><p class="form-error" role="alert"></p></form>`);
}
function nextPlanModal() {
 const plan=store.getState().plans.find(p=>p.productId==='muffin'&&p.date==='2026-10-30');
 openModal('다음 금요일 생산량 조정',`<p>폐기가 반복되는 금요일은 블루베리머핀 생산량을 조정해 손실을 줄입니다.</p><div class="stats two">${stat('지난 금요일 생산','24개','18개 판매 · 6개 폐기')}${stat('추천 다음 금요일 생산','20개','최근 금요일 판매 기록 참고')}</div><form id="plan-form"><input type="hidden" name="date" value="2026-10-30"><label>10월 30일 (금) 블루베리머핀 확정 생산량<input type="number" name="quantity" min="1" step="1" value="${plan?.quantity??20}" required></label><div class="dialog-actions">${button('취소','close')}<button type="submit" class="primary">생산량 계획 저장</button></div><p class="form-error" role="alert"></p></form>`);
}
let smsScope=null;
function smsPreview(supplier='B식자재몰',scope=null) {
 smsScope=scope;
 const data=store.getState(),need=data.ingredients.filter(i=>scope?scope.includes(i.id):orderState(data,i)==='need');
 const groups=[...new Set(['B식자재몰','A유제품','C포장재상사',supplier,...need.map(i=>i.supplier)])];
 channelIds=need.filter(i=>i.supplier===supplier).map(i=>i.id);channel='문자';
 channelIds.forEach(id=>{orderQuantities[id]??=({butter:5,flour:20,blueberry:2})[id]??3;});
 const message='[발주 요청] 뚜래빵 베이커리 본점입니다.\n내일 오전 배송으로 아래 품목 발주 부탁드립니다.\n\n'+channelIds.map(id=>{const i=itemById(id);return '· '+i.name+' '+orderQuantities[id]+i.unit;}).join('\n')+'\n\n납품 가능일 회신 부탁드립니다. 감사합니다.';
 openModal('문자 발주 미리보기',`<p>부족한 품목과 수량이 채워졌습니다. 확인 후 발송 완료로 체크하세요.</p><div class="sms-tabs">${groups.map(name=>button(name+' · '+need.filter(i=>i.supplier===name).length+'건','sms-supplier',name,name===supplier?'primary':'soft')).join('')}</div><div class="note">받는 거래처　<strong>${esc(supplier)} 담당자</strong>　${badge('예시 연락처','purple')}</div><form id="channel-form"><label>발송 문자 내용 (직접 수정 가능)<textarea class="sms-text" name="message" rows="7" required>${esc(message)}</textarea></label>${button('문구 복사','copy-message','','soft')}<div class="note purple">${badge('반자동 발주','purple')} 발송 완료로 체크하면 입고 대기 상태로 기록합니다. 실제 문자는 전송하지 않습니다.</div><div class="dialog-actions">${button('취소','close')}<button type="submit" class="primary" ${channelIds.length?'':'disabled'}>발송 완료로 체크</button></div><p class="form-error" role="alert"></p></form>`);
}
function recalculateOrder() {
 const inputs=[...document.querySelectorAll('#new-order-form [name^="item-"]')];let total=0;
 const lines=inputs.map(input=>{
  const id=input.name.slice(5),i=itemById(id),units=Number(input.value),sum=units*Number(input.dataset.price);orderDraft[id]=units;total+=sum;
  input.closest('tr').querySelector('[data-order-row-total]').textContent=won(sum);
  return `<div class="summary-row"><span>${esc(i.name)} · ${num(units*Number(input.dataset.pack))}${esc(i.unit)}</span><strong>${won(sum)}</strong></div>`;
 }).join('');
 const arrival=document.querySelector('[data-order-arrival]');const dateInput=document.querySelector('#new-order-form [name="date"]');if(arrival&&dateInput)arrival.textContent=dateInput.value;
 const target=document.querySelector('#order-grand-total');if(target)target.textContent=won(total);
 const summary=document.querySelector('#order-summary-lines');if(summary)summary.innerHTML=lines;
}
function recalculateMobile() {
 let qty=0,cost=0;document.querySelectorAll('[data-mobile-cost]').forEach(input=>{qty+=Number(input.value);cost+=Number(input.value)*Number(input.dataset.mobileCost);});
 const summary=document.querySelector('[data-mobile-total]');if(summary)summary.textContent=qty+'개 · '+won(cost);
}
document.addEventListener('click',async event=>{
 const target=event.target.closest('[data-action]');if(!target)return;const action=target.dataset.action,id=target.dataset.id;
 try{
  if(action==='order-low'){const data=store.getState();selected=new Set(data.ingredients.filter(i=>orderState(data,i)==='need').map(i=>i.id));go('orders');bulkOrderModal();}
  else if(action==='sms-preview')smsPreview();
  else if(action==='sms-supplier')smsPreview(id,smsScope);
  else if(action==='copy-message'){
   const text=modal.querySelector('textarea[name="message"]')?.value??'';
   try{await navigator.clipboard.writeText(text);notify('발주 문구를 복사했습니다.');}catch{modal.querySelector('textarea')?.select();notify('문구를 선택했습니다. Ctrl+C로 복사해주세요.');}
  }
  else if(action==='next-plan')nextPlanModal();
  else if(action==='notifications')openModal('오늘 알림',`<div class="note">${badge('유통기한 임박','warning')} 생크림 3L · 10월 31일까지</div><div class="note">${badge('발주 필요','danger')} 버터 · 강력분 · 블루베리</div>${link('재고 확인하기','inventory')}`);
  else if(action==='new-order-add'){if(draftSupplier==='B식자재몰'){draftExtra=true;render();recalculateOrder();}else notify('현재 거래처의 취급 품목이 모두 표시되어 있습니다.');}
  else if(action==='step-order'||action==='step-order-plus'){
   const input=document.querySelector(`[name="item-${id}"]`);input.value=Math.max(0,Number(input.value)+(action==='step-order-plus'?1:-1));recalculateOrder();
  }
  else if(action==='step-waste'||action==='step-waste-plus'){
   const input=document.querySelector(`[name="qty-${id}"]`),p=productById(id);input.value=Math.max(0,Math.min(p.produced-p.sold,Number(input.value)+(action==='step-waste-plus'?1:-1)));recalculateMobile();
  }
  else if(action==='calendar-day'){calendarDay=Number(id);render();}
  else if(action==='calendar-prev'||action==='calendar-next'){calendarMonth=Math.max(1,Math.min(12,calendarMonth+(action==='calendar-next'?1:-1)));calendarDay=1;render();}
 }catch(error){notify(error.message);}
});
document.addEventListener('change',event=>{if(event.target.id==='new-order-supplier'){draftSupplier=event.target.value;draftExtra=false;render();recalculateOrder();}});
document.addEventListener('input',event=>{
 if(event.target.matches('#new-order-form [name^="item-"], #new-order-form [name="date"]'))recalculateOrder();
 if(event.target.matches('[data-mobile-cost]'))recalculateMobile();
 if(event.target.closest('#weekly-plan-form')){const total=[...modal.querySelectorAll('#weekly-plan-form input[type="number"]')].reduce((a,i)=>a+Number(i.value),0);const el=modal.querySelector('[data-plan-total]');if(el)el.textContent=total+'개';}
});
document.addEventListener('submit',event=>{
 const form=event.target;if(!['mobile-waste-form','recurring-form'].includes(form.id))return;event.preventDefault();const fd=new FormData(form);
 try{
  if(form.id==='mobile-waste-form'){store.saveWasteBatch(store.getState().products.map(p=>({productId:p.id,quantity:Number(fd.get('qty-'+p.id)),reason:String(fd.get('reason'))})));notify('마감 폐기 기록을 저장했습니다.');render();}
  else{store.scheduleOrder(fd.get('ingredientId'),Number(fd.get('quantity')),fd.get('date'));notify('발주 예정 품목을 저장했습니다.');render();}
 }catch(error){form.querySelector('.form-error').textContent=error.message;}
});

document.addEventListener('click', event=>{
  const target=event.target.closest('[data-page],[data-action]');if(!target)return;
  if(target.dataset.page){go(target.dataset.page);return;}
  const action=target.dataset.action,id=target.dataset.id;
  try {
    if(action==='close')modal.close();
    else if(action==='ingredient')ingredientModal(id);
    else if(action==='stock')stockModal(id);
    else if(action==='add-ingredient')addIngredientModal();
    else if(action==='inventory-filter'){inventoryFilter=id;render();}
    else if(action==='order-filter'){orderFilter=id;render();}
    else if(action==='single-order'){selected=new Set([id]);bulkOrderModal();}
    else if(action==='bulk-order')bulkOrderModal();
    else if(action==='change-supplier'){
      captureOrderQuantities();const i=itemById(id);
      openModal('거래처 변경',`<form id="supplier-form" data-id="${esc(id)}"><h3>${esc(i.name)}</h3><label>거래처<select name="supplier">${options(['A유제품','B식자재몰','C베이킹유통'],i.supplier)}</select></label><button class="primary" type="submit">거래처 변경 저장</button><p class="form-error" role="alert"></p></form>`);
    }
    else if(action.startsWith('channel-')){captureOrderQuantities();channelModal(id,{'channel-phone':'전화','channel-sms':'문자','channel-web':'온라인'}[action]);}
    else if(action==='receive')receiveModal();
    else if(action==='product')productModal(id);
    else if(action==='production-plan')planModal(id);
    else if(action==='closing')closingModal();
    else if(action==='upload')uploadModal();
    else if(action==='sample-upload'){uploadedName='sample-sales.csv';uploadedRows=store.getState().products.map(p=>({name:p.name,quantity:p.sold}));matchModal();}
    else if(action==='waste-product'){wasteProduct=id;go('wasteDetail');}
    else if(action==='edit-waste')editWasteModal(id);
    else if(action==='supplier')openModal(`${esc(id)} · 거래처 바로가기`,`<p>품목을 선택한 뒤 전화·문자·온라인 발주 화면으로 이동할 수 있습니다.</p><p>실제 거래처에 접속하지 않는 시연 화면입니다.</p>${button('발주 관리로 이동','goto-orders','','primary')}`);
    else if(action==='goto-orders')go('orders');
    else if(action==='reset')openModal('시연 초기화','<p>발주·입고·폐기·생산 계획·업로드 기록을 처음 예시 데이터로 되돌립니다.</p><div class="dialog-actions">'+button('취소','close')+button('처음 데이터로 복원','confirm-reset','','primary')+'</div>');
    else if(action==='confirm-reset'){orderQuantities={};uploadedRows=[];uploadedName='';smsScope=null;wasteProduct='muffin';wasteFilter='all';calendarDay=29;calendarMonth=10;draftSupplier='B식자재몰';draftExtra=false;for(const k in orderDraft)delete orderDraft[k];store.reset();selected.clear();inventoryFilter='all';orderFilter='all';period='week';go('dashboard');notify('처음 예시 데이터로 복원했습니다.');}
  }catch(error){notify(error.message);}
});
document.addEventListener('change',async event=>{
  const input=event.target;
  try {
    if(input.matches('[data-select]')){input.checked?selected.add(input.dataset.select):selected.delete(input.dataset.select);render();}
    else if(input.matches('[data-select-all]')){document.querySelectorAll('[data-select]').forEach(c=>{if(input.checked)selected.add(c.dataset.select);else selected.delete(c.dataset.select);});render();}
    else if(input.id==='period'){period=input.value;render();}
    else if(input.id==='waste-filter'){wasteFilter=input.value;render();}
    else if(input.id==='pos-file'){
      const file=input.files[0];if(!file)return;
      if(!file.name.toLowerCase().endsWith('.csv')||file.size>10*1024*1024)throw new Error('10MB 이하의 CSV 파일을 선택해주세요.');
      const rows=parseCsv(await file.text()),[header,...records]=rows;
      const nameIndex=header.indexOf('메뉴'),qtyIndex=header.indexOf('판매수량');
      if(nameIndex<0||qtyIndex<0)throw new Error('머리글에 메뉴,판매수량이 필요합니다. 예시 CSV를 참고해주세요.');
      uploadedRows=records.map(r=>({name:r[nameIndex],quantity:Number(r[qtyIndex])}));
      if(uploadedRows.some(r=>!r.name||!Number.isInteger(r.quantity)||r.quantity<0))throw new Error('상품명과 판매 수량을 확인해주세요.');
      uploadedName=file.name;matchModal();
    }
  }catch(error){const errorBox=modal.querySelector('.form-error');if(errorBox)errorBox.textContent=error.message;else notify(error.message);}
});
document.addEventListener('input',event=>{
  if(event.target.id==='search'){
    const term=event.target.value.trim().toLowerCase();document.querySelectorAll('[data-search]').forEach(row=>row.hidden=!row.dataset.search.toLowerCase().includes(term));
  }
  if(event.target.matches('[data-cost]')){
    let total=0;document.querySelectorAll('[data-cost]').forEach(input=>{const cost=Number(input.value)*Number(input.dataset.cost);input.closest('tr').querySelector('[data-row-cost]').textContent=won(cost);total+=cost;});document.querySelector('[data-total-cost]').textContent=won(total);
  }
});
document.addEventListener('submit',event=>{
  event.preventDefault();const form=event.target,fd=new FormData(form),s=store.getState();
  try {
    let nextPage=null,message='저장했습니다.';
    if(form.id==='stock-form')store.updateStock(form.dataset.id,Number(fd.get('stock')));
    else if(form.id==='ingredient-form')store.addIngredient({name:fd.get('name'),stock:Number(fd.get('stock')),minimum:Number(fd.get('minimum')),unit:fd.get('unit'),supplier:fd.get('supplier'),expires:fd.get('expires')});
    else if(form.id==='supplier-form'){store.updateSupplier(form.dataset.id,fd.get('supplier'));bulkOrderModal([...selected]);notify('거래처를 변경했습니다.');return;}
    else if(form.id==='channel-form'){
      store.placeOrders(channelIds.map(id=>({ingredientId:id,quantity:orderQuantities[id]??3})),channel);channelIds.forEach(id=>selected.delete(id));
      modal.close();render();openModal('발주 완료',`<p>${esc(channel)} 발주를 시연용으로 기록했습니다.</p><p>재고는 실제 입고 확인 후 증가합니다.</p>${button('다른 선택 품목 계속 발주','bulk-order','','soft')}${link('입고 확인하러 가기','inventory')}`);return;
    }
    else if(form.id==='receive-form'){
      const ids=fd.getAll('order');store.receiveOrders(ids);modal.close();render();openModal('입고 완료',`<p>${ids.length}개 품목의 재고에 입고 수량을 반영했습니다.</p>${button('재고 확인','close','','primary')}`);return;
    }
    else if(form.id==='new-order-form'){
 const rows=[...form.querySelectorAll('[name^="item-"]')].map(input=>({ingredientId:input.name.slice(5),quantity:Number(input.value)*Number(input.dataset.pack)})).filter(row=>row.quantity>0);
 if(!rows.length)throw new Error('한 개 이상의 품목 수량을 입력해주세요.');
 store.placeOrders(rows,'온라인',{memo:String(fd.get('memo')??''),date:String(fd.get('date')??DEMO_DATE)});nextPage='orders';
} 
    else if(form.id==='waste-form'){store.saveWasteBatch(s.products.map(p=>({productId:p.id,quantity:Number(fd.get('qty-'+p.id)),reason:fd.get('reason-'+p.id)})));nextPage='wasteList';message='폐기 기록이 저장됐어요.';}
    else if(form.id==='edit-waste-form')store.editWaste(form.dataset.id,Number(fd.get('quantity')),fd.get('reason'));
    else if(form.id==='plan-form'){store.savePlan('muffin',Number(fd.get('quantity')),fd.get('date'));message='생산 계획을 저장했습니다. 대시보드에서도 확인할 수 있습니다.';}
    else if(form.id==='weekly-plan-form'){
      const rows=[...fd.entries()].map(([date,value])=>({productId:form.dataset.id,quantity:Number(value),date}));
      store.savePlans(rows);message='요일별 생산 계획을 저장했습니다.';
    }
    else if(form.id==='closing-form'){store.saveClosing(s.products.map(p=>({productId:p.id,remaining:Number(fd.get(p.id))})));message='마감 잔량과 당일 폐기를 저장했습니다.';}
    else if(form.id==='match-form'){
      const grouped=new Map();uploadedRows.forEach((row,i)=>{const id=fd.get('match-'+i);if(id)grouped.set(id,(grouped.get(id)??0)+row.quantity);});
      if(!grouped.size)throw new Error('반영할 메뉴를 하나 이상 연결해주세요.');
      store.importSales([...grouped].map(([productId,quantity])=>({productId,quantity})),uploadedName);message='메뉴 매칭과 오늘 판매 내역을 반영했습니다.';
    }
    else return;
    modal.close();if(nextPage)go(nextPage);else render();notify(message);
  }catch(error){const box=form.querySelector('.form-error');if(box)box.textContent=error.message;else notify(error.message);}
});
window.addEventListener('hashchange',()=>{const target=location.hash.slice(1);if(pageNames[target]&&target!==page){page=target;modal.close();render();}});
modal.addEventListener('click',event=>{if(event.target===modal){const rect=modal.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)modal.close();}});
render();if(store.recovery)notify(store.recovery);
