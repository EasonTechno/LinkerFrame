// LinkerFrame Runtime · Store —— signal 风格的全局状态树
//
// 只做三件事：按路径读、按路径写、按路径订阅。
// 不依赖任何框架，也不直接碰 localStorage；持久化由宿主注入的 StorageAdapter 完成。

/** 路径语法：a.b[0].c */
export type StatePath = string;

export type StoreListener = (value: unknown, path: string) => void;

export interface Store {
  /** 读取路径上的值；空路径返回整棵状态树快照 */
  get(path?: StatePath): unknown;
  /** 写入路径；中间缺失的层级会自动补成对象或数组 */
  set(path: StatePath, value: unknown): void;
  /** 批量写入若干路径 */
  update(patch: Record<string, unknown>): void;
  /** 订阅某个路径（含其子路径）的变化，返回解绑函数 */
  subscribe(path: StatePath, listener: StoreListener): () => void;
  /** 深拷贝整个状态树 */
  snapshot(): Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 把 'form.profile.email' / 'rows[0].name' 解析成段：['form','profile','email'] */
export function parsePath(path: StatePath): (string | number)[] {
  if (path === '') return [];
  const parts: (string | number)[] = [];
  const pattern = /[^.[\]]+|\[(\d+)\]/g;
  let match: RegExpExecArray | null = pattern.exec(path);
  while (match !== null) {
    if (match[1] !== undefined) parts.push(Number(match[1]));
    else if (match[0].length > 0) parts.push(match[0]);
    match = pattern.exec(path);
  }
  return parts;
}

/** 深拷贝（状态树约定为 JSON 值：对象 / 数组 / 原始值） */
export function cloneState<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneState(item)) as unknown as T;
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = cloneState(item);
    return out as T;
  }
  return value;
}

/** 按路径读取；路径不存在返回 undefined */
export function getPath(root: unknown, path: StatePath): unknown {
  let current: unknown = root;
  for (const key of parsePath(path)) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

/** 按路径写入；中间层级缺失时自动创建 */
export function setPath(root: Record<string, unknown>, path: StatePath, value: unknown): void {
  const parts = parsePath(path);
  if (parts.length === 0) {
    if (!isRecord(value)) throw new Error('setPath(): 空路径只能写入对象');
    Object.assign(root, cloneState(value));
    return;
  }

  let current: Record<string | number, unknown> = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    const next = current[key];
    if (next === null || typeof next !== 'object') {
      current[key] = typeof parts[i + 1] === 'number' ? [] : {};
    }
    const child = current[key];
    if (child === null || typeof child !== 'object') {
      throw new Error(`setPath(): 无法在 "${path}" 上继续写入`);
    }
    current = child as Record<string | number, unknown>;
  }
  current[parts[parts.length - 1]] = cloneState(value);
}

/** 两条路径是否相关（相等 / 祖先 / 后代），用于订阅过滤 */
function relatedPath(changed: StatePath, subscribed: StatePath): boolean {
  if (subscribed === '' || changed === subscribed) return true;
  return (
    changed.startsWith(`${subscribed}.`) ||
    subscribed.startsWith(`${changed}.`) ||
    changed.startsWith(`${subscribed}[`) ||
    subscribed.startsWith(`${changed}[`)
  );
}

/** 创建一棵响应式状态树 */
export function createStore(initial: Record<string, unknown> = {}): Store {
  const state = cloneState(initial);
  const listeners = new Set<{ path: StatePath; listener: StoreListener }>();

  function notify(path: StatePath, value: unknown): void {
    for (const entry of [...listeners]) {
      if (relatedPath(path, entry.path)) entry.listener(value, path);
    }
  }

  return {
    get(path = '') {
      return path === '' ? cloneState(state) : getPath(state, path);
    },
    set(path, value) {
      setPath(state, path, value);
      notify(path, value);
    },
    update(patch) {
      for (const [key, value] of Object.entries(patch)) {
        setPath(state, key, value);
        notify(key, value);
      }
    },
    subscribe(path, listener) {
      const entry = { path, listener };
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    snapshot() {
      return cloneState(state);
    },
  };
}
