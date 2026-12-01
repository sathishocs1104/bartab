// Only reviewed, unverified rounds may expose a waiter-scannable code.
export function readyCustomerRounds(tab) {
  if (!tab || tab.pending || tab.session.status !== 'OPEN') return [];
  return [...tab.rounds].reverse().filter((round) => {
    const items = tab.items.filter((item) => item.roundId === round.id);
    return round.ackCode && !round.ackedAt && items.length > 0 && items.every((item) => item.status !== 'PENDING');
  });
}
