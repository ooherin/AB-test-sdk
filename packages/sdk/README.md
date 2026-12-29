# @ab-test/sdk

방문자의 실험 그룹을 받아 오고, 노출과 전환을 API 서버로 보내는 브라우저용 SDK다. 런타임 의존성은 없고 React 18 이상이 필요하다.

## 설치

npm에 올리지 않고 GitHub Release에 버전별로 첨부한 tarball(패키지를 묶은 압축 파일)을 설치한다. 쓸 프로젝트에서 실행한다.

```bash
npm install https://github.com/ooherin/AB-test-sdk/releases/download/sdk-v0.1.0/ab-test-sdk-0.1.0.tgz
```

`package.json`에 이 주소가 남으므로 어떤 버전을 쓰는지 알 수 있다. 다른 버전으로 바꿀 때는 주소의 버전 두 곳을 바꿔 다시 설치한다.

- 공개 저장소일 때의 방법이다. 비공개 저장소의 첨부 파일은 로그인 없이 받을 수 없어 이 주소로 설치되지 않는다.
- npm 12부터는 주소로 설치하는 것이 기본으로 막혀 `EALLOWREMOTE` 오류가 난다. 설치하는 프로젝트의 `.npmrc`에 아래 줄을 넣는다. npm 10과 11은 필요 없다.

```ini
allow-remote=root
```

릴리스하기 전에 시험할 때는 이 저장소의 루트에서 직접 만들어 쓸 프로젝트로 복사한다.

```bash
pnpm --filter @ab-test/sdk build
pnpm --filter @ab-test/sdk pack
```

루트에 생긴 파일은 `npm install ./ab-test-sdk-0.1.0.tgz`로 설치한다.

## 버전 관리

버전은 [SemVer](https://semver.org/lang/ko/)를 따른다.

| 올리는 자리 | 언제                               | 예시                                    |
| ----------- | ---------------------------------- | --------------------------------------- |
| patch       | 쓰는 방법은 그대로이고 버그만 고침 | 재시도 간격 오류 수정, 0.1.0 → 0.1.1    |
| minor       | 기존 코드를 그대로 둔 채 기능 추가 | 새 훅이나 선택 옵션 추가, 0.1.1 → 0.2.0 |
| major       | 쓰는 쪽 코드를 고쳐야 함           | 함수 이름 변경이나 삭제, 1.2.0 → 2.0.0  |

1.0.0 전에는 쓰는 쪽 코드를 고쳐야 하는 변경도 minor를 올린다.

새 버전은 `packages/sdk/package.json`의 `version`을 올려 `main`에 합치면 배포된다. SDK를 고치는 PR에서 함께 올려도 되고, 여러 PR을 모은 뒤 따로 올려도 된다.

GitHub Actions가 아직 배포하지 않은 버전인지 확인한 뒤 다음을 한다.

1. SDK를 검사하고 빌드한다. 실패하면 배포하지 않는다.
2. 지난 배포 뒤에 합친 PR 중 SDK를 고친 것의 제목을 모아 `CHANGELOG.md`에 쌓는다.
3. `sdk-v` 뒤에 버전을 붙인 태그와 Release를 만들고 tarball을 첨부한다.

- 변경 기록에는 `feat`, `fix`, `refactor` PR이 들어가고 `test`, `docs`, `chore` PR은 빠진다.
- 직접 설명을 쓰고 싶으면 버전을 올릴 때 `CHANGELOG.md`에 `## 0.2.0`처럼 그 버전의 내용을 넣는다. 그러면 자동으로 만들지 않고 그대로 쓴다.
- 실패한 배포는 Actions의 SDK Release에서 `Run workflow`로 다시 실행한다.
- 올린 버전은 고치지 않고, 수정할 내용은 새 버전으로 낸다.

## Next.js App Router에서 쓰기

클라이언트는 모듈에서 한 번만 만든다. 컴포넌트 안에서 만들면 렌더링할 때마다 새로 생긴다.

```ts
// app/ab-test.ts
import { createABTest } from '@ab-test/sdk';

export const abTest = createABTest({
  apiUrl: process.env.NEXT_PUBLIC_AB_TEST_API_URL ?? 'http://localhost:4100',
});
```

```tsx
// app/ab-test-provider.tsx
'use client';

import { ABTestProvider } from '@ab-test/sdk/react';
import type { ReactNode } from 'react';
import { abTest } from './ab-test';

export const AppABTestProvider = ({ children }: { children: ReactNode }) => {
  return <ABTestProvider client={abTest}>{children}</ABTestProvider>;
};
```

`app/layout.tsx`의 `<body>` 안을 `<AppABTestProvider>`로 감싼다. Provider와 전환 기록에는 같은 `abTest`를 쓴다. 그다음 예약 버튼 문구를 실험한다.

```tsx
// app/reserve-button.tsx
'use client';

import { useExperiment } from '@ab-test/sdk/react';
import { abTest } from './ab-test';

type Props = { reserve: () => Promise<{ ok: boolean }> };

export const ReserveButton = ({ reserve }: Props) => {
  const { variantKey, isLoading, exposureRef } = useExperiment(
    'reserve-button-copy',
  );

  const handleClick = async () => {
    const result = await reserve();
    if (result.ok) abTest.trackConversion('reservation_completed');
  };

  return (
    <button ref={exposureRef} disabled={isLoading} onClick={handleClick}>
      {variantKey === 'seat-now' ? '지금 자리 잡기' : '예약하기'}
    </button>
  );
};
```

- 전환은 버튼을 눌렀을 때가 아니라 서버가 예약을 저장했다고 응답한 뒤에 기록한다.
- 노출은 `exposureRef`를 붙인 요소가 화면에 50% 이상 보일 때 한 번 기록한다. 화면보다 두 배 넘게 큰 요소는 50%를 채울 수 없으니 더 작은 요소에 붙인다.
- API 서버의 `CORS_ORIGINS`에 사이트 주소를 넣어야 한다.

## React 없이 쓰기

```ts
const variantKey = await abTest.getVariant('reserve-button-copy');
abTest.trackExposure('reserve-button-copy');
abTest.trackConversion('reservation_completed');
```

`trackExposure`는 `getVariant`로 그룹을 받은 실험만 기록한다. 이벤트는 1초 동안 모아서 보내고, 페이지를 떠날 때는 바로 보낸다.

## 실패했을 때

| 상황                                    | 동작                                                                  |
| --------------------------------------- | --------------------------------------------------------------------- |
| 할당이 1초(`timeoutMs`)를 넘거나 실패   | `null`을 돌려준다. 기준 화면을 보여주고 노출은 기록하지 않는다        |
| 이벤트 전송이 네트워크 오류, 429, 5xx   | 같은 `eventId`로 1초, 2초, 4초 뒤 다시 보내고, 그래도 실패하면 버린다 |
| 이벤트 전송이 그 밖의 4xx               | 바로 버린다                                                           |
| 이벤트 요청이 10초 동안 응답 없음       | 취소하고 네트워크 오류처럼 다시 보낸다                                |
| `localStorage`를 쓸 수 없음             | 방문자 ID를 메모리에만 둔다. 새로고침하면 다른 방문자가 된다          |
| 서버 렌더링                             | 요청하지 않는다. 방문자 ID는 빈 문자열, 그룹은 `null`이다             |
| 페이지를 닫을 때까지 보내지 못한 이벤트 | 숨겨질 때 한 번 더 보낸다. 그것도 실패하면 사라진다                   |
