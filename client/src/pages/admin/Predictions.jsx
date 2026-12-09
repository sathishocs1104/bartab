import { useCallback, useEffect, useRef, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { rupees } from '../../lib/format.js';
import { ErrorToast, PageHeader } from '../../components/ui.jsx';

const card = 'glass rounded-3xl p-5';
const monthInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(new Date());

const DEMAND_TONE = {
  HIGH: 'border-mint/40 bg-mint/10 text-mint',
  MEDIUM: 'border-sky-glow/50 bg-sky-glow/10 text-sky-glow',
  LOW: 'border-amber-glow/40 bg-amber-glow/10 text-amber-glow',
};

const TABS = [
  ['weekdays', 'Day-by-Day (Mon–Sun)'],
  ['matrix', 'Bar & Food Trends'],
  ['festivals', 'Festival Stocking'],
  ['monthly', 'Monthly Customers & Waiters'],
];

const pillBtn = (active) =>
  `min-h-[44px] rounded-2xl px-4 text-sm font-bold transition-all duration-200 active:scale-[.97] ${
    active
      ? 'bg-[#f3efff] dark:bg-violet-500/15 text-[#6d28d9] dark:text-accent border-[1.5px] border-[#7c3aed] shadow-sm'
      : 'bg-tint/10 text-content/75 hover:bg-tint/15 hover:text-content border border-transparent'
  }`;

function BarFill({ value, max, color = 'bg-accent' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-tint/10">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function Predictions() {
  const [days, setDays] = useState(90);
  const [month, setMonth] = useState(monthInIndia);
  const [tab, setTab] = useState('weekdays');
  const [selectedDay, setSelectedDay] = useState(null);
  const [selectedFestivalId, setSelectedFestivalId] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqRef.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ days: String(days), month });
      const res = await staffApi.get(`/admin/predictions?${qs}`);
      if (id === reqRef.current) {
        setData(res);
        setErr('');
        setSelectedDay((prev) => (prev !== null ? prev : res.meta.todayWeekday));
        setSelectedFestivalId((prev) => prev || res.festivals?.[0]?.id || null);
      }
    } catch (e) {
      if (id === reqRef.current) setErr(e.message);
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, [days, month]);

  useEffect(() => {
    load();
  }, [load]);

  const activeDay = data?.weekdays?.[selectedDay ?? data?.meta?.todayWeekday ?? 0];
  const activeFestival = data?.festivals?.find((f) => f.id === selectedFestivalId) || data?.festivals?.[0];
  const monthly = data?.monthlyStats;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales predictions & stats"
        subtitle="Weekday demand, bar & food category trends, festival stocking, and monthly customer/waiter insights."
      >
        <button className="btn-ghost !w-auto !text-sm" disabled={loading} onClick={load}>
          {loading ? 'Updating…' : 'Refresh'}
        </button>
      </PageHeader>

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" aria-label="History window">
            {[
              [30, 'Last 30 days'],
              [90, 'Last 90 days'],
              [180, 'Last 6 months'],
              [365, 'Last 1 year'],
            ].map(([val, label]) => (
              <button
                key={val}
                aria-pressed={days === val}
                onClick={() => setDays(val)}
                className={pillBtn(days === val)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-content/75">
            <span>Monthly report</span>
            <input
              type="month"
              className="input !min-h-[44px] !w-auto !py-2 !text-base"
              value={month}
              max={monthInIndia()}
              onChange={(e) => setMonth(e.target.value || monthInIndia())}
            />
          </label>
        </div>
        {data && (
          <p className="mt-3 text-sm text-content/65">
            Analyzed {data.meta.totalConfirmedItems} confirmed order lines ({data.meta.totalQty} units · {rupees(data.meta.totalRevenue)}) over {data.meta.dataSpanDays} active days.
          </p>
        )}
      </div>

      {!data && loading && (
        <p role="status" className="py-10 text-center text-content/70">
          Analyzing sales history…
        </p>
      )}

      {data && (
        <>
          {data.highlights.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {data.highlights.map((h) => (
                <div key={h.kind} className={`${card} animate-rise`}>
                  <p className="text-xs font-bold uppercase tracking-wider text-accent">{h.kind.replace('_', ' ')}</p>
                  <p className="mt-2 text-base font-extrabold leading-snug">{h.title}</p>
                  <p className="mt-1.5 text-xs text-content/65">{h.detail}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Prediction sections">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={pillBtn(tab === key)}
              >
                {label}
              </button>
            ))}
          </div>

          {!data.meta.hasEnoughData && tab !== 'festivals' && tab !== 'monthly' && (
            <div className={card}>
              <p className="font-semibold text-amber-glow">No closed paid sales found in the selected {days}-day window yet.</p>
              <p className="mt-1 text-sm text-content/65">
                Once bills are closed and paid, weekday demand predictions, top bar brands, and chicken vs veg trends will populate automatically.
              </p>
            </div>
          )}

          {tab === 'weekdays' && activeDay && (
            <div className="space-y-5 animate-rise">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {data.weekdays.map((d) => {
                  const active = d.index === activeDay.index;
                  const isToday = d.index === data.meta.todayWeekday;
                  return (
                    <button
                      key={d.short}
                      onClick={() => setSelectedDay(d.index)}
                      className={`glass rounded-3xl p-3.5 text-left transition-all active:scale-[.98] ${
                        active
                          ? 'border-[1.5px] border-[#7c3aed] bg-[#f3efff]/60 dark:bg-violet-500/15'
                          : 'hover:bg-tint/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold">{d.short}</span>
                        <span className={`chip !px-2 !py-0.5 !text-[10px] ${DEMAND_TONE[d.demandLevel]}`}>
                          {d.demandLevel}
                        </span>
                      </div>
                      <div className="mt-2 text-lg font-black">{rupees(d.predictedRevenue)}</div>
                      <div className="mt-0.5 text-xs text-content/65">
                        ~{d.predictedQty} items · {isToday ? 'Today' : d.predictedNextDate.slice(5)}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className={card}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold">
                      {activeDay.name} forecast · {activeDay.predictedNextDate}
                    </h2>
                    <p className="text-sm text-content/65">
                      Based on {activeDay.observedDays} active {activeDay.name}s · Avg {activeDay.avgBills} bills/day · Avg {activeDay.avgQty} items/day
                    </p>
                  </div>
                  <span className={`chip ${DEMAND_TONE[activeDay.demandLevel]}`}>
                    {activeDay.demandLevel} DEMAND ({activeDay.demandIndex}x weekly avg)
                  </span>
                </div>

                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <div className="rounded-2xl bg-tint/5 p-4">
                    <h3 className="text-lg font-bold">Bar & Drinks demand on {activeDay.short}</h3>
                    {!activeDay.drinkFamilies.length && (
                      <p className="mt-2 text-sm text-content/60">No bar sales recorded on {activeDay.name}s yet.</p>
                    )}
                    <div className="mt-3 space-y-3">
                      {activeDay.drinkFamilies.map((f) => (
                        <div key={f.family}>
                          <div className="mb-1 flex justify-between text-sm">
                            <span className="font-semibold">
                              {f.family} <span className="text-xs text-content/60">({f.sharePercent}%)</span>
                            </span>
                            <span className="font-semibold">
                              ~{f.predictedQty}/day · {rupees(f.avgRevenue)}
                            </span>
                          </div>
                          <BarFill value={f.avgQty} max={activeDay.drinkFamilies[0]?.avgQty || 1} color="bg-sky-glow" />
                        </div>
                      ))}
                    </div>

                    {activeDay.topBarItems.length > 0 && (
                      <>
                        <h4 className="mt-5 text-sm font-bold text-content/80">Top Bar Brands on {activeDay.short}</h4>
                        <ul className="mt-2 space-y-2 text-sm">
                          {activeDay.topBarItems.slice(0, 6).map((item) => (
                            <li key={item.menuItemId} className="flex justify-between gap-2 rounded-xl bg-tint/5 px-3 py-2">
                              <span className="truncate font-medium">
                                {item.name} {item.size ? <span className="text-xs text-content/60">({item.size})</span> : null}
                              </span>
                              <span className="shrink-0 font-bold text-sky-glow">~{item.predictedQty}/day</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>

                  <div className="rounded-2xl bg-tint/5 p-4">
                    <h3 className="text-lg font-bold">Food demand on {activeDay.short} (Chicken vs Veg)</h3>
                    {!activeDay.foodSegments.length && (
                      <p className="mt-2 text-sm text-content/60">No food sales recorded on {activeDay.name}s yet.</p>
                    )}
                    <div className="mt-3 space-y-3">
                      {activeDay.foodSegments.map((f) => (
                        <div key={f.segment}>
                          <div className="mb-1 flex justify-between text-sm">
                            <span className="font-semibold">
                              {f.segment} <span className="text-xs text-content/60">({f.sharePercent}%)</span>
                            </span>
                            <span className="font-semibold">
                              ~{f.predictedQty}/day · {rupees(f.avgRevenue)}
                            </span>
                          </div>
                          <BarFill value={f.avgQty} max={activeDay.foodSegments[0]?.avgQty || 1} color="bg-mint" />
                        </div>
                      ))}
                    </div>

                    {activeDay.topFoodItems.length > 0 && (
                      <>
                        <h4 className="mt-5 text-sm font-bold text-content/80">Top Food Dishes on {activeDay.short}</h4>
                        <ul className="mt-2 space-y-2 text-sm">
                          {activeDay.topFoodItems.slice(0, 6).map((item) => (
                            <li key={item.menuItemId} className="flex justify-between gap-2 rounded-xl bg-tint/5 px-3 py-2">
                              <span className="truncate font-medium">
                                {item.name} <span className="text-xs text-content/60">· {item.segment}</span>
                              </span>
                              <span className="shrink-0 font-bold text-mint">~{item.predictedQty}/day</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'matrix' && (
            <div className="space-y-5 animate-rise">
              <section className={card}>
                <h2 className="text-lg font-bold">Bar drink types · Mon to Sun avg daily qty</h2>
                <p className="mt-1 text-sm text-content/65">Spot which days Beer, Whiskey, Vodka, Rum, or Cocktails peak.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Drink Type</th>
                        {data.weekdays.map((w) => (
                          <th key={w.short} className="px-2 py-3 text-right">{w.short}</th>
                        ))}
                        <th className="px-2 py-3 text-right">Peak Day</th>
                        <th className="px-2 py-3 text-right">Next 7d Est.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.barMatrix.drinkFamilies.map((row) => (
                        <tr key={row.family} className="border-b border-line/5">
                          <td className="px-2 py-3 font-semibold">{row.family}</td>
                          {row.days.map((d) => (
                            <td key={d.dayIndex} className="px-2 py-3 text-right tabular-nums">{d.avgQty}</td>
                          ))}
                          <td className="px-2 py-3 text-right font-bold text-sky-glow">{row.peakDayShort}</td>
                          <td className="px-2 py-3 text-right font-bold">{row.predictedNext7DaysQty}</td>
                        </tr>
                      ))}
                      {!data.barMatrix.drinkFamilies.length && (
                        <tr><td colSpan={10} className="py-4 text-center text-content/60">No bar drink history yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className={card}>
                <h2 className="text-lg font-bold">Top Bar brands / items · Mon to Sun</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Brand / Item</th>
                        {data.weekdays.map((w) => (
                          <th key={w.short} className="px-2 py-3 text-right">{w.short}</th>
                        ))}
                        <th className="px-2 py-3 text-right">Peak</th>
                        <th className="px-2 py-3 text-right">7d Forecast</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.barMatrix.topBrands.map((row) => (
                        <tr key={row.menuItemId} className="border-b border-line/5">
                          <td className="px-2 py-3">
                            <div className="font-semibold">{row.name}</div>
                            <div className="text-xs text-content/60">{row.category}{row.size ? ` · ${row.size}` : ''}</div>
                          </td>
                          {row.days.map((d) => (
                            <td key={d.dayIndex} className="px-2 py-3 text-right tabular-nums">{d.avgQty}</td>
                          ))}
                          <td className="px-2 py-3 text-right font-bold text-sky-glow">{row.peakDayShort}</td>
                          <td className="px-2 py-3 text-right font-bold">{row.predictedNext7DaysQty}</td>
                        </tr>
                      ))}
                      {!data.barMatrix.topBrands.length && (
                        <tr><td colSpan={10} className="py-4 text-center text-content/60">No brand sales history yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className={card}>
                <h2 className="text-lg font-bold">Food demand · Chicken vs Veg vs Seafood vs Mutton</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.foodInsights.segments.map((seg) => (
                    <div key={seg.segment} className="rounded-2xl bg-tint/5 p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{seg.segment}</span>
                        <span className="text-sm font-black text-mint">{seg.sharePercent}%</span>
                      </div>
                      <div className="mt-1 text-xs text-content/65">
                        {seg.totalQty} orders · {rupees(seg.totalRevenue)} · Peak: {seg.peakDay}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Food Segment</th>
                        {data.weekdays.map((w) => (
                          <th key={w.short} className="px-2 py-3 text-right">{w.short}</th>
                        ))}
                        <th className="px-2 py-3 text-right">Peak Day</th>
                        <th className="px-2 py-3 text-right">7d Forecast</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.foodInsights.segments.map((row) => (
                        <tr key={row.segment} className="border-b border-line/5">
                          <td className="px-2 py-3 font-semibold">{row.segment}</td>
                          {row.days.map((d) => (
                            <td key={d.dayIndex} className="px-2 py-3 text-right tabular-nums">{d.avgQty}</td>
                          ))}
                          <td className="px-2 py-3 text-right font-bold text-mint">{row.peakDayShort}</td>
                          <td className="px-2 py-3 text-right font-bold">{row.predictedNext7DaysQty}</td>
                        </tr>
                      ))}
                      {!data.foodInsights.segments.length && (
                        <tr><td colSpan={10} className="py-4 text-center text-content/60">No food sales history yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === 'festivals' && activeFestival && (
            <div className="space-y-5 animate-rise">
              <div className="flex flex-wrap gap-2">
                {data.festivals.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFestivalId(f.id)}
                    className={`${pillBtn(f.id === activeFestival.id)} !h-auto !py-2 text-left`}
                  >
                    <div>{f.name}</div>
                    <div className="text-[11px] font-medium opacity-75">
                      {f.date} {f.daysUntil >= 0 ? `· in ${f.daysUntil}d` : ''}
                    </div>
                  </button>
                ))}
              </div>

              <div className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold">{activeFestival.name}</h2>
                    <p className="text-sm text-content/65">
                      {activeFestival.date} · {activeFestival.windowDays}-day surge window · Focus: {activeFestival.focus}
                    </p>
                  </div>
                  <span className="chip border-amber-glow/40 bg-amber-glow/10 text-amber-glow">
                    {activeFestival.source === 'HISTORICAL'
                      ? 'Based on your past festival sales'
                      : `Projected (+${activeFestival.expectedSurgePercent}% bar / +${activeFestival.foodSurgePercent}% food)`}
                  </span>
                </div>

                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <div className="rounded-2xl bg-tint/5 p-4">
                    <h3 className="text-lg font-bold">Bar stock to prepare</h3>
                    {!activeFestival.barStockRecommendations.length && (
                      <p className="mt-2 text-sm text-content/60">Need bar sales history to compute item-level quantities.</p>
                    )}
                    <ul className="mt-3 space-y-2 text-sm">
                      {activeFestival.barStockRecommendations.map((item) => (
                        <li key={item.menuItemId} className="flex items-center justify-between gap-2 rounded-xl bg-tint/5 px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{item.name} {item.size ? `(${item.size})` : ''}</div>
                            <div className="text-xs text-content/60">{item.category} · Normal ~{item.normalDailyQty}/day</div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-extrabold text-sky-glow">{item.recommendedWindowQty} units</div>
                            <div className="text-[11px] font-semibold text-mint">+{item.upliftPercent}% surge</div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl bg-tint/5 p-4">
                    <h3 className="text-lg font-bold">Food prep & kitchen stock</h3>
                    {!activeFestival.foodStockRecommendations.length && (
                      <p className="mt-2 text-sm text-content/60">Need food sales history to compute dish-level quantities.</p>
                    )}
                    <ul className="mt-3 space-y-2 text-sm">
                      {activeFestival.foodStockRecommendations.map((item) => (
                        <li key={item.menuItemId} className="flex items-center justify-between gap-2 rounded-xl bg-tint/5 px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{item.name}</div>
                            <div className="text-xs text-content/60">{item.segment} · Normal ~{item.normalDailyQty}/day</div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-extrabold text-mint">{item.recommendedWindowQty} orders</div>
                            <div className="text-[11px] font-semibold text-mint">+{item.upliftPercent}% surge</div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'monthly' && monthly && (
            <div className="space-y-5 animate-rise">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Repeat customers ({monthly.month})</p>
                  <div className="mt-2 text-3xl font-black">{monthly.repeatCustomerCount}</div>
                  <p className="mt-2 text-xs text-content/60">{monthly.repeatVisitsTotal} repeat visits out of {monthly.uniqueCustomers} guests</p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Repeat customer spend</p>
                  <div className="mt-2 text-3xl font-black">{rupees(monthly.repeatRevenueTotal)}</div>
                  <p className="mt-2 text-xs text-content/60">{monthly.repeatRevenueSharePercent}% of monthly revenue ({rupees(monthly.totalMonthlyRevenue)})</p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Max visits by a guest</p>
                  <div className="mt-2 text-3xl font-black">{monthly.maxVisitsCount}</div>
                  <p className="mt-2 text-xs text-content/60">
                    {monthly.maxVisitCustomers[0] ? `${monthly.maxVisitCustomers[0].name} · ${rupees(monthly.maxVisitCustomers[0].totalSpent)}` : 'No visits yet'}
                  </p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Top waiter (customers)</p>
                  <div className="mt-2 truncate text-3xl font-black">{monthly.waiterAttendance[0]?.name || '—'}</div>
                  <p className="mt-2 text-xs text-content/60">
                    {monthly.waiterAttendance[0] ? `${monthly.waiterAttendance[0].customersAttended} customers · ${monthly.waiterAttendance[0].sessionsServed} sessions` : 'No waiter data'}
                  </p>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <section className={card}>
                  <h2 className="text-lg font-bold">Repeated customers & spend ({monthly.month})</h2>
                  <p className="mt-1 text-sm text-content/65">Guests with 2+ paid visits this month, ranked by total spend.</p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line/15 text-content/60">
                        <tr>
                          <th className="py-3 pr-2">Customer</th>
                          <th className="px-2 py-3 text-right">Visits</th>
                          <th className="px-2 py-3 text-right">Total Spend</th>
                          <th className="py-3 pl-2 text-right">Avg / Visit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthly.repeatedCustomers.map((c) => (
                          <tr key={c.key} className="border-b border-line/5">
                            <td className="py-3 pr-2">
                              <div className="font-semibold">{c.name}</div>
                              <div className="text-xs text-content/60">
                                {c.phone || 'Device-matched'}
                                {c.topItems.length ? ` · Likes ${c.topItems.map((i) => i.name).join(', ')}` : ''}
                              </div>
                            </td>
                            <td className="px-2 py-3 text-right font-bold">{c.visits}</td>
                            <td className="px-2 py-3 text-right font-bold text-mint">{rupees(c.totalSpent)}</td>
                            <td className="py-3 pl-2 text-right">{rupees(c.avgSpent)}</td>
                          </tr>
                        ))}
                        {!monthly.repeatedCustomers.length && (
                          <tr><td colSpan={4} className="py-4 text-center text-content/60">No repeat customers recorded in {monthly.month} yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className={card}>
                  <h2 className="text-lg font-bold">Most frequent visitors (max times)</h2>
                  <p className="mt-1 text-sm text-content/65">Ranked by number of visits in {monthly.month}.</p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line/15 text-content/60">
                        <tr>
                          <th className="py-3 pr-2">Customer</th>
                          <th className="px-2 py-3 text-right">Visits</th>
                          <th className="py-3 pl-2 text-right">Total Spend</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthly.maxVisitCustomers.map((c, idx) => (
                          <tr key={c.key} className="border-b border-line/5">
                            <td className="py-3 pr-2">
                              <span className="mr-2 text-xs font-bold text-accent">#{idx + 1}</span>
                              <span className="font-semibold">{c.name}</span>
                              {c.phone && <span className="ml-2 text-xs text-content/60">{c.phone}</span>}
                            </td>
                            <td className="px-2 py-3 text-right font-extrabold text-sky-glow">{c.visits}×</td>
                            <td className="py-3 pl-2 text-right font-semibold">{rupees(c.totalSpent)}</td>
                          </tr>
                        ))}
                        {!monthly.maxVisitCustomers.length && (
                          <tr><td colSpan={3} className="py-4 text-center text-content/60">No paid visits in {monthly.month} yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              <section className={card}>
                <h2 className="text-lg font-bold">Waiter customer attendance ({monthly.month})</h2>
                <p className="mt-1 text-sm text-content/65">Which waiter attended the most customers (based on party headcount & sessions served).</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Waiter</th>
                        <th className="px-2 py-3 text-right">Customers Attended</th>
                        <th className="px-2 py-3 text-right">Tables Seated</th>
                        <th className="px-2 py-3 text-right">Sessions Served</th>
                        <th className="px-2 py-3 text-right">Bills Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthly.waiterAttendance.map((w, idx) => (
                        <tr key={w.id} className="border-b border-line/5">
                          <td className="px-2 py-3 font-semibold">
                            <span className="mr-2 text-xs font-bold text-accent">#{idx + 1}</span>
                            {w.name}
                            {!w.active && <span className="ml-2 text-xs text-content/50">(disabled)</span>}
                          </td>
                          <td className="px-2 py-3 text-right font-extrabold text-mint">{w.customersAttended}</td>
                          <td className="px-2 py-3 text-right">{w.tablesSeated}</td>
                          <td className="px-2 py-3 text-right">{w.sessionsServed}</td>
                          <td className="px-2 py-3 text-right font-semibold">{rupees(w.revenueGenerated)}</td>
                        </tr>
                      ))}
                      {!monthly.waiterAttendance.length && (
                        <tr><td colSpan={5} className="py-4 text-center text-content/60">No waiters found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
