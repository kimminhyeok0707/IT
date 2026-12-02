// 쉼표, 따옴표, 줄바꿈이 포함된 UTF-8 CSV를 읽는 작은 파서입니다.
export function parseCsv(text) {
  const rows=[]; let row=[], cell='', quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') {
      if (quoted && text[i+1]==='"') {cell+='"';i++;}
      else quoted=!quoted;
    } else if (c===',' && !quoted) {row.push(cell.trim());cell='';}
    else if ((c==='\n'||c==='\r')&&!quoted) {
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell='';
    } else cell+=c;
  }
  if(quoted)throw new Error('CSV 따옴표 형식을 확인해주세요.');
  row.push(cell.trim());if(row.some(Boolean))rows.push(row);
  if(rows.length<2)throw new Error('CSV에 머리글과 판매 기록이 필요합니다.');
  return rows;
}
