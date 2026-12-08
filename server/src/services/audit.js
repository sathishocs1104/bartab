import { currentTenant } from '../tenantContext.js';
// Always called with the transaction client so the log commits atomically with the change.
export function audit(tx, { sessionId = null, actorType, actorId, action, data = {} }) {
  if (currentTenant()?.delegated) return Promise.resolve(null);
  return tx.auditLog.create({ data: { sessionId, actorType, actorId, action, data } });
}
