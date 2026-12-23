// 숙소에 물어볼 것 → 보낼 글 — 한 달 묵기 전에 확인할 것을 고르면 일본어·영어 메시지로.
// 집주인·먼슬리 회사에 그대로 붙여 넣을 글이라 존댓말, 번호를 붙여 하나씩 답하기 쉽게.
export type InquiryLang = "ja" | "en";
export type Question = {
  id: string;
  ko: string;
  ja: string;
  en: string;
  /** 처음부터 골라 둠 */
  base?: boolean;
  /** 후보에 이미 적어 둔 것이면 (StayOption.has) 처음엔 안 고름 */
  knownBy?: string;
};

export const QUESTIONS: Question[] = [
  { id: "total", ko: "집세 말고 더 내는 돈", base: true, ja: "家賃のほかに必要な費用（管理費・光熱費・清掃費など）を含めた総額はいくらになりますか。", en: "What is the total price including any extra charges (management, utilities, cleaning)?" },
  { id: "limit", ko: "전기·가스 요금 상한", base: true, ja: "電気・ガス・水道の使用量に上限や追加料金はありますか。", en: "Is there a limit or an extra charge for electricity, gas or water use?" },
  { id: "cancel", ko: "취소·날짜 변경 수수료", base: true, ja: "キャンセルや日程変更の場合、いつから手数料がかかりますか。", en: "From when do you charge a fee for cancelling or changing the dates?" },
  { id: "wifi", ko: "와이파이 속도", base: true, knownBy: "와이파이", ja: "Wi-Fiは部屋にありますか。ビデオ通話ができる速さでしょうか。", en: "Is there Wi-Fi in the room, and is it fast enough for video calls?" },
  { id: "washer", ko: "세탁기가 방 안에 있는지", base: true, knownBy: "세탁기", ja: "洗濯機は部屋の中にありますか。", en: "Is there a washing machine inside the room?" },
  { id: "late", ko: "밤늦은 체크인", ja: "到着が夜遅くなりそうです。遅い時間でもチェックインできますか。", en: "We may arrive late at night. Is a late check-in possible?" },
  { id: "contract", ko: "여권만으로 계약되는지", ja: "外国人ですが、パスポートだけで契約できますか。保証人は必要ですか。", en: "Can I sign with only a passport, and do I need a guarantor?" },
  { id: "pay", ko: "해외 카드 결제", ja: "支払いに海外発行のクレジットカードは使えますか。", en: "Can I pay with a credit card issued outside Japan?" },
  { id: "kitchen", ko: "냄비·식기", knownBy: "주방", ja: "鍋・フライパン・食器などの調理道具はそろっていますか。", en: "Are pots, pans and dishes provided?" },
  { id: "bedding", ko: "이불·수건", ja: "布団やシーツ、タオルは用意されていますか。", en: "Are bedding and towels provided?" },
  { id: "luggage", ko: "체크인 전 짐 맡기기", ja: "チェックイン前やチェックアウト後に、荷物を預かっていただけますか。", en: "Can I leave my luggage before check-in or after check-out?" },
  { id: "parcel", ko: "택배 받기", ja: "滞在中に宅配便を受け取ることはできますか。", en: "Can I receive parcels during my stay?" },
  { id: "extend", ko: "더 묵을 수 있는지", ja: "滞在を延長したい場合、いつまでに連絡すればよいですか。", en: "If I want to extend my stay, by when should I tell you?" },
  { id: "noise", ko: "밤에 조용한지", ja: "夜は静かな環境でしょうか。近くに線路や飲食店はありますか。", en: "Is it quiet at night? Are there train tracks or bars nearby?" },
];

const parts = (iso: string) => iso.slice(0, 10).split("-").map(Number);
const jaDate = (iso: string) => parts(iso).map((n, i) => `${n}${"年月日"[i]}`).join("");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const enDate = (iso: string) => {
  const [y, m, d] = parts(iso);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
const FREE: Record<InquiryLang, string> = { ja: "この期間は空いていますか。", en: "Is it available for these dates?" };

/** 처음에 골라 둘 질문 — 이미 후보에 적은 건 빼고, 밤늦게 도착하면 늦은 체크인을 넣음 */
export function defaultQuestions(has: string[] | null | undefined, late: boolean): string[] {
  return QUESTIONS.filter((q) => (q.base && !(q.knownBy && has?.includes(q.knownBy))) || (q.id === "late" && late)).map((q) => q.id);
}

/** 보낼 글. name 은 숙소 이름, from·to 는 체크인·체크아웃 날짜 */
export function inquiryText({ lang, name, from, to, ids }: { lang: InquiryLang; name: string; from: string; to: string; ids: string[] }): string {
  const nights = Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000);
  // 내가 한글로 적어 둔 이름은 받는 쪽이 못 읽음
  const hangul = /[가-힣]/.test(name);
  // 빈 방인지는 늘 첫 질문
  const asked = [FREE[lang], ...QUESTIONS.filter((q) => ids.includes(q.id)).map((q) => q[lang])].map((t, n) => `${n + 1}. ${t}`);
  if (lang === "ja")
    return [
      "はじめまして。韓国から旅行で伺う者です。",
      `${hangul ? "そちらのお部屋" : `「${name}」`}に、${jaDate(from)}から${jaDate(to)}まで（${nights}泊）滞在したいと考えています。`,
      "予約の前に、次の点を教えていただけますか。",
      "",
      ...asked,
      "",
      "お手数をおかけしますが、よろしくお願いいたします。",
    ].join("\n");
  return [
    "Hello, I am planning a trip from Korea.",
    `I would like to stay at ${hangul ? "your place" : `"${name}"`} from ${enDate(from)} to ${enDate(to)} (${nights} nights).`,
    "Before booking, could you please answer these questions?",
    "",
    ...asked,
    "",
    "Thank you very much.",
  ].join("\n");
}
