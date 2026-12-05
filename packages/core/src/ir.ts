// LinkerFrame · IR 契约 —— 序列化产物类型、JSON Schema 校验与版本迁移
//
// IRArtifact 是「编译产物落盘后」的权威形状：schema 由它（及其引用的类型）
// 通过 scripts/generate-schema.mjs 单一来源生成，不手抄。
// validateIR 针对生成的 schema 做运行时校验；migrateIR 负责旧版本 → 当前版本。

import {
  type Diagnostic,
  DiagnosticCodes,
  DiagnosticError,
  diagnostic,
  formatDiagnostics,
} from './diagnostics.ts';
import { IR_SCHEMA } from './ir-schema.generated.ts';
import { IR_VERSION, type IRVersion } from './spec.ts';
import type { CapabilityDeclaration, I18nConfig, LifecycleHooks, UINode } from './spec.ts';
import type { ThemeTokens } from './tokens.ts';

/**
 * 序列化后的 IR 契约。createdAt 可省略：审计快照为了可复现会去掉它，
 * 而 compile() 的返回值（CompiledPage）总是带上。
 */
export interface IRArtifact {
  /** IR 契约版本；未知新版本必须显式报错，而不是猜测结构 */
  irVersion: IRVersion;
  route: string;
  theme: ThemeTokens;
  spec: UINode;
  nodeCount: number;
  /** ISO-8601 时间戳；审计快照可省略 */
  createdAt?: string;
  i18n?: I18nConfig;
  /** 应用能力清单（可选）：运行时据此校验 call 是否越权 */
  capabilities?: CapabilityDeclaration;
  /** 页面生命周期声明位（可选） */
  lifecycle?: LifecycleHooks;
}

/** validateIR 的结果：ok 为 true 时 diagnostics 必为空 */
export interface IRValidationResult {
  ok: boolean;
  diagnostics: Diagnostic[];
}

/** 当前实现支持的 IR 版本列表（用于错误信息，便于调用方判断） */
export const SUPPORTED_IR_VERSIONS: readonly number[] = [IR_VERSION];

/** 版本迁移错误：始终带 code 与 supportedVersions */
export class IRMigrationError extends DiagnosticError {
  readonly supportedVersions: readonly number[];

  constructor(issue: Diagnostic, supportedVersions: readonly number[] = SUPPORTED_IR_VERSIONS) {
    super(issue.message, [issue]);
    this.name = 'IRMigrationError';
    this.supportedVersions = supportedVersions;
  }
}

type JSONSchema = boolean | Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function childPath(path: string, key: string): string {
  return path ? `${path}.${key}` : key;
}

function asSchema(value: unknown): JSONSchema | undefined {
  return typeof value === 'boolean' || isRecord(value) ? (value as JSONSchema) : undefined;
}

