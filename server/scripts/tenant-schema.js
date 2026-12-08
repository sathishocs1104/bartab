// Generate the onboarding DDL from the bar-only portion of the current Prisma schema.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'bareasy-schema-'));
try {
  const schema = (await fs.readFile(path.join(root, 'prisma/schema.prisma'), 'utf8')).split('// PLATFORM MODELS')[0];
  const target = path.join(temp, 'schema.prisma');
  await fs.writeFile(target, schema);
  const { stdout } = await run(process.execPath, [path.join(root, '../node_modules/prisma/build/index.js'), 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', target, '--script']);
  await fs.writeFile(path.join(root, 'prisma/tenant-schema.sql'), stdout);
  console.log('Updated bar onboarding schema.');
} finally { await fs.rm(temp, { recursive: true, force: true }); }
