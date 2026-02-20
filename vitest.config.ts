import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    // Test environment
    environment: 'node',
    
    // Global test setup
    globals: true,
    
    // Setup file
    setupFiles: ['./src/tests/setup.ts'],
    
    // Include patterns
    include: ['src/tests/**/*.test.ts'],
    
    // Exclude patterns
    exclude: ['node_modules', '.next', 'dist'],
    
    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      include: ['src/domain/**/*.ts', 'src/services/**/*.ts'],
      exclude: [
        'src/**/*.types.ts',
        'src/**/*.d.ts',
        'src/tests/**',
      ],
      thresholds: {
        global: {
          branches: 70,
          functions: 70,
          lines: 70,
          statements: 70,
        },
      },
    },
    
    // Timeout for tests
    testTimeout: 10000,
    
    // Hooks timeout
    hookTimeout: 10000,
    
    // Run tests in sequence within a file
    sequence: {
      shuffle: false,
    },
    
    // Reporter configuration
    reporters: ['default'],
    
    // Type checking
    typecheck: {
      enabled: true,
      tsconfig: './tsconfig.json',
    },
  },
  
  // Path aliases matching tsconfig
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
