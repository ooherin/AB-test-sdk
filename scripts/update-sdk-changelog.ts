// 새 SDK 버전의 변경 기록을 CHANGELOG.md에 쌓고, 그 내용을 릴리스 설명 파일로 저장한다.
// 사용법: node scripts/update-sdk-changelog.ts <버전> <릴리스 설명 파일>
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  createEntry,
  findEntry,
  insertEntry,
  type PullRequest,
} from './changelog.ts';

const CHANGELOG_PATH = 'packages/sdk/CHANGELOG.md';

const run = (command: string, args: string[]): string => {
  return execFileSync(command, args, { encoding: 'utf8' }).trim();
};

const getLines = (output: string): string[] => {
  return output.split('\n').filter((line) => line !== '');
};

const getCommitsSinceLastRelease = (): string[] => {
  const [lastTag] = getLines(
    run('git', [
      'tag',
      '--list',
      'sdk-v*',
      '--merged=HEAD',
      '--sort=-version:refname',
    ]),
  );
  const range = lastTag ? `${lastTag}..HEAD` : 'HEAD';

  return getLines(run('git', ['rev-list', range, '--', 'packages/sdk']));
};

const getMergedPullRequests = (commit: string): PullRequest[] => {
  const output = run('gh', [
    'api',
    `repos/{owner}/{repo}/commits/${commit}/pulls`,
    '--jq',
    '.[] | select(.merged_at != null) | {number, title, url: .html_url}',
  ]);

  return getLines(output).map((line): PullRequest => JSON.parse(line));
};

const [version, notesPath] = process.argv.slice(2);
if (!version || !notesPath) {
  throw new Error('버전과 릴리스 설명 파일 경로가 필요합니다.');
}

const changelog = readFileSync(CHANGELOG_PATH, 'utf8');
const writtenEntry = findEntry(changelog, version);

if (writtenEntry) {
  // 직접 써 둔 기록이 있으면 그대로 쓴다
  writeFileSync(notesPath, writtenEntry);
} else {
  const pullRequests = new Map(
    getCommitsSinceLastRelease()
      .flatMap(getMergedPullRequests)
      .map((pullRequest) => [pullRequest.number, pullRequest]),
  );
  const entry = createEntry(version, [...pullRequests.values()]);
  writeFileSync(CHANGELOG_PATH, insertEntry(changelog, entry));
  writeFileSync(notesPath, entry);
}
