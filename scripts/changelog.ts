export type PullRequest = { number: number; title: string; url: string };

const SECTIONS = [
  { heading: '기능 추가', types: ['feat'] },
  { heading: '버그 수정', types: ['fix'] },
  { heading: '그 밖의 변경', types: ['refactor', 'perf'] },
];
const HIDDEN_TYPES = ['test', 'docs', 'chore', 'ci', 'build', 'style'];

const parseTitle = (title: string): { type: string; description: string } => {
  const match = /^(?:\[[^\]]*\])?\s*([a-z]+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(
    title,
  );

  // 형식이 다른 제목도 빠뜨리지 않고 '그 밖의 변경'에 넣는다
  return {
    type: match?.[1] ?? 'refactor',
    description: match?.[2] ?? title,
  };
};

export const createEntry = (
  version: string,
  pullRequests: PullRequest[],
): string => {
  const changes = pullRequests
    .toSorted((a, b) => a.number - b.number)
    .map(({ number, title, url }) => {
      const { type, description } = parseTitle(title);
      const knownType = SECTIONS.some(({ types }) => types.includes(type));

      return {
        type: knownType || HIDDEN_TYPES.includes(type) ? type : 'refactor',
        line: `- ${description} ([#${number}](${url}))`,
      };
    });

  const sections = SECTIONS.flatMap(({ heading, types }) => {
    const lines = changes
      .filter(({ type }) => types.includes(type))
      .map(({ line }) => line);

    return lines.length > 0 ? [`### ${heading}\n\n${lines.join('\n')}`] : [];
  });
  const body =
    sections.length > 0
      ? sections.join('\n\n')
      : '사용 방법과 동작은 그대로이고 내부만 바뀌었다.';

  return `## ${version}\n\n${body}\n`;
};

export const findEntry = (
  changelog: string,
  version: string,
): string | undefined => {
  return changelog
    .split(/^(?=## )/m)
    .find((entry) => entry.split('\n')[0]?.trim() === `## ${version}`);
};

export const insertEntry = (changelog: string, entry: string): string => {
  const index = changelog.search(/^## /m);
  if (index === -1) return `${changelog.trimEnd()}\n\n${entry}`;

  return `${changelog.slice(0, index)}${entry}\n${changelog.slice(index)}`;
};
