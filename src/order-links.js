import QRCode from 'qrcode';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const contacts = {
  'A유제품': '010-2910-8831',
  'B식자재몰': '02-0000-0000',
  'C베이킹유통': '02-0000-0000'
};
const keywords = {
  butter: '무염버터', flour: '제빵 강력분', blueberry: '냉동 블루베리',
  sugar: '백설탕', chocolate: '베이킹 초콜릿칩', milk: '우유',
  egg: '계란 30구', cream: '동물성 생크림'
};

export function getPhoneContact(supplier) {
  const number = contacts[supplier];
  return number ? { supplier, number, uri: 'tel:' + number.replace(/-/g, '') } : null;
}

export function createPhoneQr(uri) {
  // Generate locally so supplier telephone numbers do not go to a QR service.
  if (!/^tel:\+?\d{8,15}$/.test(uri)) throw new Error('전화번호를 확인해주세요.');
  return QRCode.create(uri, { errorCorrectionLevel: 'M' });
}

export function renderPhoneQrCard(supplier) {
  const contact = getPhoneContact(supplier);
  if (!contact) return '<p class="muted">등록된 거래처 전화번호가 없습니다.</p>';
  const qr = createPhoneQr(contact.uri), margin = 4, size = qr.modules.size + margin * 2;
  let path = '';
  for (let y = 0; y < qr.modules.size; y++) {
    for (let x = 0; x < qr.modules.size; x++) {
      if (qr.modules.get(y, x)) path += `M${x + margin} ${y + margin}h1v1h-1z`;
    }
  }
  return `<section class="phone-qr-card" aria-labelledby="phone-qr-title">
    <a class="phone-qr-code" href="${contact.uri}" aria-label="${escape(supplier)} ${contact.number} 전화 걸기">
      <svg width="56" height="56" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escape(supplier)} 전화 연결 QR 코드" data-phone-uri="${contact.uri}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#161d2a"/></svg>
    </a>
    <div class="phone-qr-copy"><strong id="phone-qr-title">전화 연결 QR · 시연용</strong><p>휴대폰 카메라로 스캔하면 ${escape(supplier)}(<a href="${contact.uri}">${contact.number}</a>) 전화 화면이 열립니다.</p><small>휴대폰에서 통화 버튼을 눌러 연결하세요.</small></div>
  </section>`;
}

export function coupangProductUrl(item) {
  const keyword = keywords[item.id] ?? String(item.name ?? '').trim();
  if (!keyword) throw new Error('검색할 품목을 확인해주세요.');
  return 'https://www.coupang.com/np/search?q=' + encodeURIComponent(keyword);
}
