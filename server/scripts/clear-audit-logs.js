import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { platformDb, tenantDb } from '../src/db.js';

/**
 * Parse a human-friendly retention period such as:
 *   "7d", "14 days", "1w", "1 week", "2 weeks", "1m", "1 month", "3 months", or "7".
 * Returns { amount, unit: 'day' | 'week' | 'month' }.
 */
export function parseDuration(input) {
  const raw = String(input ?? '').trim().toLowerCase();
  if (!raw) throw new Error('Retention period is required (e.g. 7d, 14d, "1 week", "1 month").');

  const match = raw.match(/^(\d+)\s*(d|day|days|w|wk|wks|week|weeks|m|mo|mos|month|months)?$/);
  if (!match) {
    throw new Error(`Invalid retention period "${input}". Use e.g. 7d, 14d, 1w, "1 week", or "1 month".`);
  }

  const amount = Number(match[1]);
  if (!Number.isInteger(amount) || amount < 1) {
    throw new Error('Retention period must be at least 1.');
  }

  const unitToken = match[2] || 'd';
  if (unitToken.startsWith('w')) return { amount, unit: 'week' };
  if (unitToken.startsWith('m')) return { amount, unit: 'month' };
  return { amount, unit: 'day' };
}

/**
 * Compute the inclusive start Date to keep, at 00:00:00.000 local time.
 * E.g. on 2026-12-18 with "1 week" (7 days), returns 2026-12-11 00:00:00.000.
 */
export function computeCutoffDate(spec, now = new Date()) {
  const { amount, unit } = typeof spec === 'string' ? parseDuration(spec) : spec;
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (unit === 'day') {
    cutoff.setDate(cutoff.getDate() - amount);
  } else if (unit === 'week') {
    cutoff.setDate(cutoff.getDate() - amount * 7);
  } else if (unit === 'month') {
    const targetDay = cutoff.getDate();
    cutoff.setDate(1);
    cutoff.setMonth(cutoff.getMonth() - amount);
    const maxDay = new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate();
    cutoff.setDate(Math.min(targetDay, maxDay));
  }
  return cutoff;
}

export async function clearAuditLogsForDb(db, cutoff, { dryRun = false } = {}) {
  const where = { createdAt: { lt: cutoff } };
  const [toDelete, toKeep] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.count({ where: { createdAt: { gte: cutoff } } }),
  ]);

  if (dryRun || toDelete === 0) {
    return { deleted: 0, wouldDelete: toDelete, kept: toKeep };
  }

  const result = await db.auditLog.deleteMany({ where });
  return { deleted: result.count, wouldDelete: toDelete, kept: toKeep };
}

function parseCliArgs(argv) {
  const positional = [];
  let keep = null;
  let barSlug = null;
  let dryRun = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--keep' || arg === '-k') {
      keep = argv[++i];
    } else if (arg.startsWith('--keep=')) {
      keep = arg.slice('--keep='.length);
    } else if (arg === '--bar' || arg === '-b') {
      barSlug = argv[++i];
    } else if (arg.startsWith('--bar=')) {
      barSlug = arg.slice('--bar='.length);
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  const durationInput = keep ?? (positional.length ? positional.join(' ') : null);
  return { durationInput, barSlug, dryRun, help };
}

function printUsage() {
  console.log(`Usage:
  npm run audit:clear -- <duration> [--bar <slug>] [--dry-run]
  npm run audit:clear -- --keep <duration> [--bar <slug>] [--dry-run]

Examples:
  npm run audit:clear -- 7d
  npm run audit:clear -- "1 week"
  npm run audit:clear -- 14d --dry-run
  npm run audit:clear -- --keep "1 month" --bar unwind`);
}

async function runCli() {
  const { durationInput, barSlug, dryRun, help } = parseCliArgs(process.argv.slice(2));
  if (help || !durationInput) {
    printUsage();
    process.exitCode = help ? 0 : 1;
    return;
  }

  const parsed = parseDuration(durationInput);
  const cutoff = computeCutoffDate(parsed);
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = `${pad(cutoff.getDate())}/${pad(cutoff.getMonth() + 1)}/${cutoff.getFullYear()}`;
  console.log(
    `${dryRun ? '[DRY RUN] ' : ''}Keeping audit logs from ${fmtDate} 00:00:00 onwards (deleting older than ${cutoff.toISOString()})`
  );

  const tenantClients = [];
  try {
    const targets = [];
    if (!barSlug || barSlug === 'public') {
      targets.push({ label: 'public', db: platformDb });
    }

    const bars = await platformDb.bar.findMany({
      where: {
        schemaName: { not: 'public' },
        ...(barSlug && barSlug !== 'public' ? { slug: barSlug } : {}),
      },
      orderBy: { slug: 'asc' },
    });

    if (barSlug && barSlug !== 'public' && bars.length === 0) {
      throw new Error(`No bar found with slug "${barSlug}".`);
    }

    for (const bar of bars) {
      const db = tenantDb(bar.schemaName);
      tenantClients.push(db);
      targets.push({ label: `${bar.slug} (${bar.schemaName})`, db });
    }

    let totalDeleted = 0;
    let totalWouldDelete = 0;
    let totalKept = 0;

    for (const target of targets) {
      const res = await clearAuditLogsForDb(target.db, cutoff, { dryRun });
      totalDeleted += res.deleted;
      totalWouldDelete += res.wouldDelete;
      totalKept += res.kept;
      const actionWord = dryRun ? `would delete ${res.wouldDelete}` : `deleted ${res.deleted}`;
      console.log(`  ${target.label}: ${actionWord}, kept ${res.kept}`);
    }

    console.log(
      dryRun
        ? `Summary (dry run): would delete ${totalWouldDelete} audit log(s), keeping ${totalKept}.`
        : `Summary: deleted ${totalDeleted} audit log(s), kept ${totalKept}.`
    );
  } finally {
    await Promise.all([platformDb.$disconnect(), ...tenantClients.map((c) => c.$disconnect())]);
  }
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  runCli().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  });
}
