// LinkerFrame CLI · dev server —— 最小可手验预览
//
// 启动一个 Node http 服务：每次请求都重新加载页面文件并编译，
// 因此改完后端逻辑刷新浏览器即可看到新结果。路由：
//   /              → 当前页面（HTML）
//   /?locale=zh-CN → 指定渲染语言
//   /ir.json       → 编译后的 IR 审计快照
// 只用于本地手验，不做热更新、不引入任何依赖。

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { PageDefinition } from '../../core/src/index.ts';
import { compile } from '../../core/src/index.ts';
import { renderDocument } from '../../renderer-web/src/index.ts';

export interface DevServerOptions {
  /** 页面文件加载器（由 CLI 注入，便于测试替换） */
  load: () => Promise<PageDefinition>;
  /** 监听端口，默认 5173；传 0 由系统分配 */
  port?: number;
  /** 监听地址，默认 127.0.0.1 */
  host?: string;
}

export interface DevServer {
  url: string;
  port: number;
  close(): Promise<void>;
}

function parseQuery(url: string | undefined): { path: string; locale?: string } {
  const raw = url ?? '/';
  const [path, query = ''] = raw.split('?');
  let locale: string | undefined;
  for (const pair of query.split('&')) {
    const [key, value] = pair.split('=');
    if (key === 'locale' && value) locale = decodeURIComponent(value);
  }
  return { path: path === '' ? '/' : path, locale };
}

/** 启动 dev server；返回可关闭的句柄 */
export async function startDevServer(options: DevServerOptions): Promise<DevServer> {
  const port = options.port ?? 5173;
  const host = options.host ?? '127.0.0.1';

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const { path, locale } = parseQuery(req.url);
    try {
      const definition = await options.load();
      const page = compile(definition);

      if (path === '/ir.json') {
        res.statusCode = 200;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify(
            {
              irVersion: page.irVersion,
              route: page.route,
              theme: page.theme,
              spec: page.spec,
              nodeCount: page.nodeCount,
              i18n: page.i18n,
            },
            null,
            2,
          ),
        );
        return;
      }

      if (path !== '/' && path !== '/index.html') {
        res.statusCode = 404;
        res.setHeader('content-type', 'text/plain; charset=utf-8');
        res.end(`404 —— 只有 / 与 /ir.json。收到 ${path}\n`);
        return;
      }

      const available = page.i18n ? Object.keys(page.i18n.locales) : ['en'];
      if (locale !== undefined && !available.includes(locale)) {
        res.statusCode = 400;
        res.setHeader('content-type', 'text/plain; charset=utf-8');
        res.end(`未知 locale "${locale}"；可用：${available.join(' | ')}\n`);
        return;
      }

      res.statusCode = 200;
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end(renderDocument(page, `LinkerFrame · dev · ${page.route}`, { locale }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.end(`❌ 编译失败：\n${err instanceof Error ? err.message : String(err)}\n`);
    }
  });

  await new Promise<void>((resolve) => {
    server.listen(port, host, resolve);
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    url: `http://${host}:${actualPort}/`,
    port: actualPort,
    close() {
      return new Promise<void>((resolve) => {
        server.close(() => resolve());
        // 某些 Node 版本 close 回调不会因 keep-alive 连接触发；直接 resolve 兜底
        setTimeout(resolve, 50);
      });
    },
  };
}
