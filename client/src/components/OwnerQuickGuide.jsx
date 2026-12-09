import { rupees } from '../lib/format.js';

const demand = { HIGH: 'Usually busy', MEDIUM: 'Usual sales', LOW: 'Usually quiet' };

function GuideCard({ title, value, explanation, action, onDetails }) {
  return (
    <article className="glass flex flex-col rounded-3xl p-5">
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-4 break-words text-2xl font-extrabold">{value}</p>
      <p className="mt-2 text-sm leading-relaxed text-content/75">{explanation}</p>
      <div className="mt-4 rounded-2xl bg-tint/5 p-3 text-sm leading-relaxed">
        <span className="font-bold">What to do: </span>{action}
      </div>
      <button type="button" className="btn-ghost mt-4 !w-auto self-start !text-sm" onClick={onDetails}>
        See details →
      </button>
    </article>
  );
}

export default function OwnerQuickGuide({ data, insights, onDetails }) {
  const today = data.weekdays?.[data.meta.todayWeekday];
  const peak = insights?.hourlyDemand?.peakHours?.[0];
  const unavailable = insights?.menuHealth?.unavailableTopSellers || [];
  const prep = insights?.menuHealth?.weekendPrepList?.[0];
  const combo = insights?.combos?.[0];
  const unpaid = insights?.leakage;
  const hasSales = data.meta.hasEnoughData;

  return (
    <section className="space-y-4" aria-label="Quick guide for owners">
      <div>
        <h2 className="text-xl font-extrabold">Your bar at a glance</h2>
        <p className="mt-2 text-sm text-content/70">Based on the selected sales period. Expected sales can change. Check your current stock before buying more.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <GuideCard title="How much might we sell today?"
          value={hasSales && today?.observedDays > 0 ? `About ${rupees(today.predictedRevenue)}` : 'Not enough sales history yet'}
          explanation={hasSales && today?.observedDays > 0 ? `${demand[today.demandLevel]}. Based on ${today.observedDays} past ${today.name}s with sales. This is an estimate, not a target.` : 'Paid bills will help us estimate sales for this day.'}
          action="Check bookings and arrange staff before opening."
          onDetails={() => onDetails('weekdays')} />
        <GuideCard title="When should staff be ready?"
          value={peak?.itemsQty > 0 ? peak.label : 'No busy hour found yet'}
          explanation={peak?.itemsQty > 0 ? `${peak.itemsQty} items were ordered in this hour across the selected period. It was your busiest hour by item count.` : 'We need more orders to find your busy hours.'}
          action="Keep waiters, the bar and kitchen ready before the rush."
          onDetails={() => onDetails('hours')} />
        <GuideCard title="What stock should I check?"
          value={unavailable.length ? `${unavailable.length} popular items unavailable` : prep ? `${prep.name}${prep.size ? ` (${prep.size})` : ''}` : 'No stock suggestion yet'}
          explanation={unavailable.length ? `${unavailable.slice(0, 3).map(item => item.name).join(', ')} sold before but are now marked unavailable. Check why before buying.` : prep ? `About ${prep.predictedWeekendQty} menu servings may sell from Friday to Sunday. This is expected sales, not a purchase quantity.` : 'Suggestions appear after paid sales are recorded.'}
          action="Count stock first, then buy only what is needed."
          onDetails={() => onDetails('combos')} />
        <GuideCard title="What food can waiters suggest?"
          value={combo ? `${combo.drinkName} + ${combo.foodName}` : 'No common pair found yet'}
          explanation={combo ? `Customers ordered these together on ${combo.count} visits in the selected period.` : 'We need more visits with both drinks and food to find a common pair.'}
          action="Ask if the guest would like food with their drink."
          onDetails={() => onDetails('combos')} />
        <GuideCard title="Are any bills unpaid?"
          value={unpaid ? `${unpaid.escapedCount} unpaid bills · ${rupees(unpaid.escapedValue)}` : 'No bill report available'}
          explanation="Bills marked as left without paying in the selected period. Cancelled or questioned items are listed separately in details."
          action="Review each unpaid bill with the manager."
          onDetails={() => onDetails('operations')} />
      </div>
    </section>
  );
}
