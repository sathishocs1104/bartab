const DAY_MS = 86400000;
export const offerDate = date => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// Compare schedule times in IST, including offers that finish the next morning.
export function offerStatus(offer, now = Date.now()) {
  const localNow = now + 330 * 60000;
  const today = Math.floor(localNow / DAY_MS) * DAY_MS;
  const start = Date.parse(`${offer.startDate}T00:00:00Z`);
  const end = Date.parse(`${offer.endDate}T00:00:00Z`);
  const minutes = time => { const [h, m] = time.split(':').map(Number); return (h * 60 + m) * 60000; };
  const begins = offer.allDay ? 0 : minutes(offer.startTime);
  const finishes = offer.allDay ? DAY_MS : minutes(offer.endTime) + (offer.endTime < offer.startTime ? DAY_MS : 0);
  let next = null;
  // Yesterday can still be running; the next matching weekday is within a week.
  const first = Math.max(start, today - DAY_MS);
  for (let day = first; day <= Math.min(end, Math.max(start, today) + 7 * DAY_MS); day += DAY_MS) {
    if (!offer.weekdays.includes(new Date(day).getUTCDay())) continue;
    if (localNow >= day + begins && localNow < day + finishes) {
      return offer.active ? { label: 'Running now', tone: 'live', hint: 'Applies automatically to eligible orders.' } : { label: 'Paused', tone: 'paused', hint: 'Customers are not getting this offer.' };
    }
    if (day + begins > localNow) { next = day; break; }
  }
  if (next === null) return { label: 'Ended', tone: 'ended', hint: 'Change the dates to run this offer again.' };
  if (!offer.active) return { label: 'Paused', tone: 'paused', hint: 'Customers are not getting this offer.' };
  const date = new Date(next).toISOString().slice(0, 10);
  return { label: 'Scheduled', tone: 'scheduled', hint: `Next runs ${next === today ? 'today' : next === today + DAY_MS ? 'tomorrow' : offerDate(date)}${offer.allDay ? ' · all day' : ''}.` };
}
