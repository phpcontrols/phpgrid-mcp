# phpgrid-mcp

An [MCP](https://modelcontextprotocol.io) server that helps AI assistants (Claude, Cursor, Copilot, …) write correct
[phpGrid](https://phpgrid.com) code. It gives them the exact `C_DataGrid` API, the phpgrid.com documentation and
examples, which edition each feature needs, a page generator and a code checker.

It runs on your machine and works offline: everything is bundled in the package, and it never connects to your
database.

## Install

You need Node.js 18 or later. `@latest` makes your client fetch the newest docs each time it starts.

**Claude Code**

```bash
claude mcp add phpgrid -- npx -y phpgrid-mcp@latest
```

**Claude Desktop**: add this to `claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "phpgrid": { "command": "npx", "args": ["-y", "phpgrid-mcp@latest"] }
  }
}
```

**Cursor**: add the same `mcpServers` block to `.cursor/mcp.json` in your project, or to `~/.cursor/mcp.json`.

**VS Code (Copilot)**: add this to `.vscode/mcp.json`:

```json
{
  "servers": {
    "phpgrid": { "type": "stdio", "command": "npx", "args": ["-y", "phpgrid-mcp@latest"] }
  }
}
```

Then ask, for example: *"Make a phpGrid page for my orders table with a customer dropdown. I have the Basic edition."*

## What it provides

| Tool | What it does |
|---|---|
| `search_docs` | Finds the methods and examples for a task ("dropdown", "export to pdf", "master detail") |
| `get_method` | A method's exact signature, parameters, description, editions, examples and docs link |
| `get_example` | The PHP code of one of phpGrid's 125 demos |
| `generate_grid` | Writes a complete page for a table: titles, lookup dropdowns, date and currency columns, editing, search, export, master/detail or subgrid. Features your edition lacks are left out and listed. |
| `check_code` | Checks phpGrid code: misspelled methods, argument counts, invalid option values, edition problems, a missing `display()`, `conf.php` or namespace, and PHP syntax (when `php` is installed) |

Resources: `phpgrid://guide/editions` (what each edition includes), `phpgrid://guide/install`, `phpgrid://api`
(every method). Prompt: `crud-page` (an admin page for a table).

Tell the assistant which edition you have (`lite`, `basic`, `professional`, `premium` or `ultimate`), so it
only uses features you can run.

## Where the data comes from

| File | Source | Refreshed |
|---|---|---|
| `src/data/api.json`, `examples.json` | The phpGrid source, via `tools/mcp/export-api.php` in the phpGrid repo | Each phpGrid release: `npm run sync-api -- /path/to/phpGridx` |
| `src/data/docs.json` | phpgrid.com documentation and example pages | Weekly by GitHub Actions (`npm run import-docs`), which opens a PR when they change |
| `src/data/editions.json` | The pricing table | By hand when pricing changes |
| `src/data/aliases.json` | Developer phrases mapped to methods, for search | By hand |

Every answer ends with the phpGrid version and the date the docs were imported.

## llms.txt

`npm run llms-txt` writes `llms/llms.txt` and `llms/llms-full.txt` ([llmstxt.org](https://llmstxt.org)) from the
same data. Upload both to the root of phpgrid.com, so assistants without MCP can read them too.

## Development

```bash
npm install
npm test          # vitest
npm run build     # compile to dist/ and copy the data
npx @modelcontextprotocol/inspector node dist/server.js   # try the tools by hand
```

Publishing: merging to `main` bumps the patch version and publishes to npm (`.github/workflows/publish.yml`,
authenticated by npm trusted publishing, no token).

## License

MIT
