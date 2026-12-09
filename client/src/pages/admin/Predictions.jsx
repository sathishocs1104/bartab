import OwnerQuickGuide from '../../components/OwnerQuickGuide.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { rupees } from '../../lib/format.js';
import { ErrorToast, PageHeader } from '../../components/ui.jsx';
import Select from '../../components/Select.jsx';

const card = 'glass rounded-3xl p-5';
const monthInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(new Date());

const formatMonthDisplay = (ym) => (/^\d{4}-\d{2}$/.test(ym || '') ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : ym);
const formatDateDisplay = (ymd) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd || '') ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : ymd);

const recentMonthOptions = () => {
  const [y, m] = monthInIndia().split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const value = d.toISOString().slice(0, 7);
    const label = formatMonthDisplay(value);
    return { value, label };
  });
};

const DEMAND_TONE = {
  HIGH: 'border-mint/40 bg-mint/10 text-mint',
  MEDIUM: 'border-sky-glow/50 bg-sky-glow/10 text-sky-glow',
  LOW: 'border-amber-glow/40 bg-amber-glow/10 text-amber-glow',
};

const DEMAND_LABEL = { HIGH: 'Busy', MEDIUM: 'Usual', LOW: 'Quiet' };

const TABS = [
  ['overview', 'Quick guide'],
  ['weekdays', 'Daily sales'],
  ['matrix', 'Drinks & food sales'],
  ['festivals', 'Festival planning'],
  ['monthly', 'Customers & Waiters'],
  ['hours', 'Busy hours & offers'],
  ['combos', 'Food pairs & stock'],
  ['operations', 'Tables & unpaid bills'],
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
  const [tab, setTab] = useState('overview');
  const [selectedDay, setSelectedDay] = useState(null);
  const [selectedFestivalId, setSelectedFestivalId] = useState(null);
  const [data, setData] = useState(null);
  const [insights, setInsights] = useState(null);
  const [selectedHour, setSelectedHour] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqRef.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ days: String(days), month });
      const [res, ins] = await Promise.all([
        staffApi.get(`/admin/predictions?${qs}`),
        staffApi.get(`/admin/insights?days=${days}`),
      ]);
      if (id === reqRef.current) {
        setData(res);
        setInsights(ins);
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
        title="Understand your bar sales"
        subtitle="See what is selling, when you are busy, and what to check next."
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
          <div className="flex items-center gap-2 text-sm font-semibold text-content/75">
            <span>Monthly report</span>
            <Select
              ariaLabel="Monthly report"
              className="!min-h-[44px] !w-40"
              value={month}
              onChange={setMonth}
              options={recentMonthOptions()}
            />
          </div>
        </div>
        {data && (
          <p className="mt-3 text-sm text-content/65">
            {data.meta.totalQty} items sold · {rupees(data.meta.totalRevenue)} in sales · {data.meta.dataSpanDays} days with sales.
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
          {tab !== 'overview' && data.highlights.length > 0 && (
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

          {tab === 'overview' && <OwnerQuickGuide data={data} insights={insights} onDetails={setTab} />}

          {!data.meta.hasEnoughData && tab !== 'overview' && tab !== 'festivals' && tab !== 'monthly' && (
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
                          {DEMAND_LABEL[d.demandLevel]}
                        </span>
                      </div>
                      <div className="mt-2 text-lg font-black">{rupees(d.predictedRevenue)}</div>
                      <div className="mt-0.5 text-xs text-content/65">
                        ~{d.predictedQty} items · {isToday ? 'Today' : formatDateDisplay(d.predictedNextDate)}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className={card}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold">
                      {activeDay.name}: expected sales · {formatDateDisplay(activeDay.predictedNextDate)}
                    </h2>
                    <p className="text-sm text-content/65">
                      Sales recorded on {activeDay.observedDays} past {activeDay.name}s. Average per day: {activeDay.avgBills} bills and {activeDay.avgQty} items. Future sales may change.
                    </p>
                  </div>
                  <span className={`chip ${DEMAND_TONE[activeDay.demandLevel]}`}>
                    {DEMAND_LABEL[activeDay.demandLevel]} compared with a usual day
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
                <h2 className="text-lg font-bold">Drinks sold on each day of the week</h2>
                <p className="mt-1 text-sm text-content/65">Spot which days Beer, Whiskey, Vodka, Rum, or Cocktails peak.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Drink Type</th>
                        {data.weekdays.map((w) => (
                          <th key={w.short} className="px-2 py-3 text-right">{w.short}</th>
                        ))}
                        <th className="px-2 py-3 text-right">Busiest day</th>
                        <th className="px-2 py-3 text-right">Next 7 days (estimate)</th>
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
                        <th className="px-2 py-3 text-right">Next 7 days (estimate)</th>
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
                        <th className="px-2 py-3 text-right">Busiest day</th>
                        <th className="px-2 py-3 text-right">Next 7 days (estimate)</th>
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
                      {formatDateDisplay(f.date)} {f.daysUntil >= 0 ? `· in ${f.daysUntil}d` : ''}
                    </div>
                  </button>
                ))}
              </div>

              <div className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold">{activeFestival.name}</h2>
                    <p className="text-sm text-content/65">
                      {formatDateDisplay(activeFestival.date)} · Planning for {activeFestival.windowDays} days · Focus: {activeFestival.focus}
                    </p>
                  </div>
                  <span className="chip border-amber-glow/40 bg-amber-glow/10 text-amber-glow">
                    {activeFestival.source === 'HISTORICAL'
                      ? 'Based on your past festival sales'
                      : `Estimate: ${activeFestival.expectedSurgePercent}% more drinks / ${activeFestival.foodSurgePercent}% more food`}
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
                            <div className="text-[11px] font-semibold text-mint">{item.upliftPercent}% above usual</div>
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
                            <div className="text-[11px] font-semibold text-mint">{item.upliftPercent}% above usual</div>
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
                  <p className="text-sm font-semibold text-content/70">Repeat customers ({formatMonthDisplay(monthly.month)})</p>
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
                  <h2 className="text-lg font-bold">Repeated customers & spend ({formatMonthDisplay(monthly.month)})</h2>
                  <p className="mt-1 text-sm text-content/65">Guests with 2+ paid visits this month, ranked by total spend.</p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line/15 text-content/60">
                        <tr>
                          <th className="py-3 pr-2">Customer</th>
                          <th className="px-2 py-3 text-right">Visits</th>
                          <th className="px-2 py-3 text-right">Total spent</th>
                          <th className="py-3 pl-2 text-right">Average spend per visit</th>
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
                          <tr><td colSpan={4} className="py-4 text-center text-content/60">No repeat customers recorded in {formatMonthDisplay(monthly.month)} yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className={card}>
                  <h2 className="text-lg font-bold">Most frequent visitors (max times)</h2>
                  <p className="mt-1 text-sm text-content/65">Ranked by number of visits in {formatMonthDisplay(monthly.month)}.</p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line/15 text-content/60">
                        <tr>
                          <th className="py-3 pr-2">Customer</th>
                          <th className="px-2 py-3 text-right">Visits</th>
                          <th className="py-3 pl-2 text-right">Total spent</th>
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
                          <tr><td colSpan={3} className="py-4 text-center text-content/60">No paid visits in {formatMonthDisplay(monthly.month)} yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              <section className={card}>
                <h2 className="text-lg font-bold">Customers served by each waiter ({formatMonthDisplay(monthly.month)})</h2>
                <p className="mt-1 text-sm text-content/65">Which waiter attended the most customers (based on party headcount & sessions served).</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Waiter</th>
                        <th className="px-2 py-3 text-right">Customers Attended</th>
                        <th className="px-2 py-3 text-right">Tables Seated</th>
                        <th className="px-2 py-3 text-right">Sessions Served</th>
                        <th className="px-2 py-3 text-right">Bill sales</th>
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

              {insights?.retention && (
                <div className="grid gap-5 lg:grid-cols-2">
                  <section className={card}>
                    <h2 className="text-lg font-bold">Regular customers absent for 30+ days</h2>
                    <p className="mt-1 text-sm text-content/65">Repeat guests from the last {insights.lookbackDays} days who haven&apos;t visited recently.</p>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-line/15 text-content/60">
                          <tr>
                            <th className="py-3 pr-2">Guest</th>
                            <th className="px-2 py-3 text-right">Past Visits</th>
                            <th className="px-2 py-3 text-right">Total spent</th>
                            <th className="py-3 pl-2 text-right">Last Seen</th>
                          </tr>
                        </thead>
                        <tbody>
                          {insights.retention.atRiskRegulars.map((c) => (
                            <tr key={c.key} className="border-b border-line/5">
                              <td className="py-3 pr-2">
                                <div className="font-semibold">{c.name}</div>
                                <div className="text-xs text-content/60">
                                  {c.phone || 'Device-matched'}
                                  {c.favoriteItems.length ? ` · Fav: ${c.favoriteItems.join(', ')}` : ''}
                                </div>
                              </td>
                              <td className="px-2 py-3 text-right font-bold">{c.visits}</td>
                              <td className="px-2 py-3 text-right font-semibold">{rupees(c.totalSpent)}</td>
                              <td className="py-3 pl-2 text-right text-amber-glow font-semibold">{c.daysSinceLastVisit}d ago</td>
                            </tr>
                          ))}
                          {!insights.retention.atRiskRegulars.length && (
                            <tr><td colSpan={4} className="py-4 text-center text-content/60">No regular customers absent for 30+ days found.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className={card}>
                    <h2 className="text-lg font-bold">VIP & big-group hosts</h2>
                    <p className="mt-1 text-sm text-content/65">High-spend guests and hosts bringing larger groups (last {insights.lookbackDays} days).</p>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-line/15 text-content/60">
                          <tr>
                            <th className="py-3 pr-2">Host</th>
                            <th className="px-2 py-3 text-right">Avg Group</th>
                            <th className="px-2 py-3 text-right">Visits</th>
                            <th className="py-3 pl-2 text-right">Total spent</th>
                          </tr>
                        </thead>
                        <tbody>
                          {insights.retention.vipGroupHosts.map((c) => (
                            <tr key={c.key} className="border-b border-line/5">
                              <td className="py-3 pr-2">
                                <div className="font-semibold">{c.name}</div>
                                <div className="text-xs text-content/60">{c.phone || 'Device-matched'}</div>
                              </td>
                              <td className="px-2 py-3 text-right font-bold text-sky-glow">{c.avgPartySize}</td>
                              <td className="px-2 py-3 text-right">{c.visits}</td>
                              <td className="py-3 pl-2 text-right font-bold text-mint">{rupees(c.totalSpent)}</td>
                            </tr>
                          ))}
                          {!insights.retention.vipGroupHosts.length && (
                            <tr><td colSpan={4} className="py-4 text-center text-content/60">No VIP group hosts yet.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {tab === 'hours' && insights && (
            <div className="space-y-5 animate-rise">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Busiest hour</p>
                  <div className="mt-2 text-3xl font-black">{insights.hourlyDemand.peakHours[0]?.label || '—'}</div>
                  <p className="mt-2 text-xs text-content/60">
                    {insights.hourlyDemand.peakHours[0] ? `${insights.hourlyDemand.peakHours[0].itemsQty} items · ${insights.hourlyDemand.peakHours[0].bills} bills` : 'No hourly data yet'}
                  </p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Suggested Happy Hours</p>
                  <div className="mt-2 text-xl font-black text-sky-glow">
                    {insights.hourlyDemand.suggestedHappyHours.length ? insights.hourlyDemand.suggestedHappyHours.join(', ') : '—'}
                  </div>
                  <p className="mt-2 text-xs text-content/60">Slowest afternoon/evening slots (14:00–21:00)</p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Sales after offer discounts</p>
                  <div className="mt-2 text-3xl font-black text-mint">{rupees(insights.offerRoi.totalOfferRevenue)}</div>
                  <p className="mt-2 text-xs text-content/60">Sales generated on discounted lines</p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Total discount given</p>
                  <div className="mt-2 text-3xl font-black text-amber-glow">{rupees(insights.offerRoi.totalDiscountGiven)}</div>
                  <p className="mt-2 text-xs text-content/60">Across all offers in last {insights.lookbackDays} days</p>
                </div>
              </div>

              <section className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Hour-by-hour demand (India time)</h2>
                    <p className="text-sm text-content/65">Tap an hour bar to see item volume, weekday vs weekend split, and bill revenue.</p>
                  </div>
                </div>
                {(() => {
                  const maxH = Math.max(1, ...insights.hourlyDemand.hours.map((h) => h.itemsQty));
                  return (
                    <>
                      <div className="mt-5 overflow-x-auto pb-2">
                        <div className="flex h-48 items-end gap-2" style={{ minWidth: 640 }}>
                          {insights.hourlyDemand.hours.map((h) => (
                            <button
                              key={h.hour}
                              onClick={() => setSelectedHour(h.hour)}
                              className="group flex h-full min-w-0 flex-1 flex-col justify-end gap-2 text-center"
                              title={`${h.label}: ${h.itemsQty} items · ${rupees(h.revenue)}`}
                            >
                              <span
                                className={`block w-full rounded-t-md ${selectedHour === h.hour ? 'bg-mint' : 'bg-violet-400 group-hover:bg-sky-glow'}`}
                                style={{ height: Math.max(3, (h.itemsQty / maxH) * 150) }}
                              />
                              <span className="h-5 text-[10px] text-content/65">{String(h.hour).padStart(2, '0')}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-content/75">
                        {selectedHour !== null && insights.hourlyDemand.hours[selectedHour]
                          ? `${insights.hourlyDemand.hours[selectedHour].label}: ${insights.hourlyDemand.hours[selectedHour].itemsQty} items (Weekday: ${insights.hourlyDemand.hours[selectedHour].weekdayQty} · Weekend: ${insights.hourlyDemand.hours[selectedHour].weekendQty}) · ${insights.hourlyDemand.hours[selectedHour].bills} bills · ${rupees(insights.hourlyDemand.hours[selectedHour].revenue)}`
                          : 'Tap any hour bar for staffing & rush details.'}
                      </p>
                    </>
                  );
                })()}
              </section>

              <section className={card}>
                <h2 className="text-lg font-bold">Sales from offers</h2>
                <p className="mt-1 text-sm text-content/65">See sales after discounts for each offer. These amounts are sales, not profit; item costs are not included.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Offer</th>
                        <th className="px-2 py-3">Type</th>
                        <th className="px-2 py-3 text-right">Items sold</th>
                        <th className="px-2 py-3 text-right">Discount Given</th>
                        <th className="px-2 py-3 text-right">Sales after discount</th>
                        <th className="px-2 py-3 text-right">Sales per ₹1 discount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.offerRoi.offers.map((o) => (
                        <tr key={o.id} className="border-b border-line/5">
                          <td className="px-2 py-3 font-semibold">
                            {o.name} {!o.active && <span className="text-xs text-content/50">(paused)</span>}
                          </td>
                          <td className="px-2 py-3"><span className="chip border-line/20 bg-tint/5">{o.kind}</span></td>
                          <td className="px-2 py-3 text-right">{o.unitsSold}</td>
                          <td className="px-2 py-3 text-right text-amber-glow">{rupees(o.discountGiven)}</td>
                          <td className="px-2 py-3 text-right font-bold text-mint">{rupees(o.netRevenue)}</td>
                          <td className="px-2 py-3 text-right font-bold">{o.roiMultiple ? `${o.roiMultiple}x` : '—'}</td>
                        </tr>
                      ))}
                      {!insights.offerRoi.offers.length && (
                        <tr><td colSpan={6} className="py-4 text-center text-content/60">No offers configured yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === 'combos' && insights && (
            <div className="space-y-5 animate-rise">
              <div className="grid gap-5 lg:grid-cols-2">
                <section className={card}>
                  <h2 className="text-lg font-bold">Top Drink + Food combos</h2>
                  <p className="mt-1 text-sm text-content/65">Customers often order these drinks and food together. Waiters can suggest the food when a guest orders the drink.</p>
                  <ul className="mt-4 space-y-2 text-sm">
                    {insights.combos.map((c, idx) => (
                      <li key={`${c.drinkId}-${c.foodId}`} className="flex items-center justify-between gap-3 rounded-2xl bg-tint/5 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <span className="mr-2 text-xs font-bold text-accent">#{idx + 1}</span>
                          <span className="font-semibold">{c.drinkName}</span>
                          <span className="mx-1.5 text-content/50">+</span>
                          <span className="font-semibold text-mint">{c.foodName}</span>
                        </div>
                        <div className="max-w-[45%] shrink-0 text-right">
                          <div className="font-bold">{c.count}×</div>
                          <div className="text-xs text-content/70">Food included in {c.confidencePercent}% of visits with this drink</div>
                        </div>
                      </li>
                    ))}
                    {!insights.combos.length && <p className="py-4 text-center text-content/60">Need more sessions with both drinks and food.</p>}
                  </ul>
                </section>

                <section className={card}>
                  <h2 className="text-lg font-bold">Weekend stock prep list (Fri–Sun)</h2>
                  <p className="mt-1 text-sm text-content/65">Expected sales in menu servings, using each item’s listed size. Check stock already available before buying more.</p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line/15 text-content/60">
                        <tr>
                          <th className="py-2.5 pr-2">Item</th>
                          <th className="px-2 py-2.5 text-right">Fri–Sun (estimate)</th>
                          <th className="py-2.5 pl-2 text-right">7 days (estimate)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {insights.menuHealth.weekendPrepList.map((item) => (
                          <tr key={item.menuItemId} className="border-b border-line/5">
                            <td className="py-2.5 pr-2">
                              <div className="font-semibold">{item.name} {item.size ? `(${item.size})` : ''}</div>
                              <div className="text-xs text-content/60">{item.category}</div>
                            </td>
                            <td className="px-2 py-2.5 text-right font-bold text-sky-glow">{item.predictedWeekendQty}</td>
                            <td className="py-2.5 pl-2 text-right font-bold">{item.predictedWeeklyQty}</td>
                          </tr>
                        ))}
                        {!insights.menuHealth.weekendPrepList.length && (
                          <tr><td colSpan={3} className="py-4 text-center text-content/60">Record paid sales to see suggested quantities.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {insights.menuHealth.unavailableTopSellers.length > 0 && (
                <section className={card}>
                  <h2 className="text-lg font-bold text-amber-glow">Check these popular items: marked unavailable</h2>
                  <p className="mt-1 text-sm text-content/65">These items had strong sales but are currently marked unavailable on the menu.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {insights.menuHealth.unavailableTopSellers.map((m) => (
                      <div key={m.id} className="flex items-center justify-between rounded-2xl border border-amber-glow/30 bg-amber-glow/10 px-3.5 py-2.5 text-sm">
                        <div className="min-w-0">
                          <div className="truncate font-bold">{m.name}</div>
                          <div className="text-xs text-content/70">{m.category}</div>
                        </div>
                        <span className="shrink-0 font-extrabold">{m.qtySold} sold</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className={card}>
                <h2 className="text-lg font-bold">Items selling slowly (0–2 sold)</h2>
                <p className="mt-1 text-sm text-content/65">These available items sold little in the last {insights.lookbackDays} days. Check demand and existing stock before ordering more.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[500px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-2.5">Item</th>
                        <th className="px-2 py-2.5">Category</th>
                        <th className="px-2 py-2.5 text-right">Menu Price</th>
                        <th className="px-2 py-2.5 text-right">Items sold</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.menuHealth.slowMovers.map((m) => (
                        <tr key={m.id} className="border-b border-line/5">
                          <td className="px-2 py-2.5 font-semibold">{m.name} {m.size ? `(${m.size})` : ''}</td>
                          <td className="px-2 py-2.5 text-content/70">{m.category}</td>
                          <td className="px-2 py-2.5 text-right">{rupees(m.price)}</td>
                          <td className="px-2 py-2.5 text-right font-bold text-amber-glow">{m.qtySold}</td>
                        </tr>
                      ))}
                      {!insights.menuHealth.slowMovers.length && (
                        <tr><td colSpan={4} className="py-4 text-center text-mint">No slow-selling items found in this report.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === 'operations' && insights && (
            <div className="space-y-5 animate-rise">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Cancelled items</p>
                  <div className="mt-2 text-3xl font-black text-amber-glow">{insights.leakage.voidedQty}</div>
                  <p className="mt-2 text-xs text-content/60">Value: {rupees(insights.leakage.voidedValue)}</p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Items questioned by customers</p>
                  <div className="mt-2 text-3xl font-black text-rose-glow">{insights.leakage.disputedQty}</div>
                  <p className="mt-2 text-xs text-content/60">Value: {rupees(insights.leakage.disputedValue)}</p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Left without paying</p>
                  <div className="mt-2 text-3xl font-black text-rose-glow">{insights.leakage.escapedCount}</div>
                  <p className="mt-2 text-xs text-content/60">
                    Unpaid: {rupees(insights.leakage.escapedValue)}{insights.leakage.peakEscapeHour ? ` · Peak: ${insights.leakage.peakEscapeHour}` : ''}
                  </p>
                </div>
                <div className={card}>
                  <p className="text-sm font-semibold text-content/70">Usual time to pay</p>
                  <div className="mt-2 text-3xl font-black">
                    {insights.leakage.avgBillingWaitMinutes !== null ? `${insights.leakage.avgBillingWaitMinutes}m` : '—'}
                  </div>
                  <p className="mt-2 text-xs text-content/60">From bill request to payment close</p>
                </div>
              </div>

              <section className={card}>
                <h2 className="text-lg font-bold">How your tables are used</h2>
                <p className="mt-1 text-sm text-content/65">See how long guests stay and how much they spend at each table.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-sm">
                    <thead className="border-b border-line/15 text-content/60">
                      <tr>
                        <th className="px-2 py-3">Table</th>
                        <th className="px-2 py-3 text-right">Seats</th>
                        <th className="px-2 py-3 text-right">Sessions</th>
                        <th className="px-2 py-3 text-right">Average stay</th>
                        <th className="px-2 py-3 text-right">Average bill</th>
                        <th className="px-2 py-3 text-right">Sales per seat</th>
                        <th className="px-2 py-3 text-right">Total sales</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.tableTurnover.map((t) => (
                        <tr key={t.id} className="border-b border-line/5">
                          <td className="px-2 py-3 font-extrabold">{t.name}</td>
                          <td className="px-2 py-3 text-right">{t.seats}</td>
                          <td className="px-2 py-3 text-right">{t.sessions}</td>
                          <td className="px-2 py-3 text-right">{t.avgDurationMinutes}m</td>
                          <td className="px-2 py-3 text-right">{rupees(t.avgBill)}</td>
                          <td className="px-2 py-3 text-right text-sky-glow font-semibold">{rupees(t.revenuePerSeat)}</td>
                          <td className="px-2 py-3 text-right font-bold text-mint">{rupees(t.revenue)}</td>
                        </tr>
                      ))}
                      {!insights.tableTurnover.length && (
                        <tr><td colSpan={7} className="py-4 text-center text-content/60">No closed table sessions yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="grid gap-5 lg:grid-cols-2">
                <section className={card}>
                  <h2 className="text-lg font-bold">Most cancelled items</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {insights.leakage.topVoidedItems.map((v) => (
                      <li key={v.name} className="flex justify-between rounded-xl bg-tint/5 px-3 py-2">
                        <span className="font-semibold">{v.name} <span className="text-xs text-content/60">({v.category})</span></span>
                        <span className="font-bold text-amber-glow">{v.qty}× · {rupees(v.value)}</span>
                      </li>
                    ))}
                    {!insights.leakage.topVoidedItems.length && <p className="text-sm text-mint">No voided items in this period.</p>}
                  </ul>
                </section>
                <section className={card}>
                  <h2 className="text-lg font-bold">Items customers questioned most</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {insights.leakage.topDisputedItems.map((d) => (
                      <li key={d.name} className="flex justify-between rounded-xl bg-tint/5 px-3 py-2">
                        <span className="font-semibold">{d.name} <span className="text-xs text-content/60">({d.category})</span></span>
                        <span className="font-bold text-rose-glow">{d.qty}× · {rupees(d.value)}</span>
                      </li>
                    ))}
                    {!insights.leakage.topDisputedItems.length && <p className="text-sm text-mint">No disputed items in this period.</p>}
                  </ul>
                </section>
              </div>
            </div>
          )}
        </>
      )}

      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
