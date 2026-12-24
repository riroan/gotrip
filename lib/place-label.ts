// 장소 표시 이름 규칙.
// - 별명(alias)이 있으면 그게 주 이름 ("우리 숙소").
// - 보조 줄: 별명이 있으면 원래 이름(이름이 주소와 같으면 주소), 없으면 주소.
//   주소 검색으로 추가한 장소는 name 자체가 주소라 같은 문자열을 두 번 보여주지 않게.
//   주소는 앞의 나라·우편번호·도도부현을 뗌 — 한 줄에 "大阪府大阪市…"·"일본 〒542-0071…" 만 보이고 정작 동네가 잘렸음.
type Labelled = { name: string; alias?: string | null; address?: string | null };

export function placeLabel(p: Labelled): string {
  return p.alias?.trim() || p.name;
}

const COUNTRY = /(?:^|[\s,、])(?:일본|日本|Japan|대한민국)(?=[\s,、〒]|$)[、,]?/g;
const POSTAL = /(?<![\d‐−-])〒?\s*(?<![\d‐−-])\d{3}[‐−-]\d{4}(?![\d‐−-])/g;
const PREFECTURE = /^(?:東京都|北海道|京都府|大阪府|[\u4e00-\u9fff]{2,3}県|(?:도쿄도|홋카이도|교토부|오사카부|[가-힣]{2,4}현)(?=\s))\s*/;

/** 목록에 보일 짧은 주소 — 지도·기사님께 보일 때는 원래 주소를 씀 */
export function shortAddress(address: string): string {
  const s = address
    .replace(COUNTRY, " ")
    .replace(POSTAL, " ")
    .replace(/\s+/g, " ")
    .replace(/(?:\s*,){2,}/g, ",")
    .replace(/^[\s,、]+|[\s,、]+$/g, "")
    .replace(PREFECTURE, "");
  return s || address;
}

export function placeSubLabel(p: Labelled): string | null {
  if (p.alias?.trim()) {
    return p.name !== p.address ? p.name : p.address && shortAddress(p.address);
  }
  return p.address && p.name !== p.address ? shortAddress(p.address) : null;
}
