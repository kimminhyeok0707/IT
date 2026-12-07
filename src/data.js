// 실제 매장의 데이터와 주문 전송을 사용하지 않는 시연용 초기 데이터입니다.
export const DEMO_DATE = '2026-10-29';
export const STORAGE_KEY = 'balju-demo:v1';
export const initialData = {
  version: 1,
  ingredients: [
    { id: 'butter', name: '버터', stock: 1.2, minimum: 2, unit: 'kg', supplier: 'A유제품', expires: '2026-11-20', usage: '크루아상 · 소금빵 · 초코쿠키' },
    { id: 'flour', name: '강력분', stock: 8, minimum: 10, unit: 'kg', supplier: 'B식자재몰', expires: '2027-03-01', usage: '크루아상 · 소금빵' },
    { id: 'blueberry', name: '블루베리', stock: 0.8, minimum: 2, unit: 'kg', supplier: 'B식자재몰', expires: '2026-11-02', usage: '블루베리머핀' },
    { id: 'sugar', name: '설탕', stock: 4.8, minimum: 5, unit: 'kg', supplier: 'B식자재몰', expires: '2027-06-01', usage: '머핀 · 쿠키 · 케이크' },
    { id: 'chocolate', name: '초콜릿칩', stock: 1.5, minimum: 2, unit: 'kg', supplier: 'B식자재몰', expires: '2027-01-01', usage: '초코쿠키' },
    { id: 'milk', name: '우유', stock: 12, minimum: 10, unit: 'L', supplier: 'A유제품', expires: '2026-11-03', usage: '머핀 · 케이크' },
    { id: 'egg', name: '계란', stock: 10, minimum: 10, unit: '판', supplier: 'A유제품', expires: '2026-11-08', usage: '머핀 · 쿠키 · 케이크' },
    { id: 'cream', name: '생크림', stock: 3, minimum: 2, unit: 'L', supplier: 'A유제품', expires: '2026-10-31', usage: '생크림 케이크' }
  ],
  products: [
    { id: 'croissant', name: '크루아상', produced: 40, sold: 0, salesRecorded: false, price: 3800, materialCost: 2000 },
    { id: 'saltbread', name: '소금빵', produced: 34, sold: 0, salesRecorded: false, price: 2500, materialCost: 700 },
    { id: 'muffin', name: '블루베리머핀', produced: 22, sold: 0, salesRecorded: false, price: 4000, materialCost: 2000 },
    { id: 'cookie', name: '초코쿠키', produced: 9, sold: 0, salesRecorded: false, price: 3000, materialCost: 1000 },
    { id: 'cake', name: '생크림 케이크', produced: 9, sold: 0, salesRecorded: false, price: 5000, materialCost: 3000 }
  ],
  orders: [
    { id: 'scheduled-sugar', ingredientId: 'sugar', quantity: 3, status: 'scheduled', date: '2026-10-30', channel: '온라인' },
    { id: 'scheduled-chocolate', ingredientId: 'chocolate', quantity: 1, status: 'scheduled', date: '2026-10-30', channel: '온라인' },
    { id: 'received-milk', ingredientId: 'milk', quantity: 10, status: 'pending', date: '2026-10-28', channel: '전화' },
    { id: 'received-egg', ingredientId: 'egg', quantity: 5, status: 'pending', date: '2026-10-27', channel: '전화' }
  ],
  plans: [], posImports: [], closing: null,
  waste: [
    { id: 'w1', productId: 'muffin', quantity: 2, unitCost: 2000, reason: '당일 미판매', date: DEMO_DATE },
    { id: 'w2', productId: 'cake', quantity: 1, unitCost: 3000, reason: '유통기한 초과', date: '2026-10-28' },
    { id: 'w3', productId: 'muffin', quantity: 3, unitCost: 2000, reason: '유통기한 초과', date: '2026-10-27' },
    { id: 'w4', productId: 'cookie', quantity: 2, unitCost: 1000, reason: '품질 저하', date: '2026-10-26' },
    { id: 'w5', productId: 'croissant', quantity: 2, unitCost: 2000, reason: '당일 미판매', date: '2026-10-25' },
    { id: 'w6', productId: 'cake', quantity: 1, unitCost: 3000, reason: '유통기한 초과', date: '2026-10-26' },
    { id: 'w7', productId: 'croissant', quantity: 3, unitCost: 2000, reason: '당일 미판매', date: '2026-10-24' },
    { id: 'w8', productId: 'cookie', quantity: 2, unitCost: 1000, reason: '당일 미판매', date: '2026-10-23' },
    { id: 'w9', productId: 'muffin', quantity: 6, unitCost: 2000, reason: '당일 미판매', date: '2026-10-23' }
  ]
};
export const sampleSales = { croissant: 40, saltbread: 34, muffin: 20, cookie: 9, cake: 9 };
export const weeklySold = { croissant: 316, saltbread: 258, muffin: 140, cookie: 84, cake: 72 };
export const previousCosts = { croissant: 14000, saltbread: 0, muffin: 32000, cookie: 10000, cake: 6000 };
export const cloneInitialData = () => structuredClone(initialData);
