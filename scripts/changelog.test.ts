import { expect, test } from 'vitest';
import { createEntry, findEntry, insertEntry } from './changelog.js';

const CHANGELOG = '# 변경 기록\n\n설명\n\n## 0.1.0\n\n첫 버전이다.\n';

const createPullRequest = (number: number, title: string) => {
  return { number, title, url: `https://example.test/pull/${number}` };
};

test('PR 제목의 타입에 따라 나누고 번호 순서로 적는다', () => {
  const entry = createEntry('0.2.0', [
    createPullRequest(13, '[AB-sdk-13]fix: 재시도 간격 수정'),
    createPullRequest(12, '[AB-sdk-12]feat: 새 훅 추가'),
    createPullRequest(11, '[AB-sdk-11]feat: 옵션 추가'),
  ]);

  expect(entry).toBe(
    `## 0.2.0

### 기능 추가

- 옵션 추가 ([#11](https://example.test/pull/11))
- 새 훅 추가 ([#12](https://example.test/pull/12))

### 버그 수정

- 재시도 간격 수정 ([#13](https://example.test/pull/13))
`,
  );
});

test('테스트, 문서, 설정 PR만 있으면 내부 변경이라고 적는다', () => {
  const entry = createEntry('0.1.1', [
    createPullRequest(1, '[AB-sdk-1]test: 테스트 추가'),
    createPullRequest(2, '[AB-sdk-2]docs: 문서 수정'),
    createPullRequest(3, '[AB-sdk-3]chore: 설정 변경'),
  ]);

  expect(entry).toContain('내부만 바뀌었다');
  expect(entry).not.toContain('테스트 추가');
});

test.each(['형식 없는 제목', 'unknown: 형식 없는 제목'])(
  '모르는 형식의 제목 "%s"도 빠뜨리지 않는다',
  (title) => {
    const entry = createEntry('0.1.1', [createPullRequest(1, title)]);

    expect(entry).toContain('### 그 밖의 변경\n\n- 형식 없는 제목 ([#1]');
  },
);

test('새 버전을 이전 버전 위에 넣는다', () => {
  const changelog = insertEntry(CHANGELOG, '## 0.2.0\n\n새 내용\n');

  expect(changelog).toBe(
    '# 변경 기록\n\n설명\n\n## 0.2.0\n\n새 내용\n\n## 0.1.0\n\n첫 버전이다.\n',
  );
  expect(findEntry(changelog, '0.2.0')).toBe('## 0.2.0\n\n새 내용\n\n');
});

test('버전이 정확히 같은 기록만 찾는다', () => {
  expect(findEntry(CHANGELOG, '0.1.0')).toBe('## 0.1.0\n\n첫 버전이다.\n');
  expect(findEntry(CHANGELOG, '0.1')).toBeUndefined();
  expect(findEntry(CHANGELOG, '0.1.00')).toBeUndefined();
});
