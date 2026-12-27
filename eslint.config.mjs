import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

/** @type {import('eslint').Linter.Config[]} */
const eslintConfig = [
  {
    ignores: [
      '.next/**',
      '.next-dev/**',
      'node_modules/**',
      'out/**',
      'build/**',
      '_backups/**',
      'data/**',
      'templates/**',
      'Upto2026/**',
      'IPL_2027_VERIFIED_DATASET_V2_2/**',
      'scripts/mega-auction-2027/generated-client/**',
      'public/**',
      'prisma/**',
      'next-env.d.ts',
    ],
  },
  ...nextCoreWebVitals,
  {
    files: ['src/**/*.{js,jsx,ts,tsx,mjs}'],
    rules: {
      // Newly introduced React Compiler rules in eslint-plugin-react-hooks@7.1.1.
      // React Compiler is not enabled in this repo; surfaced as warnings rather
      // than errors to avoid unrelated refactors during this security upgrade.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
    },
  },
];

export default eslintConfig;
