// 경비 분류 — 경비 탭·예산이 같이 씀 (값은 lib/schemas/expense 의 expenseCategory)
import { BedDouble, Ellipsis, ShoppingBag, ShoppingBasket, Ticket, TrainFront, UtensilsCrossed, type LucideIcon } from "lucide-react";

export const CATEGORIES: ReadonlyArray<{ value: string; label: string; Icon: LucideIcon }> = [
  { value: "food", label: "식비", Icon: UtensilsCrossed },
  { value: "transport", label: "교통", Icon: TrainFront },
  { value: "shopping", label: "쇼핑", Icon: ShoppingBag },
  { value: "sight", label: "관광", Icon: Ticket },
  { value: "stay", label: "숙소", Icon: BedDouble },
  // 장보기·빨래·생필품 — 한 달 살기처럼 긴 체류에서 큰 비중
  { value: "living", label: "생활", Icon: ShoppingBasket },
  { value: "etc", label: "기타", Icon: Ellipsis },
];
