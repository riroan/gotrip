# TODOS — gotrip

가벼운 유보 항목 리스트. 우선순위는 `P1 > P2 > P3`.
항목 추가/제거는 자유. 실제 불필요하다고 판단되면 그냥 지워도 됨.

---

## P1 · 배포 전 필수

### MySQL 백업 — 외부 저장소 복사만 남음
**Done.** `k8s/backup-cronjob.yaml` — 매일 03:17 KST mysqldump → PVC gzip, 14일 보관.
**Remaining.** PVC 는 같은 노드 디스크라 노드 손실 시 함께 사라짐. 백업 파일을 외부(NAS/R2/S3)로 주기 복사 (rclone sidecar 또는 별도 CronJob).
**Effort.** S · **Priority.** P1.

### Google Maps API 제한·상한 설정
**Context.** 브라우저 키 노출 불가피. Google Cloud Console에서 HTTP referrer 등록 + 일일 사용량 상한 미설정 시 실수 과금 위험.
**Action.** (1) Maps JS + Places API 활성화, (2) referrer에 배포 도메인만, (3) 일일 $10 캡 설정.
지도·장소 검색 모두 브라우저에서 직접 호출 (서버 프록시 없음) → referrer 제한만으로 충분.
참고: 쓰고 있는 `AutocompleteService`/`PlacesService` 는 Google 이 레거시로 분류 (신규 프로젝트는 Places API (New) 의 `AutocompleteSuggestion`/`Place` 권장) — 키 발급 시 레거시 API 활성화가 막혀 있으면 마이그레이션 필요.
**Effort.** S (~15min) · **Priority.** P1 · **Must-do before production.**

## P2 · v1 중에 처리 권장

### 여행 기록 v2 Stage 3 — 장소별 사진 첨부
**Context.** 2026-04-30 office-hours design (`~/.gstack/projects/gotrip/riroan-main-design-20260430-174507.md`) 의 4단계 중 사진만 미구현. Stage 1·2·4 (visited+rating, Day 일기, PDF) 는 ship 완료. 사진은 인프라 변경 (PVC 마운트) 부담 때문에 보류.
**What.** (1) `Photo(dayItemId, storagePath, contentType, bytes, createdAt)` 새 테이블 + DayItem.photos 관계, (2) `app/api/trips/[id]/items/[itemId]/photos` POST/DELETE multipart route, (3) `app/api/photos/[id]` 인증 후 stream serving, (4) DayItemRow 사진 strip + lightbox, (5) "다녀왔어!" sheet 안에 카메라/갤러리 input 두 개 분리 (iOS `multiple`+`capture` 양립 불가), (6) k3s deployment manifest 에 PVC 1Gi RWO + `strategy: Recreate` 명시 (RollingUpdate 면 새 pod Pending), (7) PDF 에 사진 포함 layout 통합 (Stage 4 와 합치기).
**Why.** 도쿄 라멘집 다녀와서 사진 한 장 첨부 → 회고 가치 ↑. 텍스트만으로는 시각 기억 못 살림.
**Decisions.** Sharp 안 씀 (원본 50-200MB 예산이라 충분, Alpine 빌드 함정 회피). EXIF/`takenAt` 안 씀 (createdAt 으로 충분).
**Effort.** M (human ~1-2d / CC ~60min) · **Priority.** P2 · **Trigger.** 도쿄 여행 직전 또는 다녀온 후 진짜 필요 검증된 시점.

### 사진 PVC 백업 cron
**Context.** Stage 3 사진 ship 후 같이. PVC 1인 노드 손실 = 사진 손실.
**Action.** MySQL dump cron (TODOS P1) 와 같은 작업으로 묶어서 `/data/photos` tar → 외부 저장소 (S3/R2/NAS). 매일 1회.
**Effort.** S (~30min) · **Priority.** P2 · **Blocked by:** Stage 3 사진 ship.

### 테스트 확장
**Done.** `npm test` (node:test + tsx) — layout reconcile, 오프라인 mutation 재전송, 시간대·거리·라벨·예약 시각·rate limit·체크리스트 가져오기. CI check job 에서 실행.
**Remaining.** (1) dnd-kit 드래그 → layout 계산(plan-view onDragEnd) 단위 테스트, (2) Prisma migration smoke (실 DB), (3) 화면 E2E (Playwright, 테스트 DB 필요).
**Effort.** M · **Priority.** P2.

### 화면별 상태 커버리지 맵
**What.** Trips List / Trip Overview / Place Detail / Day Reorder 각각에 대해 loading / empty / error / success 상태 디자인.
**Why.** Week 4 폴리싱 전에 필요. empty state "첫 여행 만들기" 버튼, 지도 로딩 실패 시 fallback 등 기본기 품질에 직접 영향.
**How.** `/design-shotgun` 또는 직접 스케치.
**Effort.** S (~30min per screen) · **Priority.** P2.

### Structured logging 플랜 (Pino)
**What.** 개발환경 Prisma query log + 프로덕션 Pino JSON. k3s stdout으로 수집 → 필요시 Loki/Grafana 연동.
**Why.** 1인 사용이라도 "왜 실패했는지" 추적 가능해야 디버깅 가능.
**Effort.** S (~20min) · **Priority.** P2.

### Prisma migration rollback 절차 문서화
**What.** migration 실패 시 복구 절차. `prisma migrate resolve --rolled-back <migration>` 사용법.
**Why.** Prisma는 auto-rollback 없음. 실패 시 수동 처리 못하면 배포 락업.
**Effort.** S (~20min) · **Priority.** P2.

## P3 · v1.5 이후

### URL 메타 파싱 (CEO 리뷰 체리픽 #2 유보)
**What.** `/api/parse-url` → Open Graph 태그 / 구글 맵 shortlink 풀어 Place 자동 생성.
**Why.** Autocomplete가 못 잡는 "블로그에서 발견한 식당" 저장 경로.
**When.** dogfood 해보고 "Autocomplete로 여기서 뭐야" 느낄 때.
**Stack.** `metascraper` + `@googlemaps/url-signer`.
**Effort.** S-M (~45min CC) · **Priority.** P3.

### Day 단위 이동 시간 자동 계산 (CEO 리뷰 체리픽 #3 유보)
**What.** Google Directions API로 A→B 이동시간 Day 카드에 표시. 드래그 시 재계산.
**Why.** "이 일정 현실적이야?" 자기 검증. 성공기준 "10분 내 계획"의 실질 보장.
**When.** 실제 여행 계획 세워보고 "거리만으로는 부족하네" 느끼면.
**Cost.** ~$0.005/request. 일일 상한 필수.
**Effort.** M (~1h CC) · **Priority.** P3.

### 동시 편집 충돌 처리 룰
**What.** 폰 + 노트북에서 같은 DayItem 드래그 시 어떻게? 지금은 undefined.
**Options.** (a) updatedAt 기반 last-write-wins (기본), (b) version 필드로 optimistic lock, (c) WebSocket 실시간 동기화.
**Recommendation.** (a). 혼자 쓰는데 실제 충돌 드뭄. 발생 시 "다시 로드" 토스트로 수동 해결.
**When.** 실제 두 기기 동시 편집 경험하고 짜증나면.
**Effort.** S-M · **Priority.** P3.
