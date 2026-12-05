// LinkerFrame Runtime —— 应用运行时（默认实现，可整体替换）
//
// 组成：
//   - Store   信号式状态树（get / set / subscribe，按路径读写）
//   - Router  内存路由（routes 声明、返回栈、深链参数）
//   - Host    LinkerHost 的默认实现（Action 归约 + 能力校验 + 可取消异步 call + 持久化）
//
// 渲染器只依赖 core 的 LinkerHost 接口；想换成 Redux / Vuex / 真实 history，
// 实现同一个接口即可，三个渲染器不用动。

export type { StatePath, StoreListener, Store } from './store.ts';
export {
  cloneState,
  createStore,
  getPath,
  parsePath,
  setPath,
} from './store.ts';

export type {
  RouteDefinition,
  RouteContext,
  RouteEntry,
  Router,
  CreateRouterOptions,
} from './router.ts';
export { createRouter, matchRoute, splitUrl } from './router.ts';

export type {
  CancelController,
  CallState,
  CallStatus,
  CreateHostOptions,
  LinkerHostImpl,
} from './host.ts';
export { RuntimeError, createCancelController, createHost } from './host.ts';

import type { StorageAdapter } from '../../core/src/index.ts';

/** 一个内存 StorageAdapter，便于测试与 demo；真实环境请注入平台实现 */
export function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}
