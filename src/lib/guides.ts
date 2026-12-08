// The guide resources: editions and installation.
import { dataStamp, type Data } from './data.js';
import { describeEditions } from './editions.js';

export function editionsGuide(data: Data): string {
  const e = data.editions;
  const rows = e.editions.map((x) => `| ${x.name} | ${x.price} | ${x.developers} | ${x.domains} | ${x.databases} | ${x.themes} |`);
  const features = e.features.map((f) => `| ${f.label} | ${describeEditions(data, f.editions)} | ${f.note ?? ''} |`);
  return `# phpGrid editions

| Edition | Price | Developers | Domains | Databases | Themes |
|---|---|---|---|---|---|
${rows.join('\n')}

| Feature | Editions | Note |
|---|---|---|
| Showing, searching, sorting, paging; Excel and HTML export | all editions, including Lite | |
${features.join('\n')}

Other paid features (global search, pivot grid, form-only mode, copy row, nested dropdowns,
persisted grid state, drag-and-drop grouping, web-service editing) are in the paid editions but
not on the pricing table; check https://phpgrid.com/download/ for which edition includes each.

Lite is the free, MIT-licensed edition: https://github.com/phpcontrols/phpgrid-lite
Buy or compare: https://phpgrid.com/download/

${dataStamp(data)}
`;
}

export function installGuide(data: Data): string {
  const guide = (slug: string) => data.docs.guides.find((g) => g.slug === slug);
  const install = guide('installation');
  return `# Installing phpGrid ${data.version}

## phpGrid Lite (free, MIT)
- Download the release zip from https://github.com/phpcontrols/phpgrid-lite/releases and extract it into a folder
  named \`phpGrid_Lite\` in your web root (all libraries included), or:
  \`git clone https://github.com/phpcontrols/phpgrid-lite phpGrid_Lite\`, then \`composer install --no-dev\` and \`npm install --omit=dev\` in it.
- Open \`install.php\` in the browser to write conf.php and load the sample database, or copy conf.sample.php to conf.php.

## Full version
Download from your phpgrid.com account and put the \`phpGrid\` folder in your web root. Then set the database in conf.php.

## conf.php
\`\`\`php
define('PHPGRID_DB_HOSTNAME', 'localhost');   // host, or host:port
define('PHPGRID_DB_USERNAME', 'root');
define('PHPGRID_DB_PASSWORD', '');
define('PHPGRID_DB_NAME', 'sampledb');
define('PHPGRID_DB_TYPE', 'mysql');           // mysql, pgsql, sqlsrv, oci8, sqlite, db2, ...
define('PHPGRID_DB_CHARSET', 'utf8mb4');
\`\`\`
Set DEBUG to false before you deploy.

## A first grid
\`\`\`php
<?php
use phpCtrl\\C_DataGrid;
require_once("phpGrid/conf.php");   // phpGrid_Lite/conf.php for Lite

$dg = new C_DataGrid("SELECT * FROM orders", "orderNumber", "orders");   // SQL, primary key, table
$dg->enable_search(true);
$dg->display();
\`\`\`
The primary key and table name are needed for editing, master/detail and subgrids.
${install ? `\n## From the phpgrid.com installation page\n${install.markdown.slice(0, 4000)}\n\nMore: ${install.url}\n` : ''}
${dataStamp(data)}
`;
}
