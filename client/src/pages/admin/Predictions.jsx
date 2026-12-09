import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { rupees } from '../../lib/format.js';
import { PageHeader } from '../../components/ui.jsx';

const card = 'glass rounded-3xl p-5 sm:p-6';
const hourLabel = hour => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
const itemLabel = item => item.size && !item.name.toLowerCase().includes(item.size.toLowerCase())
  ? `${item.name} (${item.size})` : item.name;

export default function Predictions() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const [sales, insights] = await Promise.all([
        staffApi.get('/admin/predictions?days=90'),
        staffApi.get('/admin/insights?days=90'),
      ]);
      if (id === requestId.current) setReport({ sales, insights, updated: new Date() });
    } catch (e) {
      if (id === requestId.current) setError(e.message || 'Could not load sales. Please try again.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    return () => { requestId.current++; };
  }, [load]);

  const sales = report?.sales;
  const insights = report?.insights;
  const today = sales?.weekdays?.[sales.meta.todayWeekday];
  const plan = sales?.dailyPlan;
  const unavailable = insights?.menuHealth.unavailableTopSellers || [];
  const combo = insights?.combos.find(pair => pair.count >= 3);
  const leakage = insights?.leakage;

  return (
    <div className="space-y-5">
      <PageHeader title="Plan your business" subtitle="What to prepare, what sells well, and what needs your attention.">
        <button type="button" className="btn-ghost !w-auto !text-sm" disabled={loading} onClick={load}>
          {loading ? 'Updating…' : 'Refresh'}
        </button>
      </PageHeader>

      {error && <div role="alert" className={`${card} text-rose-glow`}>
        {error} {report && 'Showing the last loaded report.'}
      </div>}
      {!report && loading && <p role="status" className="py-10 text-center text-content/70">Checking your sales…</p>}

      {report && <>
        <p className="text-sm text-content/65">
          Uses the last 90 days automatically · Updated {report.updated.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST
        </p>

        {!sales.meta.hasEnoughData && <section className={card}>
          <h2 className="text-xl font-bold">Your sales report is getting started</h2>
          <p className="mt-2 text-content/75">Keep recording orders and closing paid bills. Your popular items and sales estimates will appear here automatically.</p>
        </section>}

        <section className={card}>
          <h2 className="text-xl font-extrabold">Today’s plan · {today?.name}</h2>
          <p className="mt-2 text-sm text-content/70">{plan?.ready
            ? `Based on ${plan.sampleDays} past ${today?.name}s at your bar. Recent weeks get more weight. Allow for bookings and local events; these are estimates.`
            : `Keep recording paid bills. We need at least 3 past ${today?.name}s to make a daily plan.`}</p>
        </section>

        {plan?.ready && <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <section className={card}>
              <h2 className="font-bold text-content/75">Customers today</h2>
              <p className="mt-3 text-3xl font-extrabold">{plan.customers ? `About ${plan.customers.expected}` : 'Guest counts needed'}</p>
              <p className="mt-3 text-sm text-content/70">{plan.customers ? `Past ${today?.name}s had ${plan.customers.low}–${plan.customers.high} customers. Repeat visits count separately.` : 'Record the number of guests when seating each group. Some past visits have no guest count.'}</p>
            </section>
            <section className={card}>
              <h2 className="font-bold text-content/75">Busiest hour</h2>
              <p className="mt-3 text-2xl font-extrabold">{plan.peak ? `${hourLabel(plan.peak.hour)} – ${hourLabel((plan.peak.hour + 1) % 24)}` : 'Still learning'}</p>
              <p className="mt-3 text-sm text-content/70">{plan.peak?.nextDay ? 'After midnight, following today’s service. India time.' : 'India time. Based on when the most tables were occupied on matching days.'}</p>
            </section>
            <section className={card}>
              <h2 className="font-bold text-content/75">Tables to keep ready</h2>
              <p className="mt-3 text-3xl font-extrabold">{plan.peak ? `About ${plan.peak.tables}` : 'Still learning'}</p>
              <p className="mt-3 text-sm text-content/70">Needed at the same time during the rush. You have {plan.availableTables} active tables.</p>
              {plan.peak?.tables > plan.availableTables && <p className="mt-2 text-sm font-bold text-amber-glow">Expected need is above your current table count. Plan seating and waiting times.</p>}
            </section>
            <section className={card}>
              <h2 className="font-bold text-content/75">Waiters for the rush</h2>
              <p className="mt-3 text-3xl font-extrabold">{plan.peak ? `${plan.peak.waiters} ready` : 'Still learning'}</p>
              <p className="mt-3 text-sm text-content/70">Starting guide: 1 waiter for every {plan.tablesPerWaiter} busy tables. Add help for large groups or slower service.</p>
              <p className="mt-2 text-sm text-content/70">{plan.availableWaiters} active waiter accounts. Check who is on shift.</p>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {[['Drinks likely to sell today', plan.drinks], ['Food likely to sell today', plan.food]].map(([title, products]) => <section key={title} className={card}>
              <h2 className="text-xl font-extrabold">{title}</h2>
              <p className="mt-2 text-sm text-content/70">Expected orders for the full day, in the menu size shown.</p>
              <ul className="mt-4 divide-y divide-line/10">
                {products.map(item => <li key={item.menuItemId} className="flex justify-between gap-4 py-3">
                  <div className="min-w-0 font-semibold">{itemLabel(item)}{!item.active && <p className="mt-1 text-sm text-amber-glow">Unavailable — check before service</p>}</div>
                  <span className="shrink-0 font-bold">About {item.qty}</span>
                </li>)}
              </ul>
              {!products.length && <p className="mt-3 text-sm text-content/70">Not enough orders on matching days to suggest quantities yet.</p>}
            </section>)}
          </div>
          {plan.foodGroups.length > 0 && <section className={card}>
            <h2 className="text-xl font-extrabold">Kitchen preparation</h2>
            <div className="mt-4 flex flex-wrap gap-3">{plan.foodGroups.map(group => <p key={group.name} className="rounded-2xl bg-tint/5 p-3"><span className="font-bold">{group.name}</span> · About {group.qty} servings</p>)}</div>
            <p className="mt-3 text-sm text-content/70">These totals include the food listed above. Use your recipes to work out ingredients. Check existing stock and prepare in batches.</p>
          </section>}
          <p className="text-sm text-content/65">Quantities are expected sales, not extra stock to buy. This plan uses recorded paid visits on matching days; days without records are not included.</p>
        </>}

        <section className={card}>
          <h2 className="text-xl font-extrabold">Regular customers likely to visit today</h2>
          <p className="mt-2 text-sm text-content/70">Visited on at least 3 of the last 5 {today?.name}s, including one of the last two. These are possible visits, not bookings. They are not extra customers to add to today’s estimate.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {(plan?.regularCustomers || []).map(customer => <article key={customer.id} className="rounded-2xl bg-tint/5 p-4">
              <h3 className="text-lg font-bold">{customer.name}</h3>
              <p className="mt-1 text-xs text-content/60">Phone ending {customer.phoneLast4}</p>
              <p className="mt-3 font-semibold">Visited {customer.visitedDays} of the last {customer.comparedDays} {today?.name}s</p>
              <p className="mt-2 text-sm text-content/75">{customer.arrivalHour !== null ? `Usually arrives ${hourLabel(customer.arrivalHour)} – ${hourLabel((customer.arrivalHour + 1) % 24)} IST` : 'Arrival time varies'}</p>
              {customer.usualGroupSize !== null && <p className="mt-2 text-sm text-content/75">Usually a group of {customer.usualGroupSize}, including this guest</p>}
              {customer.favouriteOrders.length > 0 && <p className="mt-2 text-sm text-content/75">Their group often orders: {customer.favouriteOrders.map(itemLabel).join(', ')}</p>}
            </article>)}
          </div>
          {!plan?.regularCustomers?.length && <p className="mt-2 text-sm text-content/70">No regular visit pattern found yet. Record the guest’s phone number when seating a group to recognise repeat visits.</p>}
        </section>

        <section className={card}>
          <h2 className="text-xl font-extrabold">Needs your attention</h2>
          <p className="mt-1 text-sm text-content/70">From the last 90 days.</p>
          <div className="mt-4 space-y-4">
            {leakage.escapedCount > 0 && <div className="rounded-2xl border border-amber-glow/30 bg-amber-glow/10 p-4">
              <p className="font-bold">{leakage.escapedCount} bills marked “left without paying” · {rupees(leakage.escapedValue)}</p>
              <p className="mt-1 text-sm">Review these bills and check whether payment has been collected.</p>
              <Link to="/admin/sessions" className="mt-3 inline-block py-2 text-sm font-bold underline">Check bills →</Link>
            </div>}
            {unavailable.length > 0 && <div className="rounded-2xl bg-tint/5 p-4">
              <p className="font-bold">Previously sold items are unavailable</p>
              <p className="mt-1 text-sm">Check stock and update the menu if these can be served again.</p>
              <ul className="mt-2 space-y-2 text-sm">
                {unavailable.slice(0, 5).map(item => <li key={item.id}>{itemLabel(item)} · {item.qtySold} sold</li>)}
              </ul>
              <Link to="/admin/menu" className="mt-3 inline-block py-2 text-sm font-bold underline">Update menu →</Link>
            </div>}
            {(leakage.voidedQty > 0 || leakage.disputedQty > 0) && <div className="rounded-2xl bg-tint/5 p-4">
              <p className="font-bold">{leakage.voidedQty} cancelled items · {leakage.disputedQty} items questioned by customers</p>
              <p className="mt-1 text-sm">Review the reasons with your team. These counts do not automatically mean money was lost.</p>
            </div>}
            {!leakage.escapedCount && !unavailable.length && !leakage.voidedQty && !leakage.disputedQty && <p className="text-content/70">No unpaid-bill, unavailable-item or order issues found in this report.</p>}
          </div>
        </section>

        {combo && <section className={card}>
          <h2 className="text-xl font-extrabold">One suggestion for your waiters</h2>
          <p className="mt-3 text-lg font-bold">Suggest {combo.foodName} with {combo.drinkName}.</p>
          <p className="mt-2 text-sm text-content/70">Guests ordered these together on {combo.count} visits in the last 90 days.</p>
        </section>}
      </>}
    </div>
  );
}
