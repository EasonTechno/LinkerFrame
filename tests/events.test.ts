// 事件协议测试：Action → 真实 handler、表单 submit 携带字段、navigate 改变路由、set 写状态。
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Action, PageDefinition } from '../packages/core/src/index.ts';
import { compile } from '../packages/core/src/index.ts';
import { buildPage, collectIds } from '../packages/renderer-shared/src/index.ts';
import {
  createNodeView as createReactNodeView,
  renderToStaticMarkup,
} from '../packages/renderer-react/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';
import {
  createHost,
  createMemoryStorage,
  createRouter,
  createStore,
} from '../packages/runtime/src/index.ts';

function eventPage(): PageDefinition {
  return {
    route: 'events',
    root: {
      kind: 'screen',
      title: 'Events',
      children: [
        {
          kind: 'button',
          label: 'Go',
          action: 'go',
          on: { press: { type: 'navigate', target: '/detail' } },
        },
        {
          kind: 'form',
          name: 'profile',
          children: [
            { kind: 'input', name: 'email', label: 'Email', placeholder: 'you@example.com' },
            { kind: 'switch', name: 'notify', label: 'Notifications', checked: true },
          ],
          on: { submit: { type: 'submit', target: 'saveProfile' } },
        },
        { kind: 'text', text: 'plain' },
      ],
    },
  };
}

function idsOf(html: string): string[] {
  return [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
}

test('IR 节点 on.press 产出 data-lf-on-press（静态绑定），三端一致', () => {
  const page = compile(eventPage());
  const web = renderToStaticMarkup(page);
  const vue = renderToString(page);
  assert.ok(web.includes('data-lf-on-press='), 'React SSR 应携带事件绑定');
  assert.equal(vue, web, 'Vue 与 React 的事件绑定序列化应一致');
  assert.deepEqual(idsOf(web), idsOf(vue));
  assert.deepEqual(collectIds(buildPage(page)), idsOf(web));
});

test('React 渲染器把 press 变成 onClick，并调用宿主 dispatch', () => {
  const page = compile(eventPage());
  const seen: Action[] = [];
  const NodeView = createReactNodeView(undefined, { dispatch: (a: Action) => seen.push(a) });
  const tree = NodeView({ page });
  const handlers: unknown[] = [];
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const el = node as { props?: Record<string, unknown> };
    if (el.props && typeof el.props.onClick === 'function') handlers.push(el.props.onClick);
    const kids = el.props?.children;
    if (Array.isArray(kids)) for (const kid of kids) walk(kid);
    else walk(kids);
  };
  walk(tree);
  assert.ok(handlers.length > 0, '应至少生成一个 onClick handler');
  (handlers[0] as () => void)();
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], { type: 'navigate', target: '/detail' });
});

test('表单 submit 携带字段：运行时合并 fields 后调用 handler', async () => {
  const store = createStore({ form: {} });
  const router = createRouter({
    routes: [
      { path: '/', page: () => eventPage() },
      { path: '/detail', page: () => eventPage() },
    ],
    initial: '/',
  });
  const host = createHost({ router, store, capabilities: { storage: true } });
  let received: Record<string, unknown> | undefined;
  host.register('saveProfile', (ctx) => {
    received = ctx.payload;
    return { ok: true };
  });

  await host.dispatch({
    type: 'submit',
    target: 'saveProfile',
    payload: { form: 'profile', fields: { email: 'a@b.c', notify: true } },
  });
  assert.deepEqual(received, { form: 'profile', fields: { email: 'a@b.c', notify: true } });
});

test('navigate 改变当前路由并保留返回栈', () => {
  const router = createRouter({
    routes: [
      { path: '/', page: () => eventPage() },
      { path: '/detail', page: () => eventPage() },
    ],
    initial: '/',
  });
  const host = createHost({ router, store: createStore() });
  host.dispatch({ type: 'navigate', target: '/detail' });
  assert.equal(router.current()?.path, '/detail');
  assert.equal(router.depth(), 2);
  assert.equal(router.canGoBack(), true);
  assert.equal(router.back()?.path, '/');
});

test('set action 按路径写入状态树', () => {
  const store = createStore({ profile: {} });
  const host = createHost({ store });
  host.dispatch({ type: 'set', target: 'profile.name', payload: { value: 'Ada' } });
  assert.equal(store.get('profile.name'), 'Ada');
  assert.deepEqual(host.getState(), { profile: { name: 'Ada' } });
});

test('capabilities 校验：未声明的能力 / 未放行的 host 被拒绝', () => {
  const host = createHost({ capabilities: { network: { hosts: ['api.example.com'] } } });
  host.register('network.fetch', () => 'ok');
  assert.throws(
    () => host.call('network.fetch', { url: 'https://evil.example.org/x' }),
    /未放行的 host "evil\.example\.org"/,
  );
  assert.equal(host.call('network.fetch', { url: 'https://api.example.com/x' }), 'ok');

  const noCaps = createHost();
  noCaps.register('camera.open', () => 'camera');
  assert.throws(() => noCaps.call('camera.open'), /未声明该能力 "camera"/);
});

test('持久化 round-trip：状态经注入的 StorageAdapter 保存并恢复', () => {
  const storage = createMemoryStorage();
  const store = createStore({ counter: 1 });
  const host = createHost({ store, storage, storageKey: 'app' });
  host.set('counter', 2);
  host.set('profile.name', 'Ada');

  // 新宿主使用同一份 storage，hydrate 后应恢复状态
  const restoredStore = createStore({ counter: 0 });
  const restored = createHost({ store: restoredStore, storage, storageKey: 'app' });
  restored.hydrate();
  assert.equal(restoredStore.get('counter'), 2);
  assert.equal(restoredStore.get('profile.name'), 'Ada');
});
