#!/usr/bin/env node
// Generate the IR JSON Schema (2020-12) from the TypeScript type source.
//
// Single source of truth: packages/core/src/ir.ts → `IRArtifact`, plus every
// type it references (UINode, ThemeTokens, I18nConfig, …). The TypeScript
// type checker resolves imports and intersections for us, so there is no
// hand-maintained schema to drift.
//
// Outputs:
//   packages/core/schema/ir.schema.json      (for external consumers)
//   packages/core/src/ir-schema.generated.ts (for validateIR at runtime)
//
// Usage: node packages/core/scripts/generate-schema.mjs [--check]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = join(HERE, '..');
const SRC = join(PKG, 'src');
const ENTRY = join(SRC, 'ir.ts');
const ROOT_TYPE = 'IRArtifact';
const CHECK = process.argv.includes('--check');

const SCHEMA_PATH = join(PKG, 'schema', 'ir.schema.json');
const GENERATED_PATH = join(SRC, 'ir-schema.generated.ts');

const F = ts.TypeFlags;
const UNDEFINED_OR_NULL = F.Undefined | F.Null;

const program = ts.createProgram({
  rootNames: [ENTRY],
  options: {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    allowImportingTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
  },
});

const checker = program.getTypeChecker();
const sourceFile = program.getSourceFile(ENTRY);
if (!sourceFile) throw new Error(`cannot load ${ENTRY}`);

const rootDeclaration = sourceFile.statements.find(
  (statement) =>
    (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) &&
    statement.name.text === ROOT_TYPE,
);
if (!rootDeclaration) throw new Error(`cannot find ${ROOT_TYPE} in ${ENTRY}`);

const defs = Object.create(null);

function declaredInRepo(type) {
  const symbol = type.aliasSymbol ?? type.getSymbol();
  if (!symbol) return undefined;
  const name = symbol.getName();
  if (!name || name.startsWith('__')) return undefined;
  const declarations = symbol.declarations ?? [];
  const local = declarations.some((declaration) =>
    declaration.getSourceFile().fileName.startsWith(SRC),
  );
  return local ? name : undefined;
}

function isPrimitive(type) {
  return Boolean(
    type.flags &
      (F.Any |
        F.Unknown |
        F.Never |
        F.String |
        F.Number |
        F.Boolean |
        F.StringLiteral |
        F.NumberLiteral |
        F.BooleanLiteral |
        F.Null |
        F.Undefined),
  );
}

function refFor(name, type) {
  if (defs[name]) return { $ref: `#/$defs/${name}` };
  // Reserve the name first so recursive types terminate on a $ref.
  defs[name] = {};
  defs[name] = body(type);
  return { $ref: `#/$defs/${name}` };
}

function convert(type, hint) {
  if (!type) return {};

  if (type.isStringLiteral()) return { const: type.value };
  if (type.flags & F.NumberLiteral) return { const: type.value };
  if (type.flags & F.BooleanLiteral) return { const: type.intrinsicName === 'true' };

  if (type.flags & F.Any || type.flags & F.Unknown || type.flags & F.Never) return {};
  if (type.flags & F.Null) return { type: 'null' };
  if (type.flags & F.Undefined) return {};
  if (type.flags & F.String) return { type: 'string' };
  if (type.flags & F.Number) return { type: 'number' };
  if (type.flags & F.Boolean) return { type: 'boolean' };

  // Named types must become $defs *before* expanding unions/arrays, otherwise a
  // recursive union such as UINode would be inlined forever.
  const name = declaredInRepo(type);
  if (name && !isPrimitive(type)) return refFor(name, type);

  if (type.isUnion()) return union(type, hint);

  if (checker.isArrayType(type)) {
    const [element] = checker.getTypeArguments(type);
    return { type: 'array', items: convert(element, 'items') };
  }

  return body(type);
}

