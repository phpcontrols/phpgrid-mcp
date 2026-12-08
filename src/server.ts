#!/usr/bin/env node
// phpgrid-mcp: helps AI assistants write phpGrid code. Runs over stdio; started by the MCP client.
import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadData } from './lib/data.js';
import { register } from './tools.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

export function createServer(): McpServer {
  const data = loadData();
  const server = new McpServer(
    { name: 'phpgrid', version: pkg.version },
    {
      instructions: `Reference for phpGrid ${data.version}, the PHP datagrid (class phpCtrl\\C_DataGrid). `
        + 'Use search_docs to find methods for a task, get_method for exact signatures and options, get_example for working demo code, '
        + 'generate_grid to write a page for a table, and check_code before showing phpGrid code to the user. '
        + 'Ask which edition the user has (lite, basic, professional, premium, ultimate) when a feature depends on it.',
    },
  );
  register(server, data);
  return server;
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === new URL(`file://${process.argv[1]}`).pathname;
if (isMain || process.argv[1]?.endsWith('phpgrid-mcp')) {
  await createServer().connect(new StdioServerTransport());
}
