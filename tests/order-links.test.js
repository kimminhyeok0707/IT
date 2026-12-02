import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { renderPhoneQrCard, getPhoneContact, coupangProductUrl } from '../src/order-links.js';
import { parseCsv } from '../src/csv.js';
import { initialData } from '../src/data.js';

test('rendered telephone SVG independently decodes to the displayed supplier number',()=>{
 for(const supplier of ['A유제품','B식자재몰','C베이킹유통']){
  const html=renderPhoneQrCard(supplier),size=Number(html.match(/viewBox="0 0 (\d+) /)[1]),scale=8,width=size*scale;
  const pixels=new Uint8ClampedArray(width*width*4).fill(255);
  const path=html.match(/<path d="([^"]+)"/)[1];
  for(const [,x,y] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)){
   for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
    const offset=((Number(y)*scale+dy)*width+Number(x)*scale+dx)*4;
    pixels[offset]=pixels[offset+1]=pixels[offset+2]=0;
   }
  }
  const result=jsQR(pixels,width,width);assert.ok(result,'Readable QR for '+supplier);
  assert.equal(result.data,getPhoneContact(supplier).uri);assert.ok(html.includes(getPhoneContact(supplier).number));
 }
 assert.ok(renderPhoneQrCard('미등록 거래처').includes('등록된 거래처 전화번호가 없습니다'));
});

test('every ingredient opens Coupang with the appropriate Korean search keyword',()=>{
 const expected=['무염버터','제빵 강력분','냉동 블루베리','백설탕','베이킹 초콜릿칩','우유','계란 30구','동물성 생크림'];
 initialData.ingredients.forEach((item,index)=>{
  const url=new URL(coupangProductUrl(item));assert.equal(url.origin,'https://www.coupang.com');
  assert.equal(url.pathname,'/np/search');assert.equal(url.searchParams.get('q'),expected[index]);
 });
 assert.equal(new URL(coupangProductUrl({name:'코코아 & 분말'})).searchParams.get('q'),'코코아 & 분말');
});

test('downloadable sample has Excel UTF-8 BOM, CRLF and readable Korean menu names',()=>{
 const bytes=readFileSync(new URL('../public/sample-sales.csv',import.meta.url));
 assert.deepEqual([...bytes.subarray(0,3)],[0xef,0xbb,0xbf]);
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);assert.ok(text.includes('\r\n'));
 const rows=parseCsv(text);assert.deepEqual(rows[0],['메뉴','판매수량']);assert.deepEqual(rows[3],['블루베리머핀','20']);
});
