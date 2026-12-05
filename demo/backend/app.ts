// LinkerFrame · 多页 Demo · 应用装配
//
// 把三个页面接到运行时：路由表、能力清单、宿主 handler、持久化。
// 渲染器只需要一个 LinkerHost；这里给出可运行的默认实现。

import type { LinkerHost, PageDefinition } from '../../packages/core/src/index.ts';
import {
  createHost,
  createMemoryStorage,
  createRouter,
  createStore,
  type LinkerHostImpl,
  type RouteDefinition,
} from '../../packages/runtime/src/index.ts';
import { detailPage } from './pages/detail.ts';
import { formPage } from './pages/form.ts';
import { home } from './pages/home.ts';

export interface DemoApp {
  router: ReturnType<typeof createRouter>;
  host: LinkerHostImpl;
  /** 当前页面的 PageDefinition（随路由变化） */
  page(): PageDefinition;
}

/** 路由表：path → page 工厂。深链参数直接透传给页面逻辑 */
export const routes: RouteDefinition[] = [
  { path: '/', page: () => home(), title: 'Storefront' },
  { path: '/form', page: () => formPage(), title: 'Create order' },
  {
    path: '/detail/:id',
    page: (ctx) => detailPage({ id: ctx.params.id }),
    title: 'Order detail',
  },
];

/** 应用级能力清单（文档与测试用） */
export const capabilities = {
  network: { hosts: ['picsum.photos', 'maps.example.com'] },
  storage: true,
} as const;

/** 组装一个可运行的应用：内存路由 + 状态树 + 可替换的宿主 */
export function createDemoApp(options: { initial?: string; storage?: boolean } = {}): DemoApp {
  const store = createStore({ form: {}, session: { visits: 0 } });
  const router = createRouter({ routes, initial: options.initial ?? '/' });
  const storage = options.storage ? createMemoryStorage() : undefined;

  const host: LinkerHostImpl = createHost({
    router,
    store,
    storage,
    storageKey: 'linkerframe-demo',
    capabilities: {
      network: { hosts: ['picsum.photos', 'maps.example.com'] },
      storage: true,
    },
  });

  // 副作用 handler：请求 / 存储 / 权限都走 call
  host.register('orders.create', (ctx) => {
    const fields = (ctx.payload?.fields ?? {}) as Record<string, unknown>;
    store.set('session.lastOrder', { ...fields, createdAt: 'demo' });
    router.navigate('/detail/A-2001');
    return { id: 'A-2001' };
  });
  host.register('orders.confirm', (ctx) => {
    store.set('session.confirmed', ctx.payload?.orderId ?? '');
    return { ok: true };
  });
  host.register('orders.cancel', (ctx) => {
    store.set('session.cancelled', ctx.payload?.orderId ?? '');
    router.navigate('/');
    return { ok: true };
  });
  host.register('analytics.view', (ctx) => {
    const visits = Number(store.get('session.visits') ?? 0) + 1;
    store.set('session.visits', visits);
    return { orderId: ctx.payload?.orderId, visits };
  });
  // network.* 需要 capabilities.network 放行；这里演示一个真实异步调用
  host.register('network.fetch', async (ctx) => {
    await Promise.resolve();
    if (ctx.signal.aborted) return { aborted: true };
    return { ok: true, url: ctx.payload?.url };
  });

  return {
    router,
    host,
    page() {
      const page = router.page();
      if (!page) throw new Error('createDemoApp(): 当前路由没有对应页面');
      return page;
    },
  };
}

/** 供类型检查确认宿主实现满足公共契约 */
export type DemoHost = LinkerHost;
