import { platformDb, tenantDb } from '../src/db.js';
import { migrateLegacyPrinterIfNeeded } from '../src/services/printerService.js';

try {
  const legacyMigrated = await migrateLegacyPrinterIfNeeded(platformDb);
  console.log(`public: ${legacyMigrated ? 'migrated legacy printer' : 'up to date'}`);

  const bars = await platformDb.bar.findMany({ where: { schemaName: { not: 'public' } } });
  for (const bar of bars) {
    const db = tenantDb(bar.schemaName);
    const migrated = await migrateLegacyPrinterIfNeeded(db);
    console.log(`${bar.slug} (${bar.schemaName}): ${migrated ? 'migrated legacy printer' : 'up to date'}`);
  }
} catch (error) {
  console.error('Printer migration failed:', error);
  process.exitCode = 1;
} finally {
  await platformDb.$disconnect();
}
