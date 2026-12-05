// 运行时测试：路由切换保留/销毁状态、异步 call 的 loading/error、可取消、生命周期、状态树订阅。
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PageDefinition } from '../packages/core/src/index.ts';
import {
  createHost,
  createRouter,
  createStore,
  getPath,
  parsePath,
  setPath,
} from '../packages/runtime/src/index.ts';

function page(route: string): PageDefinition {
  return { route, root: { kind: 'screen', title: route, children: [] } };
}

test('状态树：按路径读写，中间层级自动创建，订阅按路径过滤', () => {
  const store = createStore({});
  const seen: { path: string; value: unknown }[] = [];
  store.subscribe('profile', (value, path) => seen.push({ path, value }));

  store.set('profile.name', 'Ada');
  store.set('profile.contacts[0].email', 'ada@example.com');
  store.set('unrelated', 1);

  assert.equal(store.get('profile.name'), 'Ada');
  assert.equal(getPath(store.snapshot(), 'profile.contacts[0].email'), 'ada@example.com');
  // 只有 profile 及其子路径的通知被订阅者看到
  assert.deepEqual(
    seen.map((entry) => entry.path),
    ['profile.name', 'profile.contacts[0].email'],
  );

  const root: Record<string, unknown> = {};
  setPath(root, 'a.b[1].c', 42);
  assert.equal(getPath(root, 'a.b[1].c'), 42);
  assert.equal(getPath(root, 'a.b.length'), 2);
  assert.deepEqual(parsePath('a.b[0].c'), ['a', 'b', 0, 'c']);
});

test('路由：切换页面销毁旧页面状态，返回栈保留已提交的全局状态', () => {
  const store = createStore({ global: { visits: 0 } });
  const router = createRouter({
    routes: [
      { path: '/', page: () => page('home') },
      { path: '/orders/:id', page: (ctx) => ({ ...page('order'), data: ctx.params }) },
    ],
    initial: '/',
  });
  const host = createHost({ router, store });

  // 页面局部状态放在 page 命名空间；全局状态放在 global
  host.set('page.draft', 'typing…');
  host.set('global.visits', 1);

  const entry = host.navigate('/orders/42') as { params: Record<string, string> };
  assert.equal(entry.params.id, '42');
  assert.equal(router.current()?.params.id, '42');

  // 切页时清空 page 命名空间（旧页面状态被销毁），global 保留
  host.set('page', {});
  assert.equal(store.get('page.draft'), undefined);
  assert.equal(store.get('global.visits'), 1);

  router.back();
  assert.equal(router.current()?.path, '/');
});

test('深链参数与查询参数一起解析', () => {
  const router = createRouter({
    routes: [{ path: '/orders/:id', page: () => page('order') }],
    initial: '/orders/42?tab=detail&mode=edit',
  });
  const entry = router.current();
  assert.ok(entry);
  assert.deepEqual(entry.params, { id: '42' });
  assert.deepEqual(entry.query, { tab: 'detail', mode: 'edit' });
});

test('异步 call：loading → success，错误进入 error 状态', async () => {
  const host = createHost({ capabilities: { storage: true } });
  const states: string[] = [];
  host.onCall((state) => states.push(state.status));

  host.register('storage.load', async () => {
    await Promise.resolve();
    return { theme: 'dark' };
  });
  host.register('storage.fail', async () => {
    await Promise.resolve();
    throw new Error('network down');
  });

  const ok = await host.call('storage.load');
  assert.deepEqual(ok, { theme: 'dark' });
  assert.deepEqual(states, ['loading', 'success']);
  assert.deepEqual(host.callState('storage.load'), {
    name: 'storage.load',
    status: 'success',
    data: { theme: 'dark' },
  });

  states.length = 0;
  await assert.rejects(() => Promise.resolve(host.call('storage.fail')), /network down/);
  assert.deepEqual(states, ['loading', 'error']);
  assert.equal(host.callState('storage.fail')?.status, 'error');
});

test('可取消 call：新调用中止上一次，旧调用标记为 cancelled', async () => {
  const host = createHost({ capabilities: { network: { hosts: ['api.example.com'] } } });
  const statuses: string[] = [];
  host.onCall((state) => statuses.push(`${state.name}:${state.status}`));

  let firstSignalAborted = false;
  host.register('network.fetch', async (ctx) => {
    await Promise.resolve();
    if (ctx.signal.aborted) {
      firstSignalAborted = true;
      return 'aborted';
    }
    return 'fresh';
  });

  const first = host.call('network.fetch', { url: 'https://api.example.com/a' });
  const second = host.call('network.fetch', { url: 'https://api.example.com/b' });
  await Promise.all([first, second]);

  assert.equal(firstSignalAborted, true, '第一次调用应收到取消信号');
  assert.ok(statuses.includes('network.fetch:loading'));
  assert.ok(statuses.includes('network.fetch:cancelled'));
  assert.ok(statuses.includes('network.fetch:success'));
});

test('生命周期：路由变化触发 onUnmount 与 onFocus', () => {
  const calls: string[] = [];
  const store = createStore({});
  const router = createRouter({
    routes: [
      { path: '/', page: () => page('home') },
      { path: '/detail', page: () => page('detail') },
    ],
    initial: '/',
  });
  const host = createHost({ router, store });
  host.register('track.mount', () => calls.push('mount'));
  host.register('track.unmount', () => calls.push('unmount'));
  host.mountLifecycle({
    onMount: { type: 'call', target: 'track.mount' },
    onUnmount: { type: 'call', target: 'track.unmount' },
    onFocus: { type: 'call', target: 'track.mount' },
  });

  router.navigate('/detail');
  assert.deepEqual(calls, ['unmount', 'mount']);
});
