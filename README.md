# A/B 테스트 플랫폼

지금은 초기 환경과 브라우저용 SDK만 있다. 서비스 화면, 비즈니스 로직, 배포는 아직 없다.

## 구조

| 경로              | 역할                                   | 주소                  |
| ----------------- | -------------------------------------- | --------------------- |
| `apps/dashboard`  | 실험 관리 및 분석 대시보드 (Next.js)   | http://localhost:3100 |
| `apps/demo`       | A/B 테스트를 적용할 샘플 사이트        | http://localhost:3101 |
| `apps/api`        | 실험 관리, 그룹 할당, 이벤트 수집 서버 | http://localhost:4100 |
| `packages/shared` | 공통 타입 및 유틸리티                  |                       |
| `packages/sdk`    | 브라우저용 A/B 테스트 SDK              |                       |

SDK를 다른 저장소에 설치하고 쓰는 방법은 [packages/sdk/README.md](./packages/sdk/README.md)에 있다.

## 처음 실행하기

Node 24 이상(권장 26), pnpm 12, Docker가 필요하다.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/dashboard/.env.example apps/dashboard/.env
cp apps/demo/.env.example apps/demo/.env
pnpm db:up
pnpm dev
```

http://localhost:4100/health 가 `{"status":"ok","database":"ok"}`를 응답하면 API와 데이터베이스가 모두 연결된 것이다.

## 명령

| 명령                                  | 하는 일                                            |
| ------------------------------------- | -------------------------------------------------- |
| `pnpm dev`                            | 전체 개발 서버 실행                                |
| `pnpm dev:dashboard`, `:demo`, `:api` | 앱 하나만 실행                                     |
| `pnpm build`                          | 전체 빌드                                          |
| `pnpm --filter @ab-test/api... build` | 앱 하나와 그 앱이 쓰는 패키지만 빌드               |
| `pnpm check`                          | 포맷, 린트, 타입, 단위 테스트, 빌드 확인           |
| `pnpm test:db`                        | 실제 PostgreSQL로 API 테스트 실행                  |
| `pnpm test:e2e`                       | 빌드된 앱을 띄워 Playwright 테스트 실행            |
| `pnpm db:up`, `pnpm db:down`          | 로컬 PostgreSQL 켜기, 끄기 (데이터는 남는다)       |
| `pnpm db:migrate`                     | `schema.prisma` 변경으로 마이그레이션 생성 및 적용 |
| `pnpm db:generate`                    | Prisma Client 다시 생성                            |

`pnpm test:db`는 `pnpm db:up` 뒤에 실행한다. 개발 데이터를 건드리지 않도록 `ab_test_test` 데이터베이스를 따로 만들어 쓴다.

`pnpm test:e2e`는 `pnpm db:up`과 `pnpm build` 뒤에 실행한다. 처음 한 번은 `pnpm exec playwright install chromium`이 필요하다.

## 그룹 할당

`POST /assignments`에 방문자 ID와 실험 키를 보내면 실험마다 그룹을 응답한다.

| 실험 상태  | 응답                                                            |
| ---------- | --------------------------------------------------------------- |
| 실행 중    | 배정한 그룹. 참여 비율에 들지 않은 방문자는 `null`              |
| 초안, 중단 | `null`. 중단한 실험을 다시 시작하면 방문자는 원래 그룹을 받는다 |
| 종료       | 모든 방문자에게 승리 그룹                                       |
| 없는 실험  | `null`                                                          |

그룹은 방문자 ID와 실험 키의 해시로 정하고 처음 배정할 때 저장한다. 동시에 요청해도 같은 그룹이 나온다.

## 환경변수

앱마다 `.env.example`을 `.env`로 복사해 쓴다. `.env`는 커밋하지 않는다.

| 앱                  | 이름                  | 설명                                       |
| ------------------- | --------------------- | ------------------------------------------ |
| `api`               | `PORT`                | API 포트                                   |
| `api`               | `DATABASE_URL`        | PostgreSQL 주소                            |
| `api`               | `CORS_ORIGINS`        | 호출을 허용할 출처. 쉼표로 구분            |
| `dashboard`, `demo` | `NEXT_PUBLIC_API_URL` | API 주소. 브라우저에 공개되며 빌드 때 고정 |

## 설정 이유

- **pnpm workspace**: 앱은 따로 실행하고 빌드하면서 `packages/shared`의 타입을 함께 쓴다. 작업 도구를 더 얹지 않고 pnpm 명령만 쓴다.
- **shared를 먼저 빌드**: API는 빌드 결과를 Node로 바로 실행하므로 shared도 JavaScript여야 한다. 루트 스크립트가 순서를 맞춘다.
- **TypeScript 6.0**: 7은 typescript-eslint가 아직 지원하지 않는다. `strict`에 더해 `noUncheckedIndexedAccess`로 배열 접근의 `undefined`도 검사한다.
- **ESLint 설정 하나**: 루트에서 전체를 검사하고, Next.js와 React Hooks 규칙은 두 웹 앱에만 적용한다. 포맷은 Prettier가 맡는다.
- **Prisma 7**: 8은 첫 정식 버전이 막 나와 자료가 적다. 7은 접속 주소를 `prisma.config.ts`에서 읽고, 실행 중에는 `@prisma/adapter-pg`로 연결한다. 생성된 코드는 커밋하지 않고 설치할 때 만든다.
- **PostgreSQL 포트 5433**: 기본 포트 5432를 쓰는 다른 프로젝트와 겹치지 않게 한다. 내 컴퓨터에서만 접속할 수 있다.
- **웹 포트 3100, 3101과 API 포트 4100**: 흔히 쓰는 3000번대 앞쪽 포트를 비워 다른 프로젝트와 동시에 켤 수 있게 한다.
- **CORS**: 허용할 출처를 환경변수로 받아 환경마다 코드 수정 없이 바꾼다.
- **`GET /health`**: 데이터베이스에 `SELECT 1`을 보내 확인하고, 실패하면 503을 응답한다.
- **`AGENTS.md`**: `next dev`가 AI 도구용 안내로 자동 생성한다. 지워도 다시 생기므로 그대로 커밋한다.
- **CI**: GitHub Actions에서 `pnpm check`, DB 테스트, e2e 테스트만 실행한다. 배포 단계는 없다.
