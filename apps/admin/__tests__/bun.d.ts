// Ambient type definitions for Bun's native test runner and globals
// Used by tsconfig.test.json to typecheck all test files in apps/admin/__tests__

declare module "bun:test" {
  export type TestFunction = () => void | Promise<void>;
  export interface Describe {
    (name: string, fn: () => void): void;
    only: (name: string, fn: () => void) => void;
    skip: (name: string, fn: () => void) => void;
    todo: (name: string, fn?: () => void) => void;
  }
  export interface Test {
    (name: string, fn: TestFunction): void;
    only: (name: string, fn: TestFunction) => void;
    skip: (name: string, fn: TestFunction) => void;
    todo: (name: string, fn?: TestFunction) => void;
  }
  export const describe: Describe;
  export const test: Test;
  export const it: Test;
  export const beforeAll: (fn: TestFunction) => void;
  export const beforeEach: (fn: TestFunction) => void;
  export const afterAll: (fn: TestFunction) => void;
  export const afterEach: (fn: TestFunction) => void;

  export interface Matchers<T = unknown> {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toBeNull(): void;
    toBeUndefined(): void;
    toBeDefined(): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toBeGreaterThan(expected: number): void;
    toBeLessThan(expected: number): void;
    toContain(expected: unknown): void;
    toThrow(expected?: string | RegExp | Error): void;
    not: Matchers<T>;
  }

  export function expect<T = unknown>(actual: T): Matchers<T>;

  export namespace mock {
    export function module(specifier: string, factory: () => unknown): void;
  }
}

declare namespace Bun {
  export function file(path: string): {
    arrayBuffer(): Promise<ArrayBuffer>;
    text(): Promise<string>;
    json(): Promise<unknown>;
    size: number;
    type: string;
    exists(): Promise<boolean>;
  };
}

