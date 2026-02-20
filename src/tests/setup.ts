// ===========================================
// Test Setup - Global Configuration
// ===========================================
// Vitest global setup file
// ===========================================

import { beforeEach, afterEach, vi } from 'vitest';
import { resetIdCounter } from './utils/test-helpers';

// ===========================================
// Global Mocks
// ===========================================

// Mock environment variables
vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/test');
vi.stubEnv('NEXTAUTH_SECRET', 'test-secret');
vi.stubEnv('NEXTAUTH_URL', 'http://localhost:3000');
vi.stubEnv('OPENAI_API_KEY', 'test-api-key');
vi.stubEnv('RAZORPAY_KEY_ID', 'test-razorpay-key');
vi.stubEnv('RAZORPAY_KEY_SECRET', 'test-razorpay-secret');

// ===========================================
// Global Hooks
// ===========================================

beforeEach(() => {
  // Reset mock counters
  resetIdCounter();
  
  // Clear all mocks
  vi.clearAllMocks();
  
  // Reset timers if fake timers were used
  vi.useRealTimers();
});

afterEach(() => {
  // Restore all mocks
  vi.restoreAllMocks();
});

// ===========================================
// Global Type Extensions
// ===========================================

// Extend Vitest matchers if needed
declare module 'vitest' {
  interface Assertion<T = any> {
    // Custom matchers can be added here
    toBeValidGSTIN(): T;
    toBeValidPAN(): T;
  }
}

// Custom matcher implementations
// expect.extend({
//   toBeValidGSTIN(received: string) {
//     const regex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
//     const pass = regex.test(received);
//     return {
//       pass,
//       message: () =>
//         pass
//           ? `expected ${received} not to be a valid GSTIN`
//           : `expected ${received} to be a valid GSTIN`,
//     };
//   },
//   toBeValidPAN(received: string) {
//     const regex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
//     const pass = regex.test(received);
//     return {
//       pass,
//       message: () =>
//         pass
//           ? `expected ${received} not to be a valid PAN`
//           : `expected ${received} to be a valid PAN`,
//     };
//   },
// });

// ===========================================
// Console Suppression (for cleaner test output)
// ===========================================

// Optionally suppress console logs during tests
// const originalConsole = { ...console };
// beforeEach(() => {
//   console.log = vi.fn();
//   console.info = vi.fn();
//   console.warn = vi.fn();
// });
// afterEach(() => {
//   console.log = originalConsole.log;
//   console.info = originalConsole.info;
//   console.warn = originalConsole.warn;
// });
