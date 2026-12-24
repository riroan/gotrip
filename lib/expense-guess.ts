// 메모 → 경비 분류. 전에 같은 메모를 적었으면 그때 분류, 아니면 낱말로 짐작. 모르겠으면 null (고른 분류 그대로).
import { guessCategory } from "@/lib/travelwallet";

// 위에서부터 먼저 맞는 것 — '공항버스 티켓'은 관광이 아니라 교통, '미술관'의 '술'은 식비가 아님
const KO: [string, RegExp][] = [
  ["etc", /항공권|비행기 ?표|보험|이심|유심|수수료|환전|짐 ?부치|국제 ?택배/],
  ["food", /편의점|패밀리 ?마트|훼미리 ?마트|로손|세븐 ?일레븐|미니스톱/],
  ["stay", /숙소|호텔|월세|집세|에어비앤비|게스트하우스|료칸|민박|보증금|숙박/],
  ["transport", /택시|전철|지하철|(?<!니)버스|기차|열차|신칸센|교통|스이카|이코카|파스모|IC ?카드|스카이라이너|라피트|리무진|렌터카|(?<!\d ?)주차|기름값|페리|자전거|정기권/i],
  ["sight", /입장|티켓|박물관|미술관|온천|유니버설|USJ|디즈니|수족관|아쿠아리움|동물원|식물원|전망대|스카이 ?트리|노래방|콘서트|영화|공연|체험|신사(?!이바시)/i],
  ["living", /슈퍼|(?<!스)마트|장보기|세제|세탁|빨래|드럭|약국|감기약|휴지|쓰레기 ?봉투|생필품|샴푸|치약|다이소|미용실|이발|관리비|전기세|가스비|수도세/],
  ["shopping", /유니클로|돈키|면세|기념품|선물|옷|신발|쇼핑|굿즈|피규어|가챠|(?<!산)책|문구|화장품|빅카메라|요도바시|무인양품|백화점/],
  ["food", /아침|점심|저녁|야식|간식|식사|밥|카페|커피|라멘|라면|우동|소바|스시|초밥|야키|이자카야|(?<![미예마기])술|맥주|빵|디저트|케이크|카레|돈카츠|규동|스타벅스|맥도날드|음료|자판기|도시락|식당/],
];

export function guessExpenseCategory(memo: string, history: { memo: string | null; category: string | null }[] = []): string | null {
  const k = memo.trim().toLowerCase();
  if (k.length < 2 && k !== "밥" && k !== "술" && k !== "옷" && k !== "책") return null;
  for (let i = history.length - 1; i >= 0; i--) if (history[i].category && history[i].memo?.trim().toLowerCase() === k) return history[i].category;
  const ko = KO.find(([, re]) => re.test(k))?.[0];
  if (ko) return ko;
  const en = guessCategory(memo);
  return en === "etc" ? null : en;
}
