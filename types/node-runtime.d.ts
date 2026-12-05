// Minimal ambient declarations for the Node.js APIs LinkerFrame uses.
//
// The project intentionally keeps its devDependency list to TypeScript, Biome and
// Changesets, so `@types/node` is not installed. These declarations cover exactly
// the surface used by packages/, demo/ and tests/ and are checked by `tsc`.
// If the project ever starts using a broader Node API, extend this file (or adopt
// @types/node and remove it) instead of sprinkling `any`.

declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
  export function writeFileSync(
    path: string,
    data: string,
    options?: { encoding?: string } | string,
  ): void;
  export function readFileSync(path: string, options: { encoding: 'utf8' } | 'utf8'): string;
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
}

declare module 'node:path' {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function dirname(path: string): string;
  export function extname(path: string): string;
  export function relative(from: string, to: string): string;
  export const sep: string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
  export function pathToFileURL(path: string): URL;
}

declare module 'node:os' {
  export function tmpdir(): string;
}

declare module 'node:http' {
  export interface IncomingMessage {
    url?: string;
    method?: string;
  }

  export interface ServerResponse {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(body?: string): void;
  }

  export interface Server {
    listen(port: number, hostname: string, callback?: () => void): void;
    close(callback?: () => void): void;
    address(): { port: number } | string | null;
  }

  export function createServer(
    handler: (req: IncomingMessage, res: ServerResponse) => void,
  ): Server;
}

declare module 'node:child_process' {
  export interface SpawnSyncReturns {
    status: number | null;
    stdout: string;
    stderr: string;
    signal: string | null;
  }

  export function spawnSync(
    command: string,
    args?: readonly string[],
    options?: {
      cwd?: string;
      encoding?: 'utf8';
      env?: Record<string, string | undefined>;
      timeout?: number;
      maxBuffer?: number;
    },
  ): SpawnSyncReturns;
}

declare module 'node:test' {
  export interface TestContext {
    skip(message?: string): void;
  }

  export default function test(
    name: string,
    fn: (context: TestContext) => void | Promise<void>,
  ): void;
}

declare module 'node:assert/strict' {
  interface AssertStrict {
    equal(actual: unknown, expected: unknown, message?: string): void;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    ok(value: unknown, message?: string): asserts value;
    match(value: string, regexp: RegExp, message?: string): void;
    rejects(
      fn: () => unknown,
      expected?: RegExp | Error | ((error: unknown) => boolean),
      message?: string,
    ): Promise<void>;
    throws(
      fn: () => unknown,
      expected?: RegExp | Error | ((error: unknown) => boolean),
      message?: string,
    ): void;
  }

  const assert: AssertStrict;
  export default assert;
}

declare class URL {
  constructor(input: string, base?: string | URL);
  readonly href: string;
  readonly pathname: string;
  readonly hostname: string;
}

interface ImportMeta {
  readonly url: string;
  readonly dirname: string;
  readonly main: boolean;
}

declare const process: {
  argv: string[];
  execPath: string;
  exitCode?: number;
  env: Record<string, string | undefined>;
  platform: string;
  cwd(): string;
  exit(code?: number): never;
  stdout: { write(text: string): boolean };
  stderr: { write(text: string): boolean };
};

declare function setTimeout(callback: () => void, ms?: number): unknown;

declare interface Response {
  status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

declare function fetch(input: string, init?: Record<string, unknown>): Promise<Response>;

declare const console: {
  log(...data: unknown[]): void;
  error(...data: unknown[]): void;
  warn(...data: unknown[]): void;
};
