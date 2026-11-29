/**
 * Runs Vitest with a normalised working directory.
 *
 * On Windows a lowercase drive letter in the cwd (VS Code terminals often start in "c:\…")
 * makes Vitest load two copies of itself, and every test file fails with
 * "Cannot read properties of undefined (reading 'config')". Upper-casing the drive letter fixes it.
 * On macOS/Linux this is a plain pass-through.
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
// The package "bin" file is not in its "exports", so resolve it by path.
const bin = join(cwd, 'node_modules', 'vitest', 'vitest.mjs');

const child = spawn(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
