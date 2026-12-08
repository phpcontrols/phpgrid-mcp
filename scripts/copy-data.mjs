// Copies the bundled data next to the compiled code (dist/data) and marks the server executable.
import { chmodSync, cpSync } from 'node:fs';

cpSync(new URL('../src/data/', import.meta.url), new URL('../dist/data/', import.meta.url), { recursive: true });
chmodSync(new URL('../dist/server.js', import.meta.url), 0o755);
