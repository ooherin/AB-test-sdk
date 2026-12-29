import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/dist/**',
    '**/.next/**',
    '**/next-env.d.ts',
    'apps/api/src/generated/**',
    'playwright-report/**',
    'test-results/**',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      'logical-assignment-operators': ['error', 'never'],
      'func-style': ['error', 'expression'],
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'never' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(ReturnStatement > ObjectExpression, ArrowFunctionExpression > ObjectExpression.body) > Property > :matches(ArrowFunctionExpression, FunctionExpression).value',
          message:
            '반환하는 객체 안에서 함수를 정의하지 마세요. 위에서 const로 선언하고 이름만 반환하세요.',
        },
      ],
    },
  },
  {
    files: ['apps/{dashboard,demo}/**/*.{ts,tsx}'],
    extends: [
      nextPlugin.configs['core-web-vitals'],
      reactHooks.configs.flat.recommended,
    ],
    settings: {
      next: { rootDir: ['apps/dashboard', 'apps/demo'] },
    },
  },
);
