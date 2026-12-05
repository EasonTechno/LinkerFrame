// LinkerFrame Runtime · Router —— 路由声明、返回栈与深链参数
//
// 路由表是 path → page 工厂。path 支持 :param 段（/orders/:id）。
// navigate 维护返回栈；back() 出栈。解析结果 { path, params, query } 交给宿主编译页面。

import type { PageDefinition } from '../../core/src/index.ts';

/** 一个可被导航到的路由 */
export interface RouteDefinition {
  /** 路由模板，例如 "/" / "/orders/:id" */
  path: string;
  /** 页面工厂：拿到深链参数，产出 PageDefinition */
  page: (context: RouteContext) => PageDefinition;
  /** 可选标题（不参与匹配） */
  title?: string;
}

/** 路由解析上下文 */
export interface RouteContext {
  /** 实际路径，例如 /orders/42 */
  path: string;
  /** 路径参数，例如 { id: '42' } */
  params: Record<string, string>;
  /** 查询参数，例如 { tab: 'detail' } */
  query: Record<string, string>;
}

/** 一次导航的记录（返回栈元素） */
export interface RouteEntry extends RouteContext {
  /** 匹配到的路由模板 */
  route: string;
}

export interface Router {
  /** 路由表（只读） */
  routes: readonly RouteDefinition[];
  /** 当前路由记录；尚未导航时为 undefined */
  current(): RouteEntry | undefined;
  /** 当前页面工厂（未匹配返回 undefined） */
  page(): PageDefinition | undefined;
  /** 导航到目标路径，可附带查询参数 */
  navigate(path: string, query?: Record<string, string>): RouteEntry;
  /** 返回上一页；栈空时返回 undefined */
  back(): RouteEntry | undefined;
  /** 是否还能返回 */
  canGoBack(): boolean;
  /** 返回栈长度 */
  depth(): number;
  /** 订阅导航（含返回），返回解绑函数 */
  subscribe(listener: (entry: RouteEntry) => void): () => void;
}

/** 把 "/orders/:id" 拆成匹配用的段 */
function segmentsOf(template: string): string[] {
  return template.split('/').filter((part) => part.length > 0);
}

/** 拆分 path 与 query：/orders/42?tab=detail */
export function splitUrl(url: string): { path: string; query: Record<string, string> } {
  const [rawPath, rawQuery = ''] = url.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const query: Record<string, string> = {};
  if (rawQuery) {
    for (const pair of rawQuery.split('&')) {
      if (!pair) continue;
      const [key, value = ''] = pair.split('=');
      query[decodeURIComponent(key)] = decodeURIComponent(value);
    }
  }
  return { path: path === '' ? '/' : path, query };
}

/** 用路由模板匹配路径；不匹配返回 undefined */
export function matchRoute(
  template: string,
  path: string,
): { params: Record<string, string> } | undefined {
  const expected = segmentsOf(template);
  const actual = segmentsOf(path);
  if (expected.length !== actual.length) return undefined;
  const params: Record<string, string> = {};
  for (let i = 0; i < expected.length; i++) {
    const part = expected[i];
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(actual[i]);
    else if (part !== actual[i]) return undefined;
  }
  return { params };
}

export interface CreateRouterOptions {
  routes: readonly RouteDefinition[];
  /** 初始路径（深链）；缺省为第一个路由 */
  initial?: string;
}

/** 创建内存路由：返回栈 + 深链参数，不触碰浏览器 history */
export function createRouter(options: CreateRouterOptions): Router {
  const routes = [...options.routes];
  const stack: RouteEntry[] = [];
  const listeners = new Set<(entry: RouteEntry) => void>();

  function resolve(path: string, query: Record<string, string>): RouteEntry | undefined {
    for (const route of routes) {
      const matched = matchRoute(route.path, path);
      if (matched) return { route: route.path, path, params: matched.params, query };
    }
    return undefined;
  }

  function emit(entry: RouteEntry): void {
    for (const listener of [...listeners]) listener(entry);
  }

  const router: Router = {
    routes,
    current() {
      return stack.length > 0 ? stack[stack.length - 1] : undefined;
    },
    page() {
      const entry = router.current();
      if (!entry) return undefined;
      const route = routes.find((candidate) => candidate.path === entry.route);
      return route ? route.page(entry) : undefined;
    },
    navigate(target, query = {}) {
      const { path, query: embedded } = splitUrl(target);
      const entry = resolve(path, { ...embedded, ...query });
      if (!entry) throw new Error(`navigate(): 没有匹配的路由 "${path}"`);
      stack.push(entry);
      emit(entry);
      return entry;
    },
    back() {
      if (stack.length <= 1) {
        if (stack.length === 1) stack.pop();
        return undefined;
      }
      stack.pop();
      const entry = stack[stack.length - 1];
      emit(entry);
      return entry;
    },
    canGoBack() {
      return stack.length > 1;
    },
    depth() {
      return stack.length;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  if (options.initial) router.navigate(options.initial);
  else if (routes.length > 0) router.navigate(routes[0].path);

  return router;
}
