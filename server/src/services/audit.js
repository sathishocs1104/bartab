// Always called with the transaction client so the log commits atomically with the change.
export function audit(tx, { sessionId = null, actorType, actorId, action, data = {} }) {
  return tx.auditLog.create({ data: { sessionId, actorType, actorId, action, data } });
}
