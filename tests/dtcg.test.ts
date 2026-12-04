// DTCG 与令牌质量测试：往返等价、alias 链、循环、extends 覆盖、对比度数值。
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkContrast,
  contrastRatio,
  exportDTCG,
  extendTheme,
  importDTCG,
  themes,
  type ThemeTokens,
} from '../packages/core/src/index.ts';

function errorCode(err: unknown): string | undefined {
  return (err as { diagnostics?: { code: string }[] }).diagnostics?.[0]?.code;
}

test('exportDTCG → importDTCG 往返等价（四套内置主题，含 name）', () => {
  for (const theme of Object.values(themes)) {
    const roundTripped = importDTCG(exportDTCG(theme));
    assert.deepEqual(roundTripped, theme, `${theme.name} 往返后应完全一致`);
  }
});

test('alias 链：color.brand → color.scale.500 → color.scale.600', () => {
  const document = {
    $extensions: { 'com.linkerframe.theme': { name: 'alias-chain', extends: 'light' } },
    color: {
      brand: { $value: '{color.scale.500}' },
      scale: {
        500: { $value: '{color.scale.600}' },
        600: { $value: '#123456' },
      },
    },
  };
  const theme = importDTCG(document);
  assert.equal(theme.color.brand, '#123456');
  assert.equal(theme.name, 'alias-chain');
  // 未覆盖的字段从 light 继承
  assert.equal(theme.color.bg, themes.light.color.bg);
  assert.deepEqual(theme.radius, themes.light.radius);
});

test('alias 循环：抛 DTCGError / LF5001', () => {
  const document = {
    $extensions: { 'com.linkerframe.theme': { extends: 'light' } },
    color: {
      brand: { $value: '{color.a}' },
      a: { $value: '{color.b}' },
      b: { $value: '{color.a}' },
    },
  };
  assert.throws(
    () => importDTCG(document),
    (err: unknown) => {
      assert.equal(errorCode(err), 'LF5001');
      assert.match((err as Error).message, /alias 循环/);
      return true;
    },
  );
});

test('alias 指向不存在的 token：LF5002', () => {
  const document = {
    $extensions: { 'com.linkerframe.theme': { extends: 'light' } },
    color: { brand: { $value: '{color.nope}' } },
  };
  assert.throws(
    () => importDTCG(document),
    (err) => errorCode(err) === 'LF5002',
  );
});

test('extends 继承与覆盖：只覆盖 color.brand，其余沿用 light', () => {
  const document = {
    $extensions: { 'com.linkerframe.theme': { name: 'custom', extends: 'light' } },
    color: { brand: { $value: '#010203' } },
  };
  const theme = importDTCG(document);
  assert.equal(theme.name, 'custom');
  assert.equal(theme.color.brand, '#010203');
  for (const key of Object.keys(themes.light.color) as (keyof ThemeTokens['color'])[]) {
    if (key === 'brand') continue;
    assert.equal(theme.color[key], themes.light.color[key], `color.${key} 应继承 light`);
  }

  // extendTheme 便捷封装等价于 importDTCG(..., { base })
  assert.deepEqual(extendTheme('light', document), theme);
});

test('extends 指向未知主题：LF5005', () => {
  const document = {
    $extensions: { 'com.linkerframe.theme': { extends: 'missing-theme' } },
    color: { brand: { $value: '#010203' } },
  };
  assert.throws(
    () => importDTCG(document),
    (err) => errorCode(err) === 'LF5005',
  );
});

test('无 base 且缺少必需 token：LF5004', () => {
  assert.throws(
    () => importDTCG({ color: { brand: { $value: '#010203' } } }),
    (err) => errorCode(err) === 'LF5004',
  );
});

test('对比度：黑白为 21:1', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 1e-9);
  assert.ok(Math.abs(contrastRatio('#000', '#fff') - 21) < 1e-9);
});

test('checkContrast：返回语义 token + 比值，severity 为 warning', () => {
  const bad: ThemeTokens = {
    ...themes.light,
    color: { ...themes.light.color, text: '#EEEEEE' },
  };
  const issues = checkContrast(bad, { level: 'AA' });
  assert.ok(issues.length > 0);
  const issue = issues.find((d) => d.path === 'theme.color.text');
  assert.ok(issue, '应报告 theme.color.text');
  assert.equal(issue.code, 'LF4001');
  assert.equal(issue.severity, 'warning');
  assert.match(issue.message, /on (bg|surface)/);
  assert.match(issue.message, /对比度为 \d+\.\d+:1/);
});

test('checkContrast：AA 通过而 AAA 不通过（#767676 on white）', () => {
  const mid: ThemeTokens = {
    ...themes.light,
    color: { ...themes.light.color, bg: '#FFFFFF', surface: '#FFFFFF', text: '#767676' },
  };
  const aa = checkContrast(mid, { level: 'AA' }).filter((d) => d.path === 'theme.color.text');
  const aaa = checkContrast(mid, { level: 'AAA' }).filter((d) => d.path === 'theme.color.text');
  assert.deepEqual(aa, [], 'AA 下 #767676 on white 应通过');
  assert.ok(aaa.length > 0, 'AAA 下应报告不足');
});