function union(type, hint) {
  const parts = type.types.filter((part) => !(part.flags & UNDEFINED_OR_NULL));
  if (parts.length === 0) return {};
  if (parts.length === 1) return convert(parts[0], hint);
  if (parts.every((part) => part.isStringLiteral())) {
    return { type: 'string', enum: parts.map((part) => part.value) };
  }
  if (parts.every((part) => part.flags & F.NumberLiteral)) {
    return { type: 'number', enum: parts.map((part) => part.value) };
  }
  return { anyOf: parts.map((part) => convert(part, hint)) };
}

function body(type) {
  if (type.isUnion()) return union(type, undefined);
  if (checker.isArrayType(type)) {
    const [element] = checker.getTypeArguments(type);
    return { type: 'array', items: convert(element, 'items') };
  }
  if (type.flags & F.Object || type.flags & F.Intersection) return object(type);
  return convert(type, undefined);
}

function object(type) {
  const properties = {};
  const required = [];

  for (const property of checker.getPropertiesOfType(type)) {
    const name = property.getName();
    const propertyType =
      checker.getTypeOfPropertyOfType(type, name) ??
      checker.getTypeOfSymbolAtLocation(property, property.valueDeclaration ?? sourceFile);
    properties[name] = convert(propertyType, name);
    if (!(property.flags & ts.SymbolFlags.Optional)) required.push(name);
  }

  const schema = { type: 'object' };
  if (Object.keys(properties).length > 0) schema.properties = properties;
  if (required.length > 0) schema.required = required;

  const index = checker.getIndexInfoOfType(type, ts.IndexKind.String);
  if (index) schema.additionalProperties = convert(index.type, 'additionalProperties');

  return schema;
}

const rootType = checker.getTypeAtLocation(rootDeclaration);
const root = convert(rootType, ROOT_TYPE);

const sortedDefs = {};
for (const name of Object.keys(defs).sort()) sortedDefs[name] = defs[name];

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://linkerframe.dev/schema/ir.schema.json',
  title: 'LinkerFrame IR artifact',
  description:
    'Generated from packages/core/src/ir.ts (IRArtifact) and the types it references. Do not edit by hand; run `npm run schema`.',
  $defs: sortedDefs,
  ...root,
};

const schemaJson = `${JSON.stringify(schema, null, 2)}\n`;

// Keep the generated module stable under Biome: a single JSON string literal is
// not reformatted, whereas a giant object literal is. Escaping backslashes first
// preserves JSON escapes such as \" inside the template literal.
const embeddedJson = JSON.stringify(schema)
  .replace(/\\/g, '\\\\')
  .replace(/`/g, '\\`')
  .replace(/\$\{/g, '\\${');

const generatedTs = `// AUTO-GENERATED by packages/core/scripts/generate-schema.mjs — do not edit by hand.
// Source of truth: packages/core/src/ir.ts (IRArtifact) plus the types it references.
// Regenerate: npm run schema

const SCHEMA_JSON = \`${embeddedJson}\`;

export const IR_SCHEMA: Record<string, unknown> = JSON.parse(SCHEMA_JSON);
`;

function writeOrCheck(path, content) {
  if (CHECK) {
    let existing = '';
    try {
      existing = readFileSync(path, 'utf8');
    } catch {
      existing = '';
    }
    if (existing !== content) {
      throw new Error(`${path} is stale; run: npm run schema`);
    }
    return;
  }
  writeFileSync(path, content, 'utf8');
}

mkdirSync(dirname(SCHEMA_PATH), { recursive: true });
writeOrCheck(SCHEMA_PATH, schemaJson);
writeOrCheck(GENERATED_PATH, generatedTs);

if (!CHECK) {
  const defNames = Object.keys(sortedDefs);
  console.log(`✅ IR schema → ${SCHEMA_PATH}`);
  console.log(`✅ runtime schema → ${GENERATED_PATH}`);
  console.log(`   ${defNames.length} $defs: ${defNames.join(', ')}`);
}
