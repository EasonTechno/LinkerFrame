// LinkerFrame · Host contract —— 渲染器与运行时之间的唯一接口
//
// 渲染器不直接改动应用状态，也不发网络请求；它只把真实 DOM 事件翻译成 Action，
// 然后调用宿主提供的 dispatch(action)。路由、状态、副作用、持久化全部由宿主实现。
//
// 在 packages/runtime 里有一个默认实现（内存路由 + 信号式状态树 + action 归约），
// 应用可以整体替换它，而三个渲染器无需改动。

import type { Action } from './spec.ts';

/**
 * 可取消信号。刻意不依赖 DOM 的 AbortSignal：
 * 运行时可以在 Node / 任意 JS 环境里创建它，并把 `signal.aborted` 传给异步 handler。
 */
export interface CancelSignal {
  readonly aborted: boolean;
  /** 注册取消回调，返回解绑函数 */
  onAbort(listener: () => void): () => void;
}

/** 宿主注入的持久化接口：框架绝不直接碰 localStorage / AsyncStorage */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** 异步能力调用的上下文 */
export interface CallContext {
  /** 本次调用的取消信号；新调用同一 handler 会中止上一次 */
  signal: CancelSignal;
  /** 调用参数（submit 会合并表单字段到 payload.fields） */
  payload?: Record<string, unknown>;
  /** 反向引用宿主，handler 内可继续 dispatch / set */
  host: LinkerHost;
}

/** 宿主注册的副作用处理器：请求 / 存储 / 权限都走这里 */
export type CallHandler = (context: CallContext) => unknown | Promise<unknown>;

/**
 * 渲染器唯一依赖的宿主接口。
 * - dispatch：一个 Action 的统一入口；
 * - navigate：切换路由（运行时维护返回栈与深链参数）；
 * - call：调用注册的异步 handler（受 capabilities 约束）；
 * - set：按路径写状态；
 * - getState：读取当前状态树快照。
 */
export interface LinkerHost {
  dispatch(action: Action): unknown;
  navigate(route: string, params?: Record<string, string>): unknown;
  call(name: string, payload?: Record<string, unknown>): unknown;
  set(path: string, value: unknown): void;
  getState(): Record<string, unknown>;
}
