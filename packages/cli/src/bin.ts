#!/usr/bin/env node
// LinkerFrame CLI executable entry (installed as `linkerframe`).
// The repo keeps bin/linkerframe.mjs as a development-time forwarder.
import { runCli } from './index.ts';

process.exitCode = await runCli(process.argv.slice(2));
