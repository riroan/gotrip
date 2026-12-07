// 장소 표시 이름 규칙.
// - 별명(alias)이 있으면 그게 주 이름 ("우리 숙소").
// - 보조 줄: 별명이 있으면 원래 이름(이름이 주소와 같으면 주소), 없으면 주소.
//   주소 검색으로 추가한 장소는 name 자체가 주소라 같은 문자열을 두 번 보여주지 않게.
type Labelled = { name: string; alias?: string | null; address?: string | null };

export function placeLabel(p: Labelled): string {
  return p.alias?.trim() || p.name;
}

export function placeSubLabel(p: Labelled): string | null {
  if (p.alias?.trim()) {
    return p.name !== p.address ? p.name : (p.address ?? null);
  }
  return p.name !== p.address ? (p.address ?? null) : null;
}
