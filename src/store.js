import { cloneInitialData, STORAGE_KEY, DEMO_DATE } from './data.js';

const finite = (value, positive = false) => typeof value === 'number' && Number.isFinite(value) && (positive ? value > 0 : value >= 0);
const round = value => Math.round(value * 1000) / 1000;
const uid = () => crypto.randomUUID();
const requireNumber = (value, positive = false) => {
  if (!finite(value, positive)) throw new Error(positive ? '0보다 큰 수량을 입력해주세요.' : '0 이상의 수량을 입력해주세요.');
};
function validateState(s) {
  if (s?.version !== 1 || !Array.isArray(s.ingredients) || !s.ingredients.length || !Array.isArray(s.products) || !s.products.length || !Array.isArray(s.orders) || !Array.isArray(s.waste)) return false;
  const string = x => typeof x === 'string' && x.length > 0;
  const ingredients = new Set(s.ingredients.map(x => x.id));
  const products = new Set(s.products.map(x => x.id));
  return ingredients.size === s.ingredients.length && products.size === s.products.length &&
    s.ingredients.every(x => string(x.id) && string(x.name) && string(x.unit) && string(x.supplier) && string(x.expires) && typeof x.usage === 'string' && finite(x.stock) && finite(x.minimum)) &&
    s.products.every(x => string(x.id) && string(x.name) && Number.isInteger(x.produced) && finite(x.produced) && typeof x.salesRecorded === 'boolean' && Number.isInteger(x.sold) && finite(x.sold) && x.sold <= x.produced && finite(x.price) && finite(x.materialCost)) &&
    Array.isArray(s.plans) && s.plans.every(p => products.has(p.productId) && Number.isInteger(p.quantity) && finite(p.quantity, true) && /^\d{4}-\d{2}-\d{2}$/.test(p.date)) && Array.isArray(s.posImports) &&
    s.orders.every(x => string(x.id) && ingredients.has(x.ingredientId) && finite(x.quantity, true) && ['pending', 'scheduled', 'received'].includes(x.status) && string(x.date)) &&
    new Set(s.orders.map(x => x.id)).size === s.orders.length &&
    s.waste.every(x => string(x.id) && products.has(x.productId) && Number.isInteger(x.quantity) && finite(x.quantity, true) && finite(x.unitCost) && string(x.reason) && string(x.date)) &&
    s.products.every(p => s.waste.filter(w => w.productId === p.id && w.date === DEMO_DATE).reduce((n, w) => n + w.quantity, 0) <= p.produced - p.sold);
}
export function createStore(storage) {
  let state = cloneInitialData();
  let recovery = '';
  try {
    const saved = storage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Older demos prefilled today's sales. Keep user-entered imports/closings,
      // but migrate untouched sample sales to an explicit unrecorded state.
      if (Array.isArray(parsed?.products)) {
        const recorded = Boolean(parsed.closing || parsed.posImports?.length);
        for (const p of parsed.products) {
          if (p.salesRecorded === undefined) {
            p.salesRecorded = recorded;
            if (!recorded) p.sold = 0;
          }
        }
      }
      if (!validateState(parsed)) throw new Error('invalid data');
      state = parsed;
    }
  } catch {
    recovery = '저장 데이터를 읽을 수 없어 초기 예시 데이터를 불러왔습니다.';
  }
  const commit = candidate => {
    if (!validateState(candidate)) throw new Error('데이터를 저장할 수 없습니다. 입력값을 확인해주세요.');
    // 저장 실패 시 화면과 저장 데이터가 어긋나지 않게 변경을 취소합니다.
    try { storage.setItem(STORAGE_KEY, JSON.stringify(candidate)); }
    catch { throw new Error('브라우저에 저장하지 못했습니다. 저장 공간과 브라우저 설정을 확인해주세요.'); }
    state = candidate;
  };
  return {
    get recovery() { return recovery; },
    getState: () => structuredClone(state),
    reset() { commit(cloneInitialData()); },
    updateStock(id, stock) {
      requireNumber(stock);
      const next = structuredClone(state);
      const item = next.ingredients.find(x => x.id === id);
      if (!item) throw new Error('식자재를 찾지 못했습니다.');
      item.stock = round(stock);
      next.events ??= [];
      next.events.unshift({ type: 'stock', ingredientId: id, name: item.name, unit: item.unit, before: state.ingredients.find(i => i.id === id).stock, after: item.stock, date: DEMO_DATE });
      commit(next);
    },
    addIngredient({ name, stock, minimum, unit, supplier, expires }) {
      requireNumber(stock); requireNumber(minimum);
      name = String(name).trim(); supplier = String(supplier).trim();
      if (!name || !supplier || !['kg', 'L', '판', '개'].includes(unit) || !/^\d{4}-\d{2}-\d{2}$/.test(expires)) throw new Error('식자재 정보를 모두 입력해주세요.');
      if (state.ingredients.some(x => x.name === name)) throw new Error('이미 등록된 식자재 이름입니다.');
      const next = structuredClone(state);
      next.ingredients.push({ id: uid(), name, stock: round(stock), minimum: round(minimum), unit, supplier, expires, usage: '직접 추가한 식자재' });
      commit(next);
    },
    placeOrder(ingredientId, quantity) {
      requireNumber(quantity, true);
      if (!state.ingredients.some(x => x.id === ingredientId)) throw new Error('식자재를 선택해주세요.');
      if (state.orders.some(x => x.ingredientId === ingredientId && x.status === 'pending')) throw new Error('이미 입고 대기 중인 발주가 있습니다.');
      const next = structuredClone(state);
      next.orders.unshift({ id: uid(), ingredientId, quantity: round(quantity), status: 'pending', date: DEMO_DATE });
      commit(next);
    },
    placeOrders(rows, channel, details = {}) {
      const next = structuredClone(state);
      if (!rows.length) throw new Error('발주 품목을 선택해주세요.');
      for (const row of rows) {
        requireNumber(row.quantity, true);
        if (round(row.quantity) <= 0 || !next.ingredients.some(i => i.id === row.ingredientId)) throw new Error('발주 수량은 0.001 이상이어야 합니다.');
        if (next.orders.some(o => o.ingredientId === row.ingredientId && o.status === 'pending')) throw new Error('선택한 품목 중 이미 입고 대기 중인 발주가 있습니다.');
        next.orders = next.orders.filter(o => !(o.ingredientId === row.ingredientId && o.status === 'scheduled'));
        next.orders.unshift({ id: uid(), ingredientId: row.ingredientId, quantity: round(row.quantity), status: 'pending', date: DEMO_DATE, arrivalDate: details.date || '2026-10-30', memo: String(details.memo || ''), channel });
      }
      commit(next);
    },
    scheduleOrder(ingredientId, quantity, date, channel = '문자') {
      requireNumber(quantity, true);
      if (!['전화', '문자', '온라인'].includes(channel)) throw new Error('발주 방식을 선택해주세요.');
      if (round(quantity) <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !state.ingredients.some(i => i.id === ingredientId)) throw new Error('품목과 발주 예정일·수량을 확인해주세요.');
      const next = structuredClone(state);
      if (next.orders.some(o => o.ingredientId === ingredientId && o.status === 'pending')) throw new Error('입고 대기 중인 품목은 먼저 입고를 확인해주세요.');
      next.orders = next.orders.filter(o => !(o.ingredientId === ingredientId && o.status === 'scheduled'));
      next.orders.unshift({ id: uid(), ingredientId, quantity: round(quantity), date, status: 'scheduled', channel });
      commit(next);
    },
    updateSupplier(id, name) {
      if (!['A유제품', 'B식자재몰', 'C베이킹유통'].includes(name)) throw new Error('거래처를 선택해주세요.');
      const next = structuredClone(state), item = next.ingredients.find(i => i.id === id);
      if (!item) throw new Error('식자재를 찾지 못했습니다.');
      item.supplier = name; commit(next);
    },
    receiveOrders(ids) {
      const selected = [...new Set(ids)];
      if (!selected.length) throw new Error('입고할 품목을 선택해주세요.');
      const next = structuredClone(state);
      for (const id of selected) {
        const order = next.orders.find(x => x.id === id);
        if (!order || order.status !== 'pending') throw new Error('이미 입고되었거나 존재하지 않는 발주입니다.');
        const ingredient = next.ingredients.find(x => x.id === order.ingredientId);
        ingredient.stock = round(ingredient.stock + order.quantity);
        order.status = 'received';
        order.receivedAt = DEMO_DATE;
      }
      commit(next);
    },
    registerWaste(productId, quantity, reason) {
      requireNumber(quantity, true);
      if (!Number.isInteger(quantity)) throw new Error('폐기 수량은 정수로 입력해주세요.');
      const p = state.products.find(x => x.id === productId);
      if (!p) throw new Error('메뉴를 선택해주세요.');
      const recorded = state.waste.filter(w => w.productId === productId && w.date === DEMO_DATE).reduce((n, w) => n + w.quantity, 0);
      if (quantity > p.produced - p.sold - recorded) throw new Error('남아 있는 수량보다 많이 폐기할 수 없습니다.');
      if (!String(reason).trim()) throw new Error('폐기 사유를 선택해주세요.');
      const next = structuredClone(state);
      next.waste.unshift({ id: uid(), productId, quantity, reason: String(reason).trim(), unitCost: p.materialCost, date: DEMO_DATE });
      commit(next);
    },
    saveWasteBatch(rows) {
      const next = structuredClone(state);
      next.waste = next.waste.filter(w => w.date !== DEMO_DATE);
      for (const row of rows) {
        requireNumber(row.quantity);
        const p = next.products.find(p => p.id === row.productId);
        if (!p || !Number.isInteger(row.quantity) || row.quantity > p.produced - p.sold) throw new Error('폐기 수량은 생산량에서 판매량을 뺀 범위 내 정수로 입력해주세요.');
        if (row.quantity) next.waste.unshift({ id: uid(), productId: p.id, quantity: row.quantity, unitCost: p.materialCost, reason: row.reason || '당일 미판매', date: DEMO_DATE });
      }
      commit(next);
    },
    editWaste(id, quantity, reason) {
      requireNumber(quantity, true);
      if (!Number.isInteger(quantity)) throw new Error('수량은 정수로 입력해주세요.');
      const next = structuredClone(state), w = next.waste.find(w => w.id === id);
      if (!w) throw new Error('기록을 찾을 수 없습니다.');
      w.quantity = quantity; w.reason = reason;
      commit(next);
    },
    savePlan(productId, quantity, date = '2026-10-30') {
      requireNumber(quantity, true);
      if (!Number.isInteger(quantity) || !state.products.some(p => p.id === productId)) throw new Error('올바른 생산 수량을 입력해주세요.');
      const next = structuredClone(state);
      next.plans = next.plans.filter(p => !(p.productId === productId && p.date === date));
      next.plans.push({ productId, quantity, date }); commit(next);
    },
    savePlans(rows) {
      const next = structuredClone(state);
      for (const row of rows) {
        requireNumber(row.quantity, true);
        if (!Number.isInteger(row.quantity) || !next.products.some(p=>p.id===row.productId) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw new Error('생산 계획의 날짜와 수량을 확인해주세요.');
        next.plans=next.plans.filter(p=>!(p.productId===row.productId&&p.date===row.date));next.plans.push(row);
      }
      commit(next);
    },
    saveClosing(rows) {
      const next = structuredClone(state);
      for (const row of rows) {
        const p = next.products.find(p => p.id === row.productId);
        if (!p || !Number.isInteger(row.remaining) || !finite(row.remaining) || row.remaining > p.produced) throw new Error('마감 잔량을 확인해주세요.');
        // 마감 직전 남은 수량을 전부 폐기하는 시연 시나리오입니다.
        p.sold = p.produced - row.remaining;
        p.salesRecorded = true;
        next.waste = next.waste.filter(w => !(w.date === DEMO_DATE && w.productId === p.id));
        if (row.remaining) next.waste.unshift({ id: uid(), productId: p.id, quantity: row.remaining, unitCost: p.materialCost, date: DEMO_DATE, reason: '당일 미판매' });
      }
      next.closing = DEMO_DATE; commit(next);
    },
    importSales(rows, filename) {
      const next = structuredClone(state);
      for (const row of rows) {
        const p = next.products.find(p => p.id === row.productId);
        const waste = next.waste.filter(w => w.date === DEMO_DATE && w.productId === row.productId).reduce((n,w)=>n+w.quantity,0);
        if (!p || !Number.isInteger(row.quantity) || !finite(row.quantity) || row.quantity + waste > p.produced) throw new Error('판매 수량은 오늘 생산량에서 폐기 수량을 뺀 수량 이하여야 합니다.');
        p.sold = row.quantity;
        p.salesRecorded = true;
      }
      next.posImports.unshift({ filename, date: DEMO_DATE, rows: rows.length }); commit(next);
    }
  };
}
export function isExpiring(item) {
  const days = (Date.parse(item.expires) - Date.parse(DEMO_DATE)) / 86400000;
  return days >= 0 && days <= 3;
}