function resolveRef(ref: string): JSONSchema | undefined {
  if (!ref.startsWith('#/')) return undefined;
  let current: unknown = IR_SCHEMA;
  for (const raw of ref.slice(2).split('/')) {
    if (!isRecord(current)) return undefined;
    const key = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    current = current[key];
  }
  return asSchema(current);
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function typeMatches(value: unknown, type: string): boolean {
  switch (type) {
    case 'object':
      return isRecord(value);
    case 'array':
      return Array.isArray(value);
    case 'string':
      return typeof value === 'string';
    case 'number':
    case 'integer':
      return typeof value === 'number' && (type === 'number' || Number.isInteger(value));
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return true;
  }
}

function matchesType(value: unknown, type: unknown): boolean {
  if (Array.isArray(type)) return type.some((t) => typeof t === 'string' && typeMatches(value, t));
  return typeof type === 'string' ? typeMatches(value, type) : true;
}

/** 解析 $ref 直到拿到带约束的 schema（用于挑选 anyOf 分支） */
function deref(schema: JSONSchema | undefined): Record<string, unknown> | undefined {
  if (!isRecord(schema)) return undefined;
  if (typeof schema.$ref === 'string') return deref(resolveRef(schema.$ref));
  return schema;
}

function kindConstOf(schema: JSONSchema | undefined): unknown {
  const resolved = deref(schema);
  if (!resolved || !isRecord(resolved.properties)) return undefined;
  const kind = resolved.properties.kind;
  return isRecord(kind) && Object.hasOwn(kind, 'const') ? kind.const : undefined;
}

/**
 * 校验一个值。诊断写入 out，路径以 JSON 属性 / 数组下标表示。
 * 只实现本仓库生成 schema 用到的关键字：$ref / type / required / properties /
 * additionalProperties / items / anyOf / const / enum / minimum。
 */
function validateSchema(
  value: unknown,
  schema: JSONSchema | undefined,
  path: string,
  out: Diagnostic[],
): void {
  if (schema === true || schema === undefined) return;
  if (schema === false) {
    out.push(
      diagnostic(
        DiagnosticCodes.SCHEMA_TYPE,
        'error',
        path,
        `不允许出现该字段（收到 ${JSON.stringify(value)}）`,
      ),
    );
    return;
  }

  const s = schema as Record<string, unknown>;

  if (typeof s.$ref === 'string') {
    validateSchema(value, resolveRef(s.$ref), path, out);
    return;
  }

  if (Array.isArray(s.anyOf)) {
    validateAnyOf(value, s.anyOf, path, out);
    return;
  }

  if (Object.hasOwn(s, 'const') && !sameJson(value, s.const)) {
    if (path.endsWith('.kind') || path === 'kind') {
      out.push(
        diagnostic(
          DiagnosticCodes.SCHEMA_ENUM,
          'error',
          path,
          `未知节点类型 ${JSON.stringify(value)}`,
        ),
      );
    } else {
      out.push(
        diagnostic(
          DiagnosticCodes.SCHEMA_ENUM,
          'error',
          path,
          `值 ${JSON.stringify(value)} 不符合常量 ${JSON.stringify(s.const)}`,
        ),
      );
    }
    return;
  }

  if (Array.isArray(s.enum) && !s.enum.some((item) => sameJson(value, item))) {
    out.push(
      diagnostic(
        DiagnosticCodes.SCHEMA_ENUM,
        'error',
        path,
        `值 ${JSON.stringify(value)} 不在允许的枚举中：${s.enum.map((v) => JSON.stringify(v)).join(' | ')}`,
      ),
    );
    return;
  }

  if (Object.hasOwn(s, 'type') && !matchesType(value, s.type)) {
    out.push(
      diagnostic(
        DiagnosticCodes.SCHEMA_TYPE,
        'error',
        path,
        `期望类型 ${JSON.stringify(s.type)}，实际是 ${describeType(value)}`,
      ),
    );
    return;
  }

  if (typeof s.minimum === 'number' && typeof value === 'number' && value < s.minimum) {
    out.push(
      diagnostic(DiagnosticCodes.SCHEMA_TYPE, 'error', path, `值 ${value} 小于最小值 ${s.minimum}`),
    );
    return;
  }

  if (isRecord(value)) {
    const properties = isRecord(s.properties) ? s.properties : {};
    const required = Array.isArray(s.required)
      ? s.required.filter((k) => typeof k === 'string')
      : [];

    for (const key of required) {
      if (!Object.hasOwn(value, key)) {
        out.push(
          diagnostic(
            DiagnosticCodes.SCHEMA_REQUIRED,
            'error',
            childPath(path, key),
            `缺少必填字段 "${key}"`,
          ),
        );
      }
    }

    for (const [key, propertySchema] of Object.entries(properties)) {
      if (!Object.hasOwn(value, key)) continue;
      validateSchema(value[key], asSchema(propertySchema), childPath(path, key), out);
    }

    if (s.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(properties, key)) {
          out.push(
            diagnostic(
              DiagnosticCodes.SCHEMA_ADDITIONAL,
              'error',
              childPath(path, key),
              `不允许的额外字段 "${key}"`,
            ),
          );
        }
      }
    } else if (isRecord(s.additionalProperties)) {
      for (const key of Object.keys(value)) {
        if (Object.hasOwn(properties, key)) continue;
        validateSchema(value[key], s.additionalProperties as JSONSchema, childPath(path, key), out);
      }
    }
  }

  if (Array.isArray(value) && s.items !== undefined) {
    const itemSchema = asSchema(s.items);
    value.forEach((item, index) => {
      validateSchema(item, itemSchema, `${path}[${index}]`, out);
    });
  }
}

