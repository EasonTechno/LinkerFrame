// IR 契约测试：schema 由类型源生成、真实 demo 产物通过校验、三个反例、版本迁移。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compile, IR_VERSION, migrateIR, validateIR } from '../packages/core/src/index.ts';
import { IR_SCHEMA } from '../packages/core/src/ir-schema.generated.ts';
import { dashboard } from '../demo/backend/pages/dashboard.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCHEMA_PATH = join(ROOT, 'packages/core/schema/ir.schema.json');
const DEMO_IR_PATH = join(ROOT, 'demo/web/page.ir.json');

function demoIr(): Record<string, unknown> {
  return JSON.parse(readFileSync(DEMO_IR_PATH, 'utf8')) as Record<string, unknown>;
}

test('ir.schema.json 已提交，且与运行时生成的 IR_SCHEMA 完全一致', () => {
  const onDisk = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')) as unknown;
  assert.deepEqual(onDisk, IR_SCHEMA);
  assert.equal(
    (onDisk as { $schema?: string }).$schema,
    'https://json-schema.org/draft/2020-12/schema',
  );
  assert.ok((onDisk as { $defs?: Record<string, unknown> }).$defs?.UINode, '应包含 UINode 定义');
  assert.ok(
    (onDisk as { $defs?: Record<string, unknown> }).$defs?.ThemeTokens,
    '应包含 ThemeTokens 定义',
  );
});

test('真实 demo 产物与 compile() 产物都能通过 schema 校验', () => {
  assert.deepEqual(validateIR(demoIr()), { ok: true, diagnostics: [] });
  assert.deepEqual(validateIR(compile(dashboard())), { ok: true, diagnostics: [] });
});

test('反例 1：缺少必填字段 route → LF3001', () => {
  const ir = demoIr();
  delete ir.route;
  const result = validateIR(ir);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'LF3001');
  assert.equal(result.diagnostics[0].path, 'route');
});

test('反例 2：nodeCount 类型错误 → LF3002', () => {
  const ir = demoIr();
  ir.nodeCount = '10';
  const result = validateIR(ir);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'LF3002');
  assert.equal(result.diagnostics[0].path, 'nodeCount');
});

test('反例 3：未知节点 kind → LF3003，并列出允许值', () => {
  const ir = demoIr();
  const spec = ir.spec as { children: { kind: string }[] };
  spec.children[0].kind = 'mystery';
  const result = validateIR(ir);
  assert.equal(result.ok, false);
  const issue = result.diagnostics.find((d) => d.path === 'spec.children[0].kind');
  assert.ok(issue);
  assert.equal(issue.code, 'LF3003');
  assert.match(issue.message, /未知节点类型 "mystery"/);
  assert.match(issue.message, /screen \| header/);
});

test('validateIR：未知新版本给 LF3103 与支持版本列表', () => {
  const ir = { ...demoIr(), irVersion: IR_VERSION + 1 };
  const result = validateIR(ir);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'LF3103');
  assert.match(result.diagnostics[0].message, /当前支持版本：1/);
});

test('migrateIR：当前版本原样返回；缺 irVersion 的历史产物迁移到 v1', () => {
  const current = demoIr();
  assert.equal(migrateIR(current).irVersion, IR_VERSION);

  const legacy = demoIr();
  delete legacy.irVersion;
  const migrated = migrateIR(legacy);
  assert.equal(migrated.irVersion, IR_VERSION);
  assert.equal(migrated.route, 'dashboard');
  assert.equal(migrated.nodeCount, legacy.nodeCount);
  assert.equal(validateIR(migrated).ok, true);
});

test('migrateIR：未来版本抛出 IRMigrationError（LF3103 + supportedVersions）', () => {
  const future = { ...demoIr(), irVersion: IR_VERSION + 1 };
  assert.throws(
    () => migrateIR(future),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.name, 'IRMigrationError');
      const migration = err as Error & {
        diagnostics: { code: string }[];
        supportedVersions: number[];
      };
      assert.equal(migration.diagnostics[0].code, 'LF3103');
      assert.deepEqual(migration.supportedVersions, [IR_VERSION]);
      return true;
    },
  );
});

test('migrateIR：非法版本类型抛出 LF3101', () => {
  assert.throws(
    () => migrateIR({ ...demoIr(), irVersion: '1' }),
    (err: unknown) => (err as { diagnostics: { code: string }[] }).diagnostics[0].code === 'LF3101',
  );
});
