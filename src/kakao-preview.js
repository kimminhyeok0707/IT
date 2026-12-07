const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const button = (label, action) => `<button type="button" data-action="${action}">${label}</button>`;

// A local interaction preview; it never sends messages or changes actual orders.
export function renderKakaoPreview({ supplier, items, reply = 'waiting', quantities = {} }) {
  const lines = items.map(i => `${escape(i.name)} ${i.quantity}${escape(i.unit)}`).join('<br>');
  const responses = {
    confirmed: ['발주 확정', '발주 확인', '주문 내용을 확인했습니다. 안내된 수량으로 준비하겠습니다.'],
    changed: ['변경 요청', '수량 변경', items.map(i => `${escape(i.name)} ${quantities[i.id]}${escape(i.unit)}으로 변경을 요청합니다.`).join('<br>')],
    unavailable: ['품절 안내', '품절', '현재 공급이 어렵습니다. 점주님께 품절을 안내합니다.']
  };
  const response = responses[reply];
  return `<div class="kakao-preview-head"><div><h3>카카오 챗봇으로 거래처 응답 받기</h3><p>거래처가 채팅방 안에서 발주 확인·수량 변경·품절을 선택하는 흐름입니다.</p></div><span class="badge warning">연동 미리보기</span></div>
    <div class="kakao-chat" aria-label="카카오 챗봇 대화 미리보기">
      <div class="kakao-chat-title">${escape(supplier)} · 거래처 채팅방</div>
      <div class="kakao-bubble"><strong>발주노트 · 발주 요청</strong><p>뚜래빵 베이커리 본점에서 요청한 품목입니다.</p>${lines || '먼저 발주할 품목을 선택해주세요.'}</div>
      <button type="button" class="kakao-link-button" data-action="kakao-open">발주 챗봇에서 확인하기</button>
      <p class="kakao-caption">${reply==='opened'?'챗봇 대화를 시작했습니다. 발주 확인·수량 변경·품절 중 하나를 선택해주세요.':'아래 버튼으로 거래처 담당자의 응답을 체험하세요.'}</p>
      <div class="kakao-quick-replies">${items.length ? button('발주 확인','kakao-confirm') + button('수량 변경','kakao-change') + button('품절','kakao-unavailable') : ''}</div>
      ${reply === 'editing' ? `<form id="kakao-change-form" class="kakao-change-form">${items.map(i => `<label>${escape(i.name)} 변경 요청 수량 (${escape(i.unit)})<input name="${escape(i.id)}" type="number" min="1" step="1" value="${quantities[i.id] ?? i.quantity}" required></label>`).join('')}<button type="submit">변경 요청 미리보기</button><p class="form-error" role="alert"></p></form>` : ''}
      ${response ? `<div class="kakao-bubble kakao-reply"><strong>거래처 · ${response[1]}</strong><p>${response[2]}</p></div>` : ''}
      <div class="kakao-state" role="status">거래처 확인 대기${response ? ` → <strong>${response[0]}</strong>` : ''}</div>
      ${response ? button('응답 초기화','kakao-reset') : ''}
    </div>
    <p class="kakao-disclaimer">실제 카카오톡 발송·연동은 하지 않습니다. 미리보기 응답은 발주 수량·상태·재고에 반영되지 않습니다. 실제 받은 물품은 입고 확인에서 별도로 처리합니다.</p>`;
}
