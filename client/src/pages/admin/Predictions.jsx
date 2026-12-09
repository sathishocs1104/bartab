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
  // A single visit should not be presented as a dependable daily pattern.
  const ready = sales?.meta.hasEnoughData && today?.observedDays >= 3;
  const peak = insights?.hourlyDemand.peakHours[0];
  const paidVisits = insights?.tableTurnover.reduce((sum, table) => sum + table.sessions, 0) || 0;
  const unavailable = insights?.menuHealth.unavailableTopSellers || [];
  const popular = [...(sales?.barMatrix.topBrands || []), ...(sales?.foodInsights.topItems || [])]
    .sort((a, b) => b.totalQty - a.totalQty).slice(0, 5);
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

        <div className="grid gap-4 md:grid-cols-2">
          <section className={card}>
            <h2 className="text-base font-bold text-content/75">Today’s expected sales</h2>
            <p className="mt-3 text-3xl font-extrabold">{ready ? `About ${rupees(today.predictedRevenue)}` : 'Still learning'}</p>
            <p className="mt-3 text-sm leading-relaxed text-content/70">
              {ready ? `Based on past ${today.name}s. Actual sales may be higher or lower.` : `We need sales from at least 3 different ${today?.name || 'matching week'}s before showing an estimate.`}
            </p>
            {ready && <p className="mt-4 rounded-2xl bg-tint/5 p-3 font-semibold">
              {today.demandLevel === 'HIGH' ? 'Usually a busy day. Have staff and popular items ready.' : today.demandLevel === 'LOW' ? 'Usually a quieter day. Prepare smaller batches and top up as needed.' : 'Plan for your usual service. Check today’s bookings too.'}
            </p>}
          </section>
          <section className={card}>
            <h2 className="text-base font-bold text-content/75">Your busiest time</h2>
            <p className="mt-3 text-3xl font-extrabold">{peak && paidVisits >= 3 ? `${hourLabel(peak.hour)} – ${hourLabel((peak.hour + 1) % 24)}` : 'Still learning'}</p>
            <p className="mt-3 text-sm leading-relaxed text-content/70">
              {peak && paidVisits >= 3 ? 'This hour had the most items ordered on paid bills. Times are in India time.' : 'More paid visits are needed to find a useful busy time.'}
            </p>
            {peak && paidVisits >= 3 && <p className="mt-4 rounded-2xl bg-tint/5 p-3 font-semibold">Have waiters, the bar and kitchen ready before this time.</p>}
          </section>
        </div>

        {popular.length > 0 && <section className={card}>
          <h2 className="text-xl font-extrabold">Keep these items ready</h2>
          <p className="mt-1 text-sm text-content/70">Your best-selling drinks and food in the last 90 days. Check what you already have before buying more.</p>
          <ul className="mt-4 divide-y divide-line/10">
            {popular.map(item => <li key={item.menuItemId} className="flex items-center justify-between gap-4 py-3">
              <span className="min-w-0 font-semibold">{itemLabel(item)}</span>
              <span className="shrink-0 text-sm text-content/70">{item.totalQty} sold</span>
            </li>)}
          </ul>
          <p className="mt-3 text-sm text-content/65">Counts use each item’s menu size, such as a plate, bottle or 30 ml serving.</p>
        </section>}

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
