// 한글로 친 이름을 로마자·가나 이름과 소리로 맞춤 — "이치란" = "Ichiran", "리쿠로" = "リクロー", "규카츠" = "Gyukatsu".
// 구글 지도는 작은 가게를 영어·일본어 이름으로 주는데 찾을 땐 한글로 침. 한자는 읽는 법을 알 수 없어 뺌.
// 셋 다 같은 뼈대로 바꿔 비교: 청음·탁음(k/g, t/d, p/b)과 장음은 같은 소리로 보고, 받침 ㄴㅁㅇ 은 N, 촉음은 뺌.

// 초성 ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ (ㅆ 는 'つ' — 쓰텐카쿠)
const CHO = "KKNTTRMPPSC CCCKTPH".split("").map((c) => c.trim());
// 중성 ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ
const JUNG = "aeaeoeoeoaeeouoeiuuii";
// 종성 28 — ㄴ(4) ㄹ(8) ㅁ(16) ㅇ(21) 만 소리가 남음
const JONG: Record<number, string> = { 4: "N", 8: "R", 16: "N", 21: "N" };

function fromHangul(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) continue;
    out += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + (JONG[c % 28] ?? "");
  }
  return squeeze(out);
}

function fromRomaji(word: string): string {
  return squeeze(
    word
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z]/g, "")
      .replace(/oh(?![aiueo])/g, "o") // Ohsho
      .replace(/tch|ch|ts|j|z/g, "C")
      .replace(/sh|s/g, "S")
      .replace(/[kgqc]/g, "K")
      .replace(/[td]/g, "T")
      .replace(/m(?=[pb])/g, "N") // Namba
      .replace(/[pbv]/g, "P")
      .replace(/[fh]/g, "H")
      .replace(/[rl]/g, "R")
      .replace(/n/g, "N")
      .replace(/m/g, "M")
      .replace(/[wy]/g, ""),
  );
}

const ROWS: Record<string, string> = { "": "あいうえお", K: "かきくけこ", S: "さしすせそ", T: "たち_てと", N: "なにぬねの", H: "はひふへほ", M: "まみむめも", R: "らりるれろ" };
const VOICED: Record<string, string> = { K: "がぎぐげご", C: "ざじずぜぞ", T: "だ__でど", P: "ばびぶべぼ", p: "ぱぴぷぺぽ" };
const KANA = new Map<string, string>();
for (const [c, row] of [...Object.entries(ROWS), ...Object.entries(VOICED)]) [...row].forEach((k, i) => k !== "_" && KANA.set(k, c.toUpperCase() + "aiueo"[i]));
for (const [k, v] of Object.entries({ ち: "Ci", つ: "Cu", ぢ: "Ci", づ: "Cu", や: "a", ゆ: "u", よ: "o", わ: "a", を: "o", ん: "N" })) KANA.set(k, v);
const SMALL: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o" };

function fromKana(s: string): string {
  let out = "";
  for (const ch of s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))) {
    // きゃ → Ka, ファ → Ha, ティ → Ti
    if (SMALL[ch]) out = out.replace(/[aiueo]$/, "") + SMALL[ch];
    else out += KANA.get(ch) ?? "";
  }
  return squeeze(out);
}

// 장음(ou·oo·ei)과 겹친 자음(촉음)은 하나로
const squeeze = (s: string) => s.replace(/ou/g, "o").replace(/ei/g, "e").replace(/(.)\1+/g, "$1");

type Sound = { key: string; starts: number[] };
const cache = new Map<string, Sound>();
/** 이름 속 로마자 낱말·가나 토막의 뼈대를 이어 붙인 것 + 낱말이 시작하는 자리 */
function soundOf(name: string): Sound {
  const had = cache.get(name);
  if (had) return had;
  const out: Sound = { key: "", starts: [] };
  for (const m of name.matchAll(/[A-Za-zÀ-ɏ']+|[\u3041-\u3096]+|[\u30a1-\u30f6ー]+/g)) {
    const k = /[A-Za-zÀ-ɏ]/.test(m[0]) ? fromRomaji(m[0]) : fromKana(m[0]);
    if (!k) continue;
    out.starts.push(out.key.length);
    out.key += k;
  }
  if (cache.size > 2000) cache.clear();
  cache.set(name, out);
  return out;
}

/** 한글 낱말 query 의 소리가 name 의 로마자·가나 부분에 들어 있는지. 낱말 첫머리부터 맞아야 함 (우동 ≠ futon) */
export function soundsLike(query: string, name: string | null | undefined): boolean {
  if (!name || !/^[가-힣]{2,}$/.test(query) || !/[A-Za-z\u3041-\u30f6]/.test(name)) return false;
  const q = fromHangul(query);
  if (q.length < 3) return false;
  const { key, starts } = soundOf(name);
  // 짧은 말은 우연히 맞기 쉬움 ("교토" = go to, "신사" = Shinsaibashi) → 낱말 전체가 같을 때만
  if (q.length < 6) return starts.some((s, i) => key.slice(s, starts[i + 1]) === q);
  return starts.some((i) => key.startsWith(q, i)) || (q.length >= 7 && key.includes(q));
}
