// LinkerFrame Runtime · Host —— Action 归约 + 能力校验 + 异步 call + 持久化
//
// 这是 LinkerHost 的默认实现：渲染器只调 dispatch(action)，具体怎么做全在这里。
// 可以被整体替换（比如接真实的后端路由 / 全局状态库），渲染器无需改动。

import type {
  Action,
  CallContext,
  CallHandler,
  CapabilityDeclaration,
  CancelSignal,
  LifecycleHooks,
  LinkerHost,
  StorageAdapter,
} from '../../core/src/index.ts';
import { DiagnosticCodes, diagnostic } from '../../core/src/index.ts';
import type { Router } from './router.ts';
import type { Store } from './store.ts';

/** 运行时诊断：稳定的 code + 明确的 path，便于 CLI / 服务端分流 */
export class RuntimeError extends Error {
  readonly code: string;
  readonly path: string;

  constructor(code: string, path: string, message: string) {
    super(message);
    this.name = 'RuntimeError';
    this.code = code;
    this.path = path;
  }
}

/** 可取消控制器：新调用同一 handler 会中止上一次 */
export interface CancelController extends CancelSignal {
  cancel(): void;
}

export function createCancelController(): CancelController {
  let aborted = false;
  const listeners = new Set<() => void>();
  return {
    get aborted() {
      return aborted;
    },
    onAbort(listener) {
      if (aborted) {
        listener();
        return () => undefined;
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    cancel() {
      if (aborted) return;
      aborted = true;
      for (const listener of [...listeners]) listener();
      listeners.clear();
    },
  };
}

/** call 的最终状态（测试与 UI 都可以订阅） */
export type CallStatus = 'idle' | 'loading' | 'success' | 'error' | 'cancelled';

export interface CallState {
  name: string;
  status: CallStatus;
  /** 最近一次成功结果 */
  data?: unknown;
  /** 最近一次失败原因 */
  error?: unknown;
}

export interface CreateHostOptions {
  router?: Router;
  store?: Store;
  /** 注入的持久化实现；不注入则完全不做持久化 */
  storage?: StorageAdapter;
  /** 持久化的 key，默认 'linkerframe' */
  storageKey?: string;
  /** 应用能力清单；缺省不授予任何能力 */
  capabilities?: CapabilityDeclaration;
  /** 能力名 → 是否授权。call 的 target 形如 'network.fetch'，取首段作为能力 */
  isAllowed?: (capability: string, payload: Record<string, unknown>) => boolean;
  /** 需要持久化的状态路径（缺省持久化整棵树） */
  persistPaths?: string[];
}

export interface LinkerHostImpl extends LinkerHost {
  /** 注册一个异步 handler（请求 / 存储 / 权限） */
  register(name: string, handler: CallHandler): () => void;
  /** 已注册的 handler 名 */
  handlers(): string[];
  /** 订阅 call 状态（loading / error / success） */
  onCall(listener: (state: CallState) => void): () => void;
  /** 当前 call 状态快照 */
  callState(name: string): CallState | undefined;
  /** 挂载页面生命周期（路由切换时触发） */
  mountLifecycle(hooks?: LifecycleHooks): void;
  /** 把状态树写入注入的 storage */
  persist(): void;
  /** 从注入的 storage 恢复状态树 */
  hydrate(): void;
  /** 内部依赖，便于替换与测试 */
  readonly router: Router | undefined;
  readonly store: Store | undefined;
}

const CAPABILITY_NAMES = new Set([
  'network',
  'storage',
  'notifications',
  'clipboard',
  'camera',
  'webview',
]);

function splitCapability(target: string): string {
  const index = target.indexOf('.');
  return index === -1 ? target : target.slice(0, index);
}

/** 从 Action 的 payload 里尽力取出一个 URL / host，供 network 白名单校验 */
function hostOf(payload: Record<string, unknown> | undefined): string | undefined {
  if (!payload) return undefined;
  const raw = payload.url ?? payload.host ?? payload.endpoint;
  if (typeof raw !== 'string') return undefined;
  try {
    return new URL(raw).hostname;
  } catch {
    return raw;
  }
}

export function createHost(options: CreateHostOptions = {}): LinkerHostImpl {
  const { router, store, storage, storageKey = 'linkerframe' } = options;
  const capabilities = options.capabilities;
  const handlers = new Map<string, CallHandler>();
  const inflight = new Map<string, CancelController>();
  const callListeners = new Set<(state: CallState) => void>();
  const callStates = new Map<string, CallState>();
  let lifecycle: LifecycleHooks | undefined;

  function emitCall(state: CallState): void {
    callStates.set(state.name, state);
    for (const listener of [...callListeners]) listener(state);
  }

  function denied(code: string, path: string, message: string): never {
    throw new RuntimeError(code, path, message);
  }

  function checkCapability(name: string, payload: Record<string, unknown> | undefined): void {
    const capability = splitCapability(name);

    // 只有以能力命名空间开头的 call 才受能力校验；submit 目标（如 saveProfile）不受限。
    if (!CAPABILITY_NAMES.has(capability)) return;

    const declared = capabilities?.[capability as keyof CapabilityDeclaration];

    if (options.isAllowed) {
      if (!options.isAllowed(capability, payload ?? {})) {
        denied(
          DiagnosticCodes.CAPABILITY_DENIED,
          `capabilities.${capability}`,
          `call "${name}" 需要能力 "${capability}"，但应用未授权`,
        );
      }
      return;
    }

    if (declared === undefined || declared === false) {
      denied(
        DiagnosticCodes.CAPABILITY_DENIED,
        `capabilities.${capability}`,
        `call "${name}" 需要能力 "${capability}"，但应用未声明该能力 "${capability}"`,
      );
    }

    if (capability === 'network') {
      const allowed = (declared as { hosts?: string[] }).hosts ?? [];
      const host = hostOf(payload);
      if (host !== undefined && !allowed.includes(host)) {
        denied(
          DiagnosticCodes.NETWORK_HOST_DENIED,
          `capabilities.network.hosts`,
          `call "${name}" 请求了未放行的 host "${host}"（允许：${allowed.join(' | ') || '（空）'}）`,
        );
      }
    }
  }

  const host: LinkerHostImpl = {
    get router() {
      return router;
    },
    get store() {
      return store;
    },

    dispatch(action: Action): unknown {
      if (!action || typeof action.type !== 'string' || typeof action.target !== 'string') {
        denied(DiagnosticCodes.ACTION_INVALID, 'action', 'Action 必须包含 type 与 target');
      }
      switch (action.type) {
        case 'navigate':
          return host.navigate(
            action.target,
            action.payload?.query as Record<string, string> | undefined,
          );
        case 'call':
          return host.call(action.target, action.payload);
        case 'set':
          host.set(action.target, action.payload?.value);
          return undefined;
        case 'submit':
          return host.call(action.target, action.payload);
        case 'open':
          return action.target;
        default:
          return denied(
            DiagnosticCodes.ACTION_INVALID,
            'action.type',
            `未知 Action 类型 ${JSON.stringify((action as { type?: unknown }).type)}`,
          );
      }
    },

    navigate(route, params) {
      if (!router) denied(DiagnosticCodes.ROUTE_NOT_FOUND, 'router', '宿主未配置路由');
      try {
        return router.navigate(route, params);
      } catch (err) {
        return denied(
          DiagnosticCodes.ROUTE_NOT_FOUND,
          'route',
          err instanceof Error ? err.message : String(err),
        );
      }
    },

    call(name, payload) {
      checkCapability(name, payload);
      const handler = handlers.get(name);
      if (!handler) {
        denied(
          DiagnosticCodes.CALL_HANDLER_UNKNOWN,
          `handlers.${name}`,
          `call "${name}" 没有注册对应的 handler`,
        );
      }

      // 同名调用可取消：先中止上一次，再启动这一次
      inflight.get(name)?.cancel();
      const controller = createCancelController();
      inflight.set(name, controller);

      const context: CallContext = { signal: controller, payload, host };
      emitCall({ name, status: 'loading' });

      let result: unknown;
      try {
        result = handler(context);
      } catch (err) {
        inflight.delete(name);
        emitCall({ name, status: 'error', error: err });
        throw err;
      }

      if (result && typeof (result as Promise<unknown>).then === 'function') {
        return (result as Promise<unknown>).then(
          (data) => {
            if (controller.aborted) {
              emitCall({ name, status: 'cancelled', data });
              return data;
            }
            inflight.delete(name);
            emitCall({ name, status: 'success', data });
            return data;
          },
          (err) => {
            if (controller.aborted) {
              emitCall({ name, status: 'cancelled', error: err });
              return undefined;
            }
            inflight.delete(name);
            emitCall({ name, status: 'error', error: err });
            throw err;
          },
        );
      }

      inflight.delete(name);
      emitCall({ name, status: 'success', data: result });
      return result;
    },

    set(path, value) {
      if (!store) denied(DiagnosticCodes.CAPABILITY_DENIED, 'store', '宿主未配置状态树');
      store.set(path, value);
    },

    getState() {
      return store ? store.snapshot() : {};
    },

    register(name, handler) {
      handlers.set(name, handler);
      return () => {
        handlers.delete(name);
      };
    },

    handlers() {
      return [...handlers.keys()];
    },

    onCall(listener) {
      callListeners.add(listener);
      return () => {
        callListeners.delete(listener);
      };
    },

    callState(name) {
      return callStates.get(name);
    },

    mountLifecycle(hooks) {
      lifecycle = hooks;
    },

    persist() {
      if (!storage || !store) return;
      const value = options.persistPaths
        ? Object.fromEntries(options.persistPaths.map((path) => [path, store.get(path)]))
        : store.snapshot();
      storage.setItem(storageKey, JSON.stringify(value));
    },

    hydrate() {
      if (!storage || !store) return;
      const raw = storage.getItem(storageKey);
      if (raw === null) return;
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return;
      store.update(parsed as Record<string, unknown>);
    },
  };

  // 持久化：状态树每次变化后写回注入的 storage（没有 storage 时是空操作）
  if (storage && store) {
    store.subscribe('', () => host.persist());
    host.hydrate();
  }

  // 生命周期：路由变化时先触发 onUnmount，再触发新页的 onFocus（声明位由 mountLifecycle 注入）
  if (router) {
    let previous: string | undefined;
    router.subscribe((entry) => {
      if (lifecycle?.onUnmount) {
        void host.dispatch(lifecycle.onUnmount);
      }
      if (lifecycle?.onFocus && entry.route !== previous) {
        void host.dispatch(lifecycle.onFocus);
      }
      previous = entry.route;
    });
  }

  return host;
}

/** 让调用方在诊断里直接拿到 code，便于断言 */
export { diagnostic };
