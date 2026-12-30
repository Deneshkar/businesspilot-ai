import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'tests/authorization.test.ts',
      'tests/phase6.test.ts',
      'tests/phase7.test.ts',
      'tests/phase8.test.ts',
    ],
    fileParallelism: false,
    hookTimeout: 120000,
    testTimeout: 60000,
    env: {
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
      GROQ_API_KEY: 'test-groq-key',
      MONGOMS_VERSION: '6.0.14',
    },
  },
})
