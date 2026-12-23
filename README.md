# gotrip

혼자 쓰는 모바일 웹 여행 일정 플래너. Next.js + Prisma + MySQL + k3s.

- **핵심**: 계획 단계 (수집 → 일자별 배치 → 동선 확인)
- **비핵심**: 현장 내비게이션, 여행 후 기록
- **스코프**: 1인 전용, AI 없음, UI/UX 최상급

설계 문서와 결정 기록은 `~/.gstack/projects/gotrip/` 에 보관.

---

## 로컬 실행

### 사전 준비

- Node.js 20+
- MySQL 8+ (로컬 혹은 접근 가능한 원격)
- Google Cloud Console에서 Maps JS + Places API 활성화 (P1 TODO 참고)

### 세팅

```bash
cp .env.example .env
# .env 편집: DATABASE_URL, AUTH_SECRET, ADMIN_EMAIL/PASSWORD, NEXT_PUBLIC_GOOGLE_MAPS_API_KEY 채우기

openssl rand -base64 32       # AUTH_SECRET 값 뽑아서 .env 에 넣어
```

### DB 초기화

```bash
npm run db:generate           # Prisma 클라이언트 생성 (설치 직후엔 자동 실행됨)
npm run db:migrate            # 스키마 → MySQL 으로 migration 생성·적용 (개발)
npm run db:seed               # ADMIN_EMAIL/PASSWORD 으로 관리자 계정 생성
```

### 개발 서버

```bash
npm run dev                   # http://localhost:3000
```

로그인 화면에서 `.env`의 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 로 진입.

---

## 스크립트

| 명령 | 용도 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 (standalone) |
| `npm run start` | 빌드 결과 실행 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | 단위 테스트 (node:test + tsx, `tests/`) |
| `npm run db:generate` | Prisma 클라이언트 재생성 (스키마 변경 시) |
| `npm run db:migrate` | 개발 migration (새 migration 생성 + 적용) |
| `npm run db:deploy` | 프로덕션 migration 적용 (배포 시 init container) |
| `npm run db:seed` | 관리자 계정 upsert |
| `npm run db:studio` | Prisma Studio (GUI DB 뷰어) |

---

## 배포 (k3s)

1. `Dockerfile` 로 이미지 빌드 → GHCR 푸시 (GitHub Actions)
2. k3s 매니페스트 (`k8s/`) 적용: MySQL StatefulSet (기존) + gotrip Deployment + Service + Ingress
3. init container 가 `mysql.<ns>.svc.cluster.local:3306` 대기 후 `prisma migrate deploy` 실행 → 성공 시 앱 컨테이너 시작

Secrets (k8s Secret 으로):
- `DATABASE_URL`, `AUTH_SECRET`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` — 브라우저 번들에 들어가는 값이라 **이미지 빌드 시 build-arg** 로도 주입 필요
- `AUTH_GATE_EMAILS` — Google 로그인 입구(oauth2-proxy + Traefik forwardAuth) 뒤에서 비밀번호 없이 들어갈 이메일. **안 적으면 자동 로그인이 꺼짐**.
  입구가 `X-Auth-Request-Email` 을 항상 덮어쓰는 서버에서만 적을 것 (`k8s/networkpolicy.yaml` 로 Traefik 외 접속도 막기)
- (초기 시드용만) `ADMIN_EMAIL`, `ADMIN_PASSWORD` → seed 실행 후 제거 가능

헬스체크: `GET /api/health` (DB 포함, readiness) · `GET /api/health?probe=live` (liveness). 인증 없음.

CI (`.github/workflows/build-image.yml`): lint · typecheck · test 통과 후 이미지 빌드, main push 시 GHCR 푸시.

---

## 프로젝트 구조

```
app/
  (app)/                  # 인증 뒤 보호된 라우트
    layout.tsx            # 앱 쉘 (헤더, 오프라인 배너, 당겨서 새로고침)
    page.tsx              # 홈 — 여행 중 / 다가오는 / 지난 여행
    trips/[id]/           # 여행 상세: Plan · Today · Booking · Checklist 탭, 지도, 시트들
  login/                  # 공개 로그인 페이지 (rate limit)
  api/                    # trips · places · days · day-items · booking · checklist · health
lib/
  db.ts                   # Prisma 싱글톤
  auth.ts                 # Node 전용: bcrypt 해시/검증 + session re-export
  session.ts              # Edge 호환: jose JWT sign/verify (proxy 용)
  hooks/use-trip-data.ts  # TanStack Query 데이터·mutation (오프라인 대기열 포함)
  query-client.tsx        # QueryClient + IndexedDB persister
  layout-reconcile.ts     # 드래그 배치 저장 로직
  trip-helpers.ts · geo.ts · booking-time.ts · place-label.ts
  generated/prisma/       # Prisma Client (git 무시)
proxy.ts                  # 세션 쿠키 가드 (Next 16: middleware → proxy)
public/sw.js              # Service worker — 정적 자산·API·페이지 오프라인 캐시
prisma/
  schema.prisma
  migrations/
  seed.ts
tests/                    # 단위 테스트
k8s/                      # Deployment/Service/Ingress manifest
.github/workflows/        # CI: 검사 → 이미지 빌드 → GHCR
```

---

## 추가 문서

- `TODOS.md` — P1/P2/P3 유보 작업
- 설계 문서: `~/.gstack/projects/gotrip/riroan-nogit-design-*.md`
- CEO plan: `~/.gstack/projects/gotrip/ceo-plans/*.md`
- 시각 시안: `~/.gstack/projects/gotrip/designs/trip-plan-view-*/`
