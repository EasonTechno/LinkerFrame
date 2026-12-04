#!/usr/bin/env node
// LinkerFrame CLI 入口（Node 24+ 原生执行 TS，无需构建）
import { runCli } from '../packages/cli/src/index.ts';

process.exitCode = await runCli(process.argv.slice(2));