function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/** anyOf 分支选择：优先 kind 匹配的分支，其次类型匹配、错误最少的分支 */
function validateAnyOf(value: unknown, branches: unknown[], path: string, out: Diagnostic[]): void {
  const candidates: { branch: JSONSchema | undefined; errors: Diagnostic[] }[] = [];

  for (const raw of branches) {
    const branch = asSchema(raw);
    const errors: Diagnostic[] = [];
    validateSchema(value, branch, path, errors);
    if (errors.length === 0) return;
    candidates.push({ branch, errors });
  }

  if (candidates.length === 0) return;

  const actualKind = isRecord(value) ? value.kind : undefined;
  const kindPath = childPath(path, 'kind');
  const kindMatches = candidates.filter(({ branch }) => kindConstOf(branch) === actualKind);

  if (kindMatches.length === 0 && actualKind !== undefined) {
    const allowed = candidates
      .map(({ branch }) => kindConstOf(branch))
      .filter((k): k is string => typeof k === 'string');
    const allFailedOnKind = candidates.every(({ errors }) =>
      errors.some((e) => e.code === DiagnosticCodes.SCHEMA_ENUM && e.path === kindPath),
    );
    if (allFailedOnKind && allowed.length > 0) {
      out.push(
        diagnostic(
          DiagnosticCodes.SCHEMA_ENUM,
          'error',
          kindPath,
          `未知节点类型 ${JSON.stringify(actualKind)}（允许：${allowed.join(' | ')}）`,
        ),
      );
      return;
    }
  }

  const pool = kindMatches.length > 0 ? kindMatches : candidates;
  const typeMatchesValue = pool.filter(({ branch }) => {
    const resolved = deref(branch);
    return resolved && matchesType(value, resolved.type);
  });
  const ranked = (typeMatchesValue.length > 0 ? typeMatchesValue : pool).sort(
    (a, b) => a.errors.length - b.errors.length,
  );
  out.push(...ranked[0].errors);
}

/** 版本预检：返回可继续校验的版本，或一条明确的版本诊断 */
function inspectVersion(input: unknown): { version?: number; issue?: Diagnostic } {
  if (!isRecord(input)) {
    return {
      issue: diagnostic(DiagnosticCodes.IR_VERSION_INVALID, 'error', '$', 'IR 必须是 JSON 对象'),
    };
  }

  const raw = input.irVersion;
  if (raw === undefined) {
    return {
      issue: diagnostic(
        DiagnosticCodes.IR_VERSION_INVALID,
        'error',
        'irVersion',
        `缺少 irVersion 字段；当前支持版本：${SUPPORTED_IR_VERSIONS.join(' | ')}（旧版本可用 migrateIR 迁移）`,
      ),
    };
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    return {
      issue: diagnostic(
        DiagnosticCodes.IR_VERSION_INVALID,
        'error',
        'irVersion',
        `irVersion 必须是非负整数，收到 ${JSON.stringify(raw)}；当前支持版本：${SUPPORTED_IR_VERSIONS.join(' | ')}`,
      ),
    };
  }
  if (raw > IR_VERSION) {
    return {
      issue: diagnostic(
        DiagnosticCodes.IR_VERSION_TOO_NEW,
        'error',
        'irVersion',
        `不支持的 IR 版本 ${raw}；当前支持版本：${SUPPORTED_IR_VERSIONS.join(' | ')}`,
      ),
    };
  }
  if (raw < IR_VERSION) {
    return {
      issue: diagnostic(
        DiagnosticCodes.IR_VERSION_UNSUPPORTED,
        'error',
        'irVersion',
        `不支持的 IR 版本 ${raw}；当前支持版本：${SUPPORTED_IR_VERSIONS.join(' | ')}（请先调用 migrateIR）`,
      ),
    };
  }
  return { version: raw };
}

