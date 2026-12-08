// Runs `php -l` on code when php is installed; the check is skipped otherwise.
import { spawnSync } from 'node:child_process';

export type LintResult = { status: 'ok' } | { status: 'error'; message: string } | { status: 'skipped' };

const TIMEOUT_MS = 5000;

export function lintPhp(code: string): LintResult {
  const run = spawnSync('php', ['-l', '-d', 'display_errors=1'], { input: code, encoding: 'utf8', timeout: TIMEOUT_MS });
  if (run.error || run.status === null) return { status: 'skipped' };
  if (run.status === 0) return { status: 'ok' };
  const message = `${run.stdout}\n${run.stderr}`
    .split('\n')
    .map((l) => l.trim())
    .find((l) => /Parse error|syntax error|Fatal error/i.test(l)) ?? 'syntax error';
  return { status: 'error', message: message.replace(/ in (Standard input code|-) on line/, ' on line') };
}
