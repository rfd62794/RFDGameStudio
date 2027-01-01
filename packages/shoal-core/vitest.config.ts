// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.ts'],
    exclude: ['tests/goldenRecipe.ts', 'tests/golden/**'],
  },
});