/**
 * 按生成的 JSON Schema 校验一份 IR。
 * 不抛错：版本错误与结构错误都通过 diagnostics 返回，便于 CLI 一次性输出。
 */
export function validateIR(input: unknown): IRValidationResult {
  const { issue } = inspectVersion(input);
  if (issue) return { ok: false, diagnostics: [issue] };

  const diagnostics: Diagnostic[] = [];
  validateSchema(input, IR_SCHEMA as JSONSchema, '', diagnostics);
  return { ok: diagnostics.length === 0, diagnostics };
}

interface Migration {
  from: number;
  to: number;
  migrate: (ir: Record<string, unknown>) => Record<string, unknown>;
}

function countNodes(spec: unknown): number {
  if (!isRecord(spec)) return 0;
  const children = Array.isArray(spec.children) ? spec.children : [];
  return 1 + children.reduce((total: number, child) => total + countNodes(child), 0);
}

/**
 * 版本迁移注册表。每项只负责 from → to 一次升级，按序执行。
 * v0 代表「IR 尚未带版本号」的历史产物：补 irVersion 与可推导的 nodeCount。
 */
const MIGRATIONS: readonly Migration[] = [
  {
    from: 0,
    to: 1,
    migrate: (ir) => ({
      ...ir,
      irVersion: 1,
      nodeCount: typeof ir.nodeCount === 'number' ? ir.nodeCount : countNodes(ir.spec),
    }),
  },
];

/**
 * 把任意版本的 IR 迁移到当前版本。
 * - 缺 irVersion 视为 v0（历史产物）并迁移；
 * - 高于当前版本 → IRMigrationError（LF3103，带 supportedVersions）；
 * - 无迁移路径 → IRMigrationError（LF3102，带 supportedVersions）；
 * - 迁移结果必须通过 schema 校验，否则抛出带诊断列表的错误。
 */
export function migrateIR(input: unknown): IRArtifact {
  if (!isRecord(input)) {
    throw new IRMigrationError(
      diagnostic(DiagnosticCodes.IR_VERSION_INVALID, 'error', '$', 'IR 必须是 JSON 对象'),
    );
  }

  const raw = input.irVersion;
  let version: number;
  if (raw === undefined) {
    version = 0;
  } else if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0) {
    version = raw;
  } else {
    throw new IRMigrationError(
      diagnostic(
        DiagnosticCodes.IR_VERSION_INVALID,
        'error',
        'irVersion',
        `irVersion 必须是非负整数，收到 ${JSON.stringify(raw)}`,
      ),
    );
  }

  if (version > IR_VERSION) {
    throw new IRMigrationError(
      diagnostic(
        DiagnosticCodes.IR_VERSION_TOO_NEW,
        'error',
        'irVersion',
        `不支持的 IR 版本 ${version}；当前支持版本：${SUPPORTED_IR_VERSIONS.join(' | ')}`,
      ),
    );
  }

  let current: Record<string, unknown> = { ...input };
  while (version < IR_VERSION) {
    const migration = MIGRATIONS.find((m) => m.from === version);
    if (!migration) {
      throw new IRMigrationError(
        diagnostic(
          DiagnosticCodes.IR_VERSION_UNSUPPORTED,
          'error',
          'irVersion',
          `不支持的 IR 版本 ${version}；当前支持版本：${SUPPORTED_IR_VERSIONS.join(' | ')}`,
        ),
      );
    }
    current = migration.migrate(current);
    version = migration.to;
  }
  current.irVersion = IR_VERSION;

  const result = validateIR(current);
  if (!result.ok) {
    throw new DiagnosticError(
      `migrateIR(): 迁移后的 IR 未通过 schema 校验\n${formatDiagnostics(result.diagnostics)}`,
      result.diagnostics,
    );
  }
  return current as unknown as IRArtifact;
}
