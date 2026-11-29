import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Run through `npm test` (scripts/vitest.mjs) so the Windows drive-letter issue is avoided.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: [
        'src/lib/scoring.ts',
        'src/lib/shuffle.ts',
        'src/lib/prepare.ts',
        'src/lib/exam.ts',
        'src/lib/storage.ts',
        'src/lib/disclaimer.ts',
        'src/lib/schema.ts',
        'scripts/validate-content.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: {
        // Acceptance criterion: scoring.ts and shuffle.ts are 100% covered (prepare.ts and exam.ts too).
        'src/lib/{scoring,shuffle,prepare,exam}.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
      },
    },
  },
});
