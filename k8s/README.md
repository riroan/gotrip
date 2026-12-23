# gotrip — k3s 배포

## 전제

- k3s 클러스터 접근 (`kubectl` 설정됨)
- MySQL StatefulSet 이 `mysql` 네임스페이스에 `mysql` 서비스로 존재
- cert-manager + Traefik (또는 nginx) Ingress 컨트롤러

## 1회 세팅

```bash
# 네임스페이스 생성
kubectl apply -f k8s/namespace.yaml

# MySQL에 gotrip DB + 사용자 생성 (기존 MySQL에 직접 접근해서 수동)
kubectl -n mysql exec -it mysql-0 -- mysql -uroot -p
# mysql> CREATE DATABASE gotrip;
# mysql> CREATE USER 'gotrip'@'%' IDENTIFIED BY 'strong-password';
# mysql> GRANT ALL ON gotrip.* TO 'gotrip'@'%';
# mysql> FLUSH PRIVILEGES;

# Secret 복사해서 값 채움 (secret.yaml 은 .gitignore)
cp k8s/secret.example.yaml k8s/secret.yaml
# vim k8s/secret.yaml  # 실제 값 채움
kubectl apply -f k8s/secret.yaml
```

## 배포

```bash
# 이미지 빌드·푸시 (GitHub Actions가 자동으로 하거나, 로컬에서 한번만)
docker build -t ghcr.io/<OWNER>/gotrip:latest .
docker push   ghcr.io/<OWNER>/gotrip:latest

# deployment.yaml / ingress.yaml 의 REPLACE_WITH_OWNER, 도메인을 본인 값으로 교체한 후
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/networkpolicy.yaml   # Traefik 만 앱에 접속 (라벨이 실제와 같은지 먼저 확인)

# 배포 모니터
kubectl -n gotrip rollout status deployment/gotrip
kubectl -n gotrip logs deployment/gotrip -c prisma-migrate   # migration 로그
kubectl -n gotrip logs deployment/gotrip                      # 앱 로그
```

## 초기 계정 생성 (최초 1회만)

```bash
# Secret에 ADMIN_EMAIL/PASSWORD 채운 상태에서
kubectl -n gotrip exec -it deployment/gotrip -- npm run db:seed
```

## 재배포 (이미지 갱신 시)

```bash
docker build -t ghcr.io/<OWNER>/gotrip:$(git rev-parse --short HEAD) .
docker push   ghcr.io/<OWNER>/gotrip:$(git rev-parse --short HEAD)
kubectl -n gotrip set image deployment/gotrip gotrip=ghcr.io/<OWNER>/gotrip:$(git rev-parse --short HEAD)
kubectl -n gotrip set image deployment/gotrip prisma-migrate=ghcr.io/<OWNER>/gotrip:$(git rev-parse --short HEAD)
kubectl -n gotrip rollout status deployment/gotrip
```

GitHub Actions가 붙으면 push-to-main 이 자동으로 수행.

## DB 백업

```bash
kubectl apply -f k8s/backup-cronjob.yaml                                    # 매일 03:17 KST, 14일 보관
kubectl -n gotrip create job --from=cronjob/gotrip-db-backup backup-now     # 즉시 1회
kubectl -n gotrip logs job/backup-now
```

백업은 같은 클러스터 PVC 에 저장됨 → 외부(NAS/R2/S3) 복사는 별도로 (TODOS P1).

## 헬스체크

- readiness: `GET /api/health` — DB `SELECT 1` 까지 확인
- liveness: `GET /api/health?probe=live` — 프로세스 응답만 (DB 장애로 재시작 루프 방지)

## 롤백

```bash
kubectl -n gotrip rollout undo deployment/gotrip
```

**주의**: DB migration은 auto-rollback 되지 않음. 이미지를 되돌려도 스키마는 그대로라
"새 컬럼이 추가되기만 한" migration(지금까지 전부 이 형태)은 예전 코드가 그냥 무시하므로 안전.
컬럼 삭제·이름 변경 같은 breaking migration 은 아래 절차로.

### migration 실패 / 롤백 절차

`prisma migrate deploy` 가 init container 에서 실패하면 pod 가 `Init:CrashLoopBackOff` 로 멈추고
기존 pod 는 Recreate 전략이라 이미 내려간 상태 → 빠르게 복구해야 함.

```bash
# 1) 원인 확인
kubectl -n gotrip logs deployment/gotrip -c prisma-migrate

# 2) 실패한 migration 상태 확인 (임시 pod 에서)
kubectl -n gotrip run prisma-fix --rm -it --restart=Never \
  --image=ghcr.io/<OWNER>/gotrip:<tag> \
  --overrides='{"spec":{"containers":[{"name":"prisma-fix","image":"ghcr.io/<OWNER>/gotrip:<tag>","stdin":true,"tty":true,"command":["sh"],"envFrom":[{"secretRef":{"name":"gotrip"}}]}]}}'
#   (pod 안에서)
npx prisma migrate status

# 3-a) migration SQL 이 일부만 적용됐다면: 수동 SQL 로 되돌린 뒤 "롤백됨" 표시
npx prisma migrate resolve --rolled-back <migration_name>
# 3-b) 실제로는 다 적용됐는데 기록만 실패했다면: "적용됨" 표시
npx prisma migrate resolve --applied <migration_name>

# 4) 이전 이미지로 되돌리거나(롤백) 고친 이미지로 재배포
kubectl -n gotrip rollout undo deployment/gotrip
```

MySQL 은 DDL 이 트랜잭션으로 묶이지 않아 실패한 migration 이 "반쯤" 적용될 수 있음 →
breaking migration 전에는 반드시 백업 (`kubectl -n gotrip create job --from=cronjob/gotrip-db-backup pre-migrate`).
