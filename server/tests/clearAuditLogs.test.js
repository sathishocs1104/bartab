import { describe, expect, it, vi } from 'vitest';
import { clearAuditLogsForDb, computeCutoffDate, parseDuration } from '../scripts/clear-audit-logs.js';

describe('clear-audit-logs helpers', () => {
  it('parses days, weeks, and months formats', () => {
    expect(parseDuration('7d')).toEqual({ amount: 7, unit: 'day' });
    expect(parseDuration('14 days')).toEqual({ amount: 14, unit: 'day' });
    expect(parseDuration('1w')).toEqual({ amount: 1, unit: 'week' });
    expect(parseDuration('1 week')).toEqual({ amount: 1, unit: 'week' });
    expect(parseDuration('2 weeks')).toEqual({ amount: 2, unit: 'week' });
    expect(parseDuration('1m')).toEqual({ amount: 1, unit: 'month' });
    expect(parseDuration('1 month')).toEqual({ amount: 1, unit: 'month' });
    expect(parseDuration('7')).toEqual({ amount: 7, unit: 'day' });
  });

  it('rejects invalid or zero durations', () => {
    expect(() => parseDuration('')).toThrow();
    expect(() => parseDuration('0d')).toThrow();
    expect(() => parseDuration('abc')).toThrow();
  });

  it('computes start-of-day cutoff for 1 week (18/12/2026 -> 11/12/2026 00:00:00)', () => {
    const now = new Date(2026, 11, 18, 14, 10, 0); // Dec 18, 2026 14:10 local
    const cutoff = computeCutoffDate('1 week', now);
    expect(cutoff.getFullYear()).toBe(2026);
    expect(cutoff.getMonth()).toBe(11);
    expect(cutoff.getDate()).toBe(11);
    expect(cutoff.getHours()).toBe(0);
    expect(cutoff.getMinutes()).toBe(0);
    expect(cutoff.getSeconds()).toBe(0);
  });

  it('computes calendar month cutoff with clamping', () => {
    const now = new Date(2026, 2, 31, 10, 0, 0); // Mar 31, 2026
    const cutoff = computeCutoffDate('1 month', now);
    expect(cutoff.getFullYear()).toBe(2026);
    expect(cutoff.getMonth()).toBe(1); // Feb
    expect(cutoff.getDate()).toBe(28);
  });

  it('supports dry-run and delete modes in clearAuditLogsForDb', async () => {
    const cutoff = new Date(2026, 11, 11, 0, 0, 0);
    const db = {
      auditLog: {
        count: vi.fn().mockResolvedValueOnce(12).mockResolvedValueOnce(5),
        deleteMany: vi.fn().mockResolvedValue({ count: 12 }),
      },
    };

    const dry = await clearAuditLogsForDb(db, cutoff, { dryRun: true });
    expect(dry).toEqual({ deleted: 0, wouldDelete: 12, kept: 5 });
    expect(db.auditLog.deleteMany).not.toHaveBeenCalled();

    db.auditLog.count.mockResolvedValueOnce(12).mockResolvedValueOnce(5);
    const real = await clearAuditLogsForDb(db, cutoff, { dryRun: false });
    expect(real).toEqual({ deleted: 12, wouldDelete: 12, kept: 5 });
    expect(db.auditLog.deleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: cutoff } } });
  });
});
