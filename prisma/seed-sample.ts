// 개발용 샘플 데이터. ADMIN 계정에 도쿄 3박 4일 트립 1개를 넣고
// 장소·일자·아이템을 현실적으로 배치한다. 반복 실행해도 같은 title 이면
// 지우고 다시 만들어서 깨끗하게 유지.
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const SAMPLE_TITLE = "도쿄 3박 4일 (샘플)";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL 환경변수 누락.");
  const email = process.env.ADMIN_EMAIL;
  if (!email) throw new Error("ADMIN_EMAIL 환경변수 누락.");

  const adapter = new PrismaMariaDb(url);
  const prisma = new PrismaClient({ adapter });

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error(`user not found: ${email}. 먼저 npm run db:seed 실행.`);

    await prisma.trip.deleteMany({ where: { userId: user.id, title: SAMPLE_TITLE } });

    const trip = await prisma.trip.create({
      data: {
        userId: user.id,
        title: SAMPLE_TITLE,
        startDate: new Date("2026-05-10T00:00:00Z"),
        endDate: new Date("2026-05-13T00:00:00Z"),
        timezone: "Asia/Tokyo",
        notes: "신주쿠 기반. 도보+지하철 위주. 마지막 날 오후 비행 전 공항선.",
      },
    });

    const places = await prisma.$transaction([
      prisma.place.create({ data: { tripId: trip.id, name: "신주쿠 교엔", address: "東京都新宿区内藤町11", lat: 35.6852, lng: 139.7100, category: "sight", notes: "입장료 500엔. 오전이 한산." } }),
      prisma.place.create({ data: { tripId: trip.id, name: "이치란 라멘 신주쿠 중앙동구점", address: "東京都新宿区新宿3-34-11", lat: 35.6910, lng: 139.7045, category: "food", notes: "24시간. 줄 길면 KABUKICHO점으로." } }),
      prisma.place.create({ data: { tripId: trip.id, name: "오모이데요코초", address: "東京都新宿区西新宿1-2", lat: 35.6930, lng: 139.6999, category: "food" } }),
      prisma.place.create({ data: { tripId: trip.id, name: "시부야 스크램블", address: "東京都渋谷区道玄坂2", lat: 35.6595, lng: 139.7004, category: "sight", notes: "해 진 뒤 사진이 잘 나옴." } }),
      prisma.place.create({ data: { tripId: trip.id, name: "Blue Bottle Coffee 시부야", address: "東京都渋谷区渋谷3-26-14", lat: 35.6586, lng: 139.7022, category: "cafe" } }),
      prisma.place.create({ data: { tripId: trip.id, name: "나카메구로 산책", address: "東京都目黒区中目黒", lat: 35.6444, lng: 139.6990, category: "sight", notes: "메구로강 따라 카페 호핑." } }),
      prisma.place.create({ data: { tripId: trip.id, name: "센소지", address: "東京都台東区浅草2-3-1", lat: 35.7148, lng: 139.7967, category: "sight", notes: "이른 아침이 사람 적음." } }),
      prisma.place.create({ data: { tripId: trip.id, name: "도쿄 스카이트리", address: "東京都墨田区押上1-1-2", lat: 35.7101, lng: 139.8107, category: "sight" } }),
      prisma.place.create({ data: { tripId: trip.id, name: "Fuglen Tokyo", address: "東京都渋谷区富ヶ谷1-16-11", lat: 35.6681, lng: 139.6892, category: "cafe", notes: "오슬로 로스터. 후보 풀에 남겨둠." } }),
      prisma.place.create({ data: { tripId: trip.id, name: "APA 호텔 신주쿠 카부키초", address: "東京都新宿区歌舞伎町1-20-2", lat: 35.6948, lng: 139.7030, category: "stay" } }),
    ]);

    const byName = (n: string) => places.find((p) => p.name.startsWith(n))!.id;

    // Day 0..3 (4일). Day 별로 아이템 배치. 마지막 Day 는 빈 상태로 두어 "빈 Day" 패턴 확인.
    const days = await prisma.$transaction(
      [0, 1, 2, 3].map((i) =>
        prisma.day.create({
          data: {
            tripId: trip.id,
            order: i,
            date: new Date(Date.UTC(2026, 4, 10 + i)),
            notes: i === 0 ? "도착 당일. 짐 먼저 호텔에 두고 가볍게." : null,
          },
        }),
      ),
    );

    // Day 0 — 도착일 신주쿠 기반
    await prisma.$transaction([
      prisma.dayItem.create({ data: { dayId: days[0].id, placeId: byName("APA 호텔"), order: 0, startTime: "15:00", durationMin: 30, memo: "체크인" } }),
      prisma.dayItem.create({ data: { dayId: days[0].id, placeId: byName("신주쿠 교엔"), order: 1, startTime: "16:00", durationMin: 90 } }),
      prisma.dayItem.create({ data: { dayId: days[0].id, placeId: byName("오모이데요코초"), order: 2, startTime: "18:30", durationMin: 90, memo: "야키토리 + 맥주" } }),
    ]);

    // Day 1 — 시부야·나카메구로
    await prisma.$transaction([
      prisma.dayItem.create({ data: { dayId: days[1].id, placeId: byName("이치란 라멘"), order: 0, startTime: "11:30", durationMin: 45 } }),
      prisma.dayItem.create({ data: { dayId: days[1].id, placeId: byName("시부야 스크램블"), order: 1, startTime: "13:00", durationMin: 45 } }),
      prisma.dayItem.create({ data: { dayId: days[1].id, placeId: byName("Blue Bottle"), order: 2, startTime: "14:00", durationMin: 60 } }),
      prisma.dayItem.create({ data: { dayId: days[1].id, placeId: byName("나카메구로"), order: 3, startTime: "16:00", durationMin: 120 } }),
    ]);

    // Day 2 — 아사쿠사·스카이트리
    await prisma.$transaction([
      prisma.dayItem.create({ data: { dayId: days[2].id, placeId: byName("센소지"), order: 0, startTime: "09:00", durationMin: 90 } }),
      prisma.dayItem.create({ data: { dayId: days[2].id, placeId: byName("도쿄 스카이트리"), order: 1, startTime: "11:30", durationMin: 120, memo: "전망대 사전 예매" } }),
    ]);

    // Day 3 — 빈 Day (출국)

    console.log(`✓ sample trip 생성: "${trip.title}" (id=${trip.id})`);
    console.log(`  places=${places.length}, days=${days.length}, 미배치 Place 1개 (Fuglen)`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
