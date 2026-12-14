import AddSeatsSheet from '../../components/AddSeatsSheet.jsx';
import { voidReasonsFor } from '../../lib/voidReasons.js';
import { usePanelMotion } from '../../lib/motion.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../../lib/api.js';
import { menuTypeIcon, iconFor, layoutLabel, rupees, timeOf } from '../../lib/format.js';
import { useLive, useStaff } from '../../components/StaffContext.jsx';
import { ErrorToast, Sheet, StatusBadge } from '../../components/ui.jsx';
import { TableIllustration } from '../../components/TableArt.jsx';
import MenuProductCard from '../../components/MenuProductCard.jsx';
import BookingTimer from '../../components/BookingTimer.jsx';
import CodeScanner from '../../components/CodeScanner.jsx';
import BillCharges from '../../components/BillCharges.jsx';
import PrintBill, { UpiQr } from '../../components/PrintBill.jsx';

export default function AddItems() {
  const { bookingId } = useParams();
  const nav = useNavigate();
  const location = useLocation();
  const { online } = useStaff();
  const [menu, setMenu] = useState([]);
  const [data, setData] = useState(null); // { table, draft, sent, tab }
  const [cat, setCat] = useState(null);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const mobileCatStripRef = useRef(null);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const toggleGroup = (idx) => setCollapsedGroups((prev) => ({ ...prev, [idx]: !prev[idx] }));
  const [q, setQ] = useState('');
  const [view, setView] = useState('bar'); // Bar | Food | Order on every screen size
  const [menuType, setMenuType] = useState('BAR');
  const quantityInFlight = useRef(new Set());
  const [pendingVariants, setPendingVariants] = useState({});
  const [qrToken, setQrToken] = useState(null);
  const openedVerification = useRef(new Set());
  const verificationInFlight = useRef(false);
  const [verifying, setVerifying] = useState(null); // the batch whose customer code is being scanned
  const [addSeatsOpen, setAddSeatsOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [qrJoin, setQrJoin] = useState(false); // true = re-showing the tab's join QR (customer lost it)
  const [repeating, setRepeating] = useState(null);
  const [repeatQty, setRepeatQty] = useState(1);
  const repeatInFlight = useRef(false);
  const [voiding, setVoiding] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [noting, setNoting] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [billConfirmOpen, setBillConfirmOpen] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const cancelInFlight = useRef(false);
  const [err, setErr] = useState('');
  const [flash, setFlash] = useState('');

  const loadMenu = useCallback(() => staffApi.get('/menu').then((r) => setMenu(r.menu)).catch((e) => setErr(e.message)), []);
  useLive('menu:update', loadMenu);
  const load = useCallback(() => staffApi.get(`/staff/bookings/${bookingId}`).then(setData).catch((e) => setErr(e.message)), [bookingId]);
  useLive('tables:update', load); // fires on every change: customer scan, confirm, dispute, void...

  // Close the QR sheet the moment the customer has scanned it (round leaves the "sent" list).
  useEffect(() => {
    if (qrToken && !qrJoin && data && !data.sent.some((r) => r.token === qrToken)) {
      setQrToken(null);
      setFlash('✓ Customer received the order');
      navigator.vibrate?.(60);
      setTimeout(() => setFlash(''), 2200);
    }
  }, [data, qrToken, qrJoin]);

  const filteredMenu = useMemo(() => menu.filter((m) => m.type === menuType), [menu, menuType]);
  const cats = useMemo(() => [...new Set(filteredMenu.map((m) => m.category))], [filteredMenu]);
  const barCategoryGroups = useMemo(() => {
    const imported = cats.filter(category => {
      const items = menu.filter(item => item.type === 'BAR' && item.category === category);
      return /\bimported\b/i.test(category) || (items.length > 0 && items.every(item => item.origin === 'IMPORTED'));
    });
    // /menu is already ordered by the manager's category sortOrder (then name).
    // Partition without re-sorting so both sections retain that configured order.
    return [cats.filter(category => !imported.includes(category)), imported];
  }, [cats, menu]);
  const activeCat = cats.includes(cat) ? cat : menuType === 'BAR' ? barCategoryGroups.flat()[0] : cats[0];
  const menuMotion = usePanelMotion(activeCat);
  const viewMotion = usePanelMotion(view);
  const groupProducts = (items) => {
    const groups = new Map();
    for (const m of items) {
      const key = JSON.stringify([m.type, m.category, m.name, m.origin]);
      if (!groups.has(key)) groups.set(key, { ...m, variants: [] });
      groups.get(key).variants.push(m);
    }
    return [...groups.values()].map((product) => ({ ...product, variants: product.variants.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.price - b.price || (a.size || '').localeCompare(b.size || '')) }));
  };
  const products = useMemo(() => groupProducts(filteredMenu), [filteredMenu]);
  const allProducts = useMemo(() => groupProducts(menu), [menu]);
  const searchQuery = q.trim().toLowerCase();
  const displayedProducts = useMemo(() => {
    if (!searchQuery) return products.filter((m) => m.category === activeCat);
    const matches = allProducts.filter((m) => `${m.name} ${m.category} ${m.variants.map((v) => v.size || '').join(' ')}`.toLowerCase().includes(searchQuery));
    return matches.sort((a, b) => (a.type === menuType ? -1 : 1) - (b.type === menuType ? -1 : 1));
  }, [searchQuery, products, allProducts, activeCat, menuType]);

  const pickCategory = (category) => {
    setCat(category);
    setCatSheetOpen(false);
    requestAnimationFrame(() => {
      const controls = document.querySelector('.waiter-menu-controls');
      if (controls && controls.getBoundingClientRect().top < 64) {
        controls.scrollIntoView({ block: 'start' });
      }
    });
  };

  useEffect(() => {
    const el = mobileCatStripRef.current?.querySelector('[aria-pressed="true"]');
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [activeCat, menuType, view]);

  const tab = data?.tab;
  const billing = tab?.session.status === 'BILLING';
  const readyToVerify = (tab?.rounds || []).filter((round) => {
    const items = tab.items.filter((item) => item.roundId === round.id);
    return tab.session.status !== 'CLOSED' && !round.ackedAt && items.length > 0 && !items.some((item) => item.status === 'PENDING');
  });
  const needsVerification = !!data?.sent?.length || !!tab?.rounds.some((r) => !r.ackedAt);
  const canAdd = online && !billing && tab?.session.status !== 'CLOSED';
  const repeatServing = repeating ? menu.find((item) => item.id === repeating.menuItemId && item.active !== false) : null;
  const draft = data?.draft;
  const quantities = (draft?.items || []).reduce((counts, item) => ({ ...counts, [item.menuItemId]: (counts[item.menuItemId] || 0) + item.qty }), {});
  const draftTotal = draft ? draft.items.reduce((n, i) => n + (i.amount ?? i.price * i.qty), 0) : 0;
  const draftCount = draft ? draft.items.reduce((n, i) => n + i.qty, 0) : 0;

  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };

  const changeQuantity = async (serving, delta) => {
    if (!canAdd || busy) return;
    const lockKey = !draft?.id ? '__creating_draft__' : serving.id;
    if (quantityInFlight.current.has(lockKey) || quantityInFlight.current.has('__creating_draft__')) return;
    quantityInFlight.current.add(lockKey);
    setPendingVariants((prev) => ({ ...prev, [serving.id]: true }));
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/draft-quantity`, { menuItemId: serving.id, delta, draftRoundId: draft?.id || null });
      await load();
      navigator.vibrate?.(20);
    } catch (e) { setErr(e.message); await load(); }
    finally {
      quantityInFlight.current.delete(lockKey);
      setPendingVariants((prev) => {
        const next = { ...prev };
        delete next[serving.id];
        return next;
      });
    }
  };
  const submitRepeat = async () => {
    if (!canAdd || busy || repeatInFlight.current || !repeatServing || !Number.isInteger(repeatQty) || repeatQty < 1 || repeatQty > 50) return;
    repeatInFlight.current = true;
    await run(async () => {
      await staffApi.post(`/staff/bookings/${bookingId}/items`, { menuItemId: repeatServing.id, qty: repeatQty });
      setRepeating(null);
      await load();
      setFlash(`${repeatQty} × ${repeating.name} added to the new round draft`);
      setTimeout(() => setFlash(''), 2200);
    });
    repeatInFlight.current = false;
  };
  const send = () => run(async () => {
    try {
      const r = await staffApi.post(`/staff/bookings/${bookingId}/send`, draft?.pricingQuote ? { pricingQuote: draft.pricingQuote } : {});
      await load();
      if (r.released) {
        setQrToken(null);
        setView('order');
        setFlash('✓ Sent for customer confirmation');
        setTimeout(() => setFlash(''), 2200);
      } else { setQrJoin(false); setQrToken(r.token); } // First order opens the customer interface.
    } catch (e) {
      await load();
      throw e;
    }
  });
  const [paying, setPaying] = useState(false);
  const [discount, setDiscount] = useState('');
  const [payBill, setPayBill] = useState(null); // printable bill, loaded when the payment sheet opens (amount + UPI QR)
  const [showQr, setShowQr] = useState(false);
  const [payMethod, setPayMethod] = useState('UPI');
  const [printId, setPrintId] = useState(null); // session whose bill is being printed
  const [paidNote, setPaidNote] = useState(false); // true right after payment was recorded -> offer the receipt
  useEffect(() => {
    if (!paying || !tab?.session.id) return;
    let active = true;
    setPayBill(null); setDiscount(''); setShowQr(false); setPayMethod('UPI');
    staffApi.get(`/staff/sessions/${tab.session.id}/bill`).then(bill => { if (active) setPayBill(bill); }).catch(e => { if (active) setErr(e.message); });
    return () => { active = false; };
  }, [paying, tab?.session.id]);
  useEffect(() => {
    const sessionId = location.state?.collectPaymentSessionId;
    if (!sessionId) return;
    let active = true;
    setPaying(false);
    staffApi.get(`/staff/bookings/${bookingId}`).then(fresh => {
      if (!active) return;
      setData(fresh);
      const session = fresh.tab?.session;
      if (session?.id !== sessionId || session.status !== 'BILLING') {
        setErr('This session is no longer awaiting payment.');
      } else if (fresh.sent?.length || fresh.tab.rounds.some(r => !r.ackedAt) || fresh.tab.items.some(i => ['DISPUTED', 'VOID_REQUESTED'].includes(i.status))) {
        setErr('Complete verification and resolve disputed items before collecting payment.');
      } else {
        setVerifying(null); setQrToken(null); setPaying(true);
      }
      nav(location.pathname + location.search, { replace: true, state: null });
    }).catch(e => { if (active) setErr(e.message); });
    return () => { active = false; };
  }, [bookingId, location.key, nav]);

  const [escaping, setEscaping] = useState(false);
  const [escReason, setEscReason] = useState('');
  // Open each newly ready round directly; closing deliberately does not reopen it on live updates.
  useEffect(() => {
    if (verifying && !readyToVerify.some(r => r.id === verifying.id)) { setVerifying(null); return; }
    if (!online || verifying || paying || qrToken || actionsOpen || recoveryOpen || escaping || voiding || noting || repeating) return;
    const next = readyToVerify.find(r => !openedVerification.current.has(r.id));
    if (next) { openedVerification.current.add(next.id); setVerifying(next); }
  }, [readyToVerify, online, verifying, paying, qrToken, actionsOpen, recoveryOpen, escaping, voiding, noting, repeating]);

  // Verify = the customer's own code, scanned (camera) or typed. Bound to this batch: another batch's code is refused.
  const verifyWithCode = async (code) => {
    if (busy || !online || !verifying || verificationInFlight.current) return;
    verificationInFlight.current = true;
    try { await run(async () => {
      await staffApi.post('/staff/rounds/ack', { code, roundId: verifying.id });
      setVerifying(null); setFlash('✓ Round verified');
      setTimeout(() => setFlash(''), 1800); await load();
    }); } finally { verificationInFlight.current = false; }
  };
  const markEscaped = () => run(async () => { await staffApi.post(`/staff/sessions/${tab.session.id}/escaped`, { reason: escReason.trim() }); nav('/staff'); });
  const closeTab = (method) => run(async () => {
    const id = tab.session.id;
    await staffApi.post(`/staff/sessions/${id}/close`, { method, expectedTotal: payBill.total });
    setPaying(false); setPaidNote(true); setPrintId(id); // offer the receipt before leaving the screen
  });
  const cancelBooking = async () => {
    if (busy || !online || cancelInFlight.current) return;
    cancelInFlight.current = true;
    setBusy(true); setCancelError('');
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/cancel`);
      setCancelOpen(false); nav('/staff');
    } catch (e) { setCancelError(e.message); }
    finally { cancelInFlight.current = false; setBusy(false); }
  };
  const submitVoid = () => run(async () => { await staffApi.post(`/staff/items/${voiding.id}/request-void`, { reason: voidReason === 'OTHER' ? text.trim() : voidReason }); setVoiding(null); setText(''); });
  const submitNote = () => run(async () => { await staffApi.post(`/staff/items/${noting.id}/note`, { note: text }); setNoting(null); setText(''); await load(); });

  const selectPanel = (next) => {
    setView(next);
    if (next !== 'order') {
      const type = next === 'food' ? 'FOOD' : next === 'beverages' ? 'BEVERAGES' : next === 'tobacco' ? 'TOBACCO' : 'BAR';
      if (menuType !== type) { setMenuType(type); setCat(null); setQ(''); }
    }
    requestAnimationFrame(() => document.querySelector('.waiter-menu-controls')?.scrollIntoView({ block: 'start' }));
  };

  const menuTypeSvg = (type, cls = 'text-xl') => {
    const emoji = type === 'BEVERAGES' ? '🥤' : type === 'FOOD' ? '🍗' : type === 'TOBACCO' ? '🚬' : '🍺';
    return <span aria-hidden="true" className={`${cls} inline-flex shrink-0 items-center justify-center leading-none select-none drop-shadow-sm`}>{emoji}</span>;
  };

  const subCategoryEmoji = (category = '', type = 'BAR') => {
    if (type === 'BEVERAGES') {
      const c = category.toLowerCase();
      if (/water/.test(c)) return '💧';
      if (/fresh/.test(c)) return '🍊';
      if (/juice/.test(c)) return '🧃';
      if (/energy/.test(c)) return '⚡';
      return '🥤';
    }
    if (type === 'FOOD') {
      const c = category.toLowerCase();
      if (/salad/.test(c)) return '🥗';
      if (/bite|quick|sandwich|burger|roll/.test(c)) return '🥪';
      if (/noodle|chinese main/.test(c)) return '🍜';
      if (/non[- ]?veg/.test(c)) return '🍗';
      if (/starter/.test(c)) return '🍢';
      if (/veg/.test(c)) return '🥦';
      if (/tandoori/.test(c)) return '🍗';
      if (/snack/.test(c)) return '🍟';
      if (/rice|biryani|main|curry/.test(c)) return '🍛';
      if (/dessert|sweet|ice/.test(c)) return '🍨';
      return '🍲';
    }
    if (type === 'TOBACCO') return '🚬';
    const c = category.toLowerCase();
    if (/beer/.test(c)) return '🍺';
    if (/wine/.test(c)) return '🍷';
    if (/whisk|bourbon|brandy|rum/.test(c)) return '🥃';
    if (/shooter/.test(c)) return '🥂';
    if (/cocktail/.test(c)) return '🍹';
    return '🍸';
  };

  const renderCategoryButton = (category, onPick = pickCategory) => {
    const active = category === activeCat;
    return (
      <button key={category} type="button" aria-pressed={active} onClick={() => onPick(category)} className="bar-category-button">
        <span aria-hidden="true" className="text-base leading-none">{subCategoryEmoji(category, menuType)}</span>
        <span>{category}</span>
        {active && (
          <span aria-hidden="true" className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-white text-[#5b21b6]">
            <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
        )}
      </button>
    );
  };

  const orderedCats = menuType === 'BAR' ? barCategoryGroups.flat() : cats;

  const MenuControls = (
    <div>
      <div className="waiter-search-order mb-1.5 flex items-center gap-2 sm:mb-3 sm:gap-2.5">
        <div className="relative min-w-0 flex-1">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-xl bg-violet-500/10 text-[#6D28D9] dark:bg-violet-400/20 dark:text-violet-300 sm:h-8 sm:w-8"
          >
            <svg
              className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="7.5" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </span>
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search menu"
            className="input min-w-0 w-full !min-h-[40px] !rounded-2xl !border-[1.5px] !border-[#C4B5FD] !bg-white !pl-10 !pr-10 !text-sm !font-medium !shadow-[0_4px_14px_rgba(109,40,217,0.08)] placeholder:!text-slate-400 focus:!border-[#7C3AED] focus:!ring-4 focus:!ring-violet-500/15 dark:!border-violet-400/35 dark:!bg-white/[0.08] dark:placeholder:!text-content/50 sm:!min-h-[48px] sm:!pl-11 sm:!pr-11 sm:!text-base"
            placeholder="Search Beer, Whisky, Food…"
            value={q}
            onFocus={() => {
              requestAnimationFrame(() => {
                const controls = document.querySelector('.waiter-menu-controls');
                if (controls && controls.getBoundingClientRect().top > 96) {
                  controls.scrollIntoView({ block: 'start', behavior: 'smooth' });
                }
              });
            }}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQ('')}
              className="absolute right-0.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-content/55 transition-colors hover:bg-tint/15 hover:text-content sm:h-11 sm:w-11"
            >
              <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => selectPanel('order')}
          aria-label={`View order (${draftCount} items)`}
          className={`flex h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition-all active:scale-95 sm:hidden ${
            draftCount > 0
              ? 'bg-gradient-to-r from-[#16A34A] to-[#15803D] text-white shadow-[0_3px_10px_rgba(21,128,61,0.28)]'
              : 'border border-[#DDD6F5] bg-white text-[#25213A] dark:border-white/15 dark:bg-white/[0.06] dark:text-content'
          }`}
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
          </svg>
          <span className="tabular-nums">{draftCount}</span>
        </button>
        <button
          type="button"
          onClick={() => selectPanel('order')}
          className="hidden h-[52px] shrink-0 items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#16A34A] to-[#15803D] px-4 text-[16px] font-semibold text-white shadow-[0_4px_12px_rgba(21,128,61,0.24)] transition-all duration-[180ms] ease-out hover:from-[#15803D] hover:to-[#166534] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none sm:flex"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
          </svg>
          <span className="whitespace-nowrap">
            {draft?.items?.length > 0 ? `Place Order · ${rupees(draftTotal)}` : 'Place Order'}
          </span>
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-xs font-extrabold text-[#15803D] tabular-nums shadow-sm">
              {draftCount}
            </span>
            <svg className="h-4 w-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </span>
        </button>
      </div>

      {searchQuery ? (
        <div className="mb-1 flex items-center justify-between gap-2 px-1 py-1 text-xs font-semibold text-content/75">
          <span className="truncate">
            {displayedProducts.length} {displayedProducts.length === 1 ? 'result' : 'results'} for “{q.trim()}”
          </span>
          <button type="button" onClick={() => setQ('')} className="shrink-0 rounded-full bg-tint/10 px-2.5 py-1 text-[11px] font-bold text-accent hover:bg-tint/20">
            Clear search
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5 pb-0.5 sm:hidden">
            {orderedCats.length > 1 && (
              <button
                type="button"
                onClick={() => setCatSheetOpen(true)}
                aria-label="Open all categories"
                className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-indigo-300/70 bg-indigo-50 px-2.5 text-xs font-bold text-indigo-800 shadow-sm active:scale-95 dark:border-indigo-400/35 dark:bg-indigo-500/20 dark:text-indigo-200"
              >
                <svg aria-hidden="true" className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" />
                  <rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" />
                </svg>
                <span>All ({orderedCats.length})</span>
              </button>
            )}
            <div ref={mobileCatStripRef} className="waiter-mobile-cat-strip flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5" role="region" aria-label="Menu categories">
              {orderedCats.map((category) => renderCategoryButton(category))}
            </div>
          </div>

          <div className="hidden sm:block">
            {menuType === 'BAR' ? <div className="bar-category-panel" aria-label="Bar category filters">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-line/10 pb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-content/80">
                  <svg aria-hidden="true" className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="4" x2="4" y1="21" y2="14" /><line x1="4" x2="4" y1="10" y2="3" />
                    <line x1="12" x2="12" y1="21" y2="12" /><line x1="12" x2="12" y1="8" y2="3" />
                    <line x1="20" x2="20" y1="21" y2="16" /><line x1="20" x2="20" y1="12" y2="3" />
                    <line x1="2" x2="6" y1="14" y2="14" /><line x1="10" x2="14" y1="8" y2="8" /><line x1="18" x2="22" y1="16" y2="16" />
                  </svg>
                  Filter by Category
                </span>
                {activeCat && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    Active: {activeCat}
                  </span>
                )}
              </div>
              {barCategoryGroups.map((categories, index) => categories.length > 0 && (
                <div key={index} role="group" aria-label={index ? 'Imported categories' : 'Domestic and other bar categories'} className="bar-category-group">
                  <button
                    type="button"
                    onClick={() => toggleGroup(index)}
                    aria-expanded={!collapsedGroups[index]}
                    className="bar-category-heading w-full justify-between text-left"
                  >
                    <span className="inline-flex items-center gap-1.5 !bg-transparent !p-0 !text-[10.5px] !font-extrabold !tracking-wider !text-slate-600 dark:!text-slate-300">
                      {index ? 'IMPORTED' : 'DOMESTIC'} ({categories.length})
                    </span>
                    <svg className={`h-3.5 w-3.5 text-content/55 transition-transform ${collapsedGroups[index] ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m18 15-6-6-6 6" />
                    </svg>
                  </button>
                  {!collapsedGroups[index] && (
                    <div className="bar-category-grid" tabIndex={0} role="region" aria-label={index ? 'Imported categories' : 'Domestic categories'}>
                      {categories.map((category) => renderCategoryButton(category))}
                    </div>
                  )}
                </div>
              ))}
            </div> : <div className="waiter-category-strip mb-3 flex flex-wrap gap-1.5" tabIndex={0} role="region" aria-label="Menu categories">
              {cats.map((category) => renderCategoryButton(category))}
            </div>}
          </div>
        </>
      )}
    </div>
  );

  const MenuPane = (
    <div>
      <div ref={menuMotion} className="waiter-product-grid grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
        {displayedProducts.map(m =>
          <MenuProductCard key={m.id} product={m} icon={subCategoryEmoji(m.category, m.type)} quantities={quantities} pendingVariants={pendingVariants} busy={busy} canAdd={canAdd} onQuantityChange={changeQuantity} />
        )}
        {searchQuery && displayedProducts.length === 0 && (
          <div className="glass rounded-2xl p-6 text-center text-content/75 sm:col-span-2">
            <p className="font-semibold">No items match “{q.trim()}”.</p>
            <button type="button" onClick={() => setQ('')} className="btn-ghost mt-3 !min-h-[40px] !w-auto !px-4 !text-sm">Clear search</button>
          </div>
        )}
        {!searchQuery && filteredMenu.length === 0 && <div className="glass rounded-2xl p-6 text-center text-content/75 sm:col-span-2">No available items in this selection. Ask the manager to add items or update stock.</div>}
      </div>
    </div>
  );

  const OrderPane = (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => selectPanel('bar')}
        className="flex min-h-[68px] w-full items-center gap-3 rounded-[14px] border border-[#C7D2FE] bg-[#EEF2FF] px-[16px] py-[10px] text-left text-[#1E1B4B] shadow-sm transition-all duration-[180ms] ease-out hover:bg-[#E0E7FF] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-1 dark:border-indigo-400/35 dark:bg-indigo-500/20 dark:text-white dark:hover:bg-indigo-500/30"
      >
        <span className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[10px] border border-[#C7D2FE] bg-white/90 text-[#4338CA] shadow-sm dark:border-indigo-400/30 dark:bg-white/15 dark:text-white" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7M5 12h14" /></svg>
        </span>
        <span className="min-w-0">
          <span className="block text-[16px] font-semibold leading-tight">Back to menu</span>
          <span className="mt-0.5 block text-[13px] font-medium leading-snug text-[#4338CA]/85 dark:text-indigo-200">Browse drinks &amp; food · Add more items</span>
        </span>
      </button>
      <section>
        <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-content/70">
          <span className="h-2 w-2 rounded-full bg-indigo-500" aria-hidden="true" />
          New order (not sent)
        </h2>
        {!draft && (
          <div className="glass flex items-center justify-center gap-2.5 rounded-3xl border border-dashed border-indigo-300/60 bg-indigo-50/40 p-5 text-center text-sm font-medium text-content/70 dark:border-indigo-400/25 dark:bg-indigo-500/[0.05]">
            <span className="text-lg" aria-hidden="true">🍹</span>
            <span>Pick items from the menu to start a new order</span>
          </div>
        )}
        {draft && (
          <div className="glass space-y-1 rounded-3xl border border-violet-400/30 p-3.5 sm:space-y-2 sm:p-4">
            {draft.items.map((i) => {
              const lineTotal = i.amount ?? i.price * i.qty;
              return (
                <div key={i.id} className="waiter-draft-row flex flex-wrap items-center gap-3 border-b border-line/10 pb-2.5 last:border-b-0 last:pb-0">
                  <div className="text-2xl">{iconFor(i.name, i.type)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold leading-snug">
                      <span className="inline-flex shrink-0 items-center rounded-full border border-[#881337]/20 bg-[#881337]/10 px-2.5 py-0.5 text-lg font-black text-[#881337] tabular-nums dark:border-rose-400/30 dark:bg-rose-500/20 dark:text-rose-200">
                        {i.qty} ×
                      </span>
                      <span className="text-content">{i.name}</span>
                      {i.offer && (
                        <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {i.offer.label}
                        </span>
                      )}
                    </div>
                    {i.waiterNote && <div className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">📝 {i.waiterNote}</div>}
                  </div>
                  <div className="text-right font-extrabold tabular-nums">
                    <div className="text-lg text-[#1D4ED8] dark:text-sky-300">{rupees(lineTotal)}</div>
                    {i.discount > 0 && <div className="text-xs font-normal text-content/50 line-through">{rupees(i.price * i.qty)}</div>}
                  </div>
                  <button
                    type="button"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-300/50 bg-amber-50/80 text-base transition-colors hover:bg-amber-100 active:scale-95 dark:border-amber-400/25 dark:bg-amber-500/10 sm:h-11 sm:w-11"
                    onClick={() => { setNoting(i); setText(i.waiterNote || ''); }}
                    aria-label="Note"
                  >
                    📝
                  </button>
                </div>
              );
            })}
            {draft.offerDiscount > 0 && (
              <div className="flex items-center justify-between border-t border-line/10 pt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                <span>Offer discount</span>
                <span className="tabular-nums">−{rupees(draft.offerDiscount)}</span>
              </div>
            )}
            <div className={`${draft.offerDiscount > 0 ? 'pt-1' : 'border-t border-line/10 pt-3'}`}>
              <div className="flex items-center justify-between text-lg font-extrabold">
                <span>Total</span>
                <span className="text-xl tabular-nums text-[#1D4ED8] dark:text-sky-300">{rupees(draftTotal)}</span>
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-content/60">Excludes GST &amp; VAT · applied on final bill</p>
            </div>
            <button
              type="button"
              className="mx-auto inline-flex w-full items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#16A34A] to-[#15803D] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(21,128,61,0.28)] transition-all duration-200 hover:from-[#15803D] hover:to-[#166534] active:scale-[0.97] disabled:cursor-not-allowed disabled:from-[#D1D5DB] disabled:to-[#D1D5DB] disabled:text-slate-500 disabled:shadow-none sm:w-auto sm:px-8"
              disabled={busy || !online}
              onClick={send}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-white" aria-hidden="true">
                <svg className="h-4 w-4 animate-send-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4Z" />
                </svg>
              </span>
              <span>Confirm with Customer</span>
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        )}
      </section>

      {data?.sent.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" aria-hidden="true" />
            Waiting for customer to scan
          </h2>
          <div className="space-y-2.5">
            {data.sent.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => { setQrJoin(false); setQrToken(r.token); }}
                className="glass w-full rounded-3xl border border-amber-300/70 bg-white/95 p-3.5 text-left shadow-[0_6px_20px_rgba(109,40,217,0.06)] transition-all hover:border-violet-400 active:scale-[0.99] dark:border-amber-400/30 dark:bg-ink/90"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-line/10 pb-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-500/15 text-base" aria-hidden="true">📲</span>
                    <span>{r.items.reduce((n, i) => n + i.qty, 0)} {r.items.reduce((n, i) => n + i.qty, 0) === 1 ? 'item' : 'items'} · Scan pending</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] px-3 py-1 text-xs font-bold text-white shadow-sm">
                    <span>Show QR</span>
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </span>
                </div>
                <div className="space-y-1.5">
                  {r.items.map((i, idx) => (
                    <div key={i.id || idx} className="flex items-center gap-2 text-sm font-bold leading-snug">
                      <span className="inline-flex shrink-0 items-center rounded-full border border-[#881337]/20 bg-[#881337]/10 px-2.5 py-0.5 text-lg font-black text-[#881337] tabular-nums dark:border-rose-400/30 dark:bg-rose-500/20 dark:text-rose-200">
                        {i.qty} ×
                      </span>
                      <span className="min-w-0 flex-1 text-content">{i.name}</span>
                    </div>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-content/70">
          <span className={`h-2 w-2 rounded-full ${tab ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
          Live tab {tab && <span className="text-[#1D4ED8] dark:text-sky-300">· {rupees(tab.totals.confirmedTotal)} confirmed</span>}
        </h2>
        {!tab && (
          <div className="glass flex flex-col items-center justify-center gap-1.5 rounded-3xl border border-dashed border-line/20 p-5 text-center text-sm text-content/70">
            <span className="text-xl" aria-hidden="true">🧾</span>
            <p className="font-semibold text-content/80">No tab yet</p>
            <p className="text-xs text-content/60">It opens automatically when the customer scans the first QR.</p>
          </div>
        )}
        {tab && [...tab.rounds].reverse().map((r, idx) => {
          const list = tab.items.filter((i) => i.roundId === r.id);
          const pendingN = list.filter((i) => i.status === 'PENDING').length;
          const isLatest = idx === 0;
          return (
            <div key={r.id} className="mb-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs uppercase tracking-wider ${
                      isLatest
                        ? 'border border-indigo-300/70 bg-indigo-50/90 font-extrabold text-indigo-700 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200'
                        : 'bg-slate-200/80 font-bold text-slate-600 dark:bg-white/10 dark:text-content/70'
                    }`}
                  >
                    Round {r.n}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-content/70">
                    {isLatest && (
                      <svg aria-hidden="true" className="h-3.5 w-3.5 text-slate-600 dark:text-content/75" viewBox="0 0 24 24" fill="currentColor">
                        <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 6a.75.75 0 0 0-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 0 0 0-1.5h-3.75V6Z" clipRule="evenodd" />
                      </svg>
                    )}
                    {timeOf(r.claimedAt)}
                  </span>
                </div>
                {r.ackedAt ? <span className="chip border-mint/40 bg-mint/10 text-mint">✓ Verified</span>
                  : pendingN > 0 ? <span className="chip border-amber-glow/50 bg-amber-glow/10 text-amber-glow">{pendingN} not confirmed yet</span>
                  : <span className="chip border-mint/40 bg-mint/10 text-mint">Ready to verify</span>}
              </div>
              {list.map((i) => (
                <div key={i.id} className="glass mb-3 rounded-3xl p-4 animate-rise">
                  <div className="flex items-start gap-2.5">
                    <div className="text-3xl">{iconFor(i.name, i.type)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1.5 font-bold leading-snug">
                        <span className="inline-flex shrink-0 items-center rounded-full border border-[#881337]/20 bg-[#881337]/10 px-2.5 py-0.5 text-lg font-black text-[#881337] tabular-nums dark:border-rose-400/30 dark:bg-rose-500/20 dark:text-rose-200">
                          {i.qty} ×
                        </span>
                        <span className="min-w-0 flex-1">{i.name}</span>
                        {i.offer && (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            {i.offer.label}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-sm text-content/70">
                        <span className={`text-lg font-extrabold tabular-nums text-[#1D4ED8] dark:text-sky-300 ${i.status === 'VOIDED' ? 'line-through opacity-60' : ''}`}>{rupees(i.amount ?? i.price * i.qty)}</span>
                        {i.discount > 0 && <span className="ml-1.5 text-xs tabular-nums text-content/45 line-through">{rupees(i.price * i.qty)}</span>}
                        {' '}· {timeOf(i.createdAt)} · {i.waiter}
                      </div>
                    </div>
                    <StatusBadge status={i.status} />
                  </div>
                  {i.waiterNote && <div className="mt-2 rounded-xl bg-tint/5 px-3 py-2 text-sm text-content/90">📝 {i.waiterNote}</div>}
                  {i.voidReason && <div className="mt-2 text-sm text-sky-glow">{i.status === 'VOIDED' ? 'Cancelled' : 'Cancellation requested'}: “{i.voidReason}”</div>}
                  <div className="mt-3 grid grid-flow-col auto-cols-fr gap-2">
                    {r.ackedAt && (
                      <button
                        type="button"
                        className="inline-flex h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#93C5FD] bg-[#EFF6FF] px-2 text-xs font-bold text-[#1E40AF] shadow-sm transition-all duration-[180ms] ease-out hover:border-transparent hover:bg-[#2563EB] hover:text-white active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-600 dark:hover:text-white sm:h-[44px] sm:px-3 sm:text-sm"
                        disabled={!canAdd || busy}
                        onClick={() => { setRepeating(i); setRepeatQty(i.qty); }}
                      >
                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                          <path d="M21 3v5h-5" />
                        </svg>
                        <span>Repeat</span>
                      </button>
                    )}
                    {(i.status === 'PENDING' || i.status === 'CONFIRMED') && (
                      <button
                        type="button"
                        className="inline-flex h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#FDA4AF] bg-[#FFF1F2] px-2 text-xs font-bold text-[#BE123C] shadow-sm transition-all duration-[180ms] ease-out hover:border-transparent hover:bg-[#E11D48] hover:text-white active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-600 dark:hover:text-white sm:h-[44px] sm:px-3 sm:text-sm"
                        onClick={() => { setVoiding(i); setVoidReason(''); setText(''); }}
                      >
                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18" />
                          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                          <line x1="10" x2="10" y1="11" y2="17" />
                          <line x1="14" x2="14" y1="11" y2="17" />
                        </svg>
                        <span>Void</span>
                      </button>
                    )}
                    {i.status !== 'VOIDED' && (
                      <button
                        type="button"
                        className="inline-flex h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-amber-300/80 bg-amber-50/90 px-2 text-xs font-bold text-amber-800 shadow-sm transition-all duration-[180ms] ease-out hover:border-transparent hover:bg-amber-500 hover:text-white active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-600 dark:hover:text-white sm:h-[44px] sm:px-3 sm:text-sm"
                        onClick={() => { setNoting(i); setText(i.waiterNote || ''); }}
                      >
                        <svg className="h-[18px] w-[18px] shrink-0 text-amber-600 dark:text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                        <span className="truncate">Note</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </section>
    </div>
  );

  const qrUrl = qrToken ? `${window.location.origin}/r/${qrToken}` : '';
  const localOnly = /localhost|127\.0\.0\.1/.test(window.location.hostname);

  return (
    <div className="waiter-booking">
      <section aria-label="Booking details" className="booking-summary-card mb-2.5 rounded-2xl border border-white/80 bg-white/95 p-2.5 shadow-[0_6px_24px_rgba(20,20,50,0.06)] dark:border-line/10 dark:bg-ink/80 sm:mb-3 sm:rounded-3xl sm:p-3.5">
        <div className="waiter-booking-heading flex flex-wrap items-center gap-2.5 sm:flex-nowrap sm:gap-3">
          <Link to="/staff" aria-label="Back to tables" className="booking-back grid h-10 w-10 shrink-0 place-items-center rounded-full border-[1.5px] border-[#C4B5FD] !bg-[#F5F3FF] !text-[#4C1D95] shadow-sm transition-all hover:!bg-[#EDE9FE] active:scale-95 dark:border-violet-400/35 dark:!bg-white/10 dark:!text-white">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m11 18-6-6 6-6" />
              <path d="M5 12h14" />
            </svg>
          </Link>
          {data?.booking.layout?.[0]?.table && (
            <div className="booking-table-art hidden w-[78px] shrink-0 sm:block">
              <TableIllustration number={data.booking.layout[0].table} seats={4} round ring="mint" />
            </div>
          )}
          <div className="booking-identity min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {data?.booking.layout?.length === 1 && data.booking.layout[0].seats?.length ? (
                <>
                  <h1 className="text-base font-extrabold leading-tight sm:text-xl">Table {data.booking.layout[0].table}</h1>
                  <span className="inline-flex items-center rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200 sm:px-2.5 sm:text-xs">
                    {data.booking.layout[0].seats.length > 1 ? 'Seats' : 'Seat'} {data.booking.layout[0].seats.join(', ')}
                  </span>
                </>
              ) : (
                <h1 className="break-words text-base font-extrabold leading-tight sm:text-xl">{data ? layoutLabel(data.booking.layout) : 'Loading…'}</h1>
              )}
              <span className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold sm:ml-1 sm:text-xs ${
                tab ? (billing ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300')
                : data?.sent?.length ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : draftCount > 0 ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${
                  tab ? (billing ? 'bg-sky-500' : 'bg-emerald-500')
                  : data?.sent?.length ? 'bg-amber-500'
                  : draftCount > 0 ? 'bg-indigo-500'
                  : 'bg-emerald-500'
                }`} aria-hidden="true" />
                {tab ? (billing ? 'Billing' : 'Active') : data?.sent?.length ? 'QR sent' : draftCount > 0 ? 'Draft' : 'Seated'}
              </span>
              {data?.booking.partySize && (
                <span className="inline-flex items-center gap-1 rounded-full bg-content/[0.06] px-2.5 py-0.5 text-[11px] font-bold text-content/75 dark:bg-white/10 sm:text-xs">
                  👥 {data.booking.partySize} {data.booking.partySize === 1 ? 'guest' : 'guests'}{data.booking.sponsorPays ? ' · One pays' : ''}
                </span>
              )}
            </div>
            {(tab || data?.sent?.length > 0 || draftCount > 0) && (
              <div className="mt-1 text-xs font-medium text-content/75 sm:text-sm">
                {tab ? `${tab.totals.pendingCount} pending · ${rupees(tab.totals.confirmedTotal)} confirmed`
                  : data?.sent?.length ? 'Waiting for customer scan'
                  : `${draftCount} ${draftCount === 1 ? 'item' : 'items'} (${rupees(draftTotal)}) · Ready to place order`}
              </div>
            )}
            {(data?.booking.customerName || data?.booking.customerPhone) && (
              <div className="booking-contact mt-1.5 flex items-start gap-3 text-xs font-semibold text-content/80 sm:text-base">
                <div className="flex min-w-0 flex-col gap-0.5 sm:gap-1">
                  {data.booking.customerName && (
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
                      <svg className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400 sm:h-4 sm:w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span className="truncate">{data.booking.customerName}</span>
                    </span>
                  )}
                  {data.booking.customerPhone && (
                    <a
                      className="inline-flex items-center gap-1.5 font-semibold text-teal-700 tabular-nums transition-colors hover:text-teal-600 dark:text-teal-300 dark:hover:text-teal-200"
                      href={`tel:${data.booking.customerPhone}`}
                    >
                      <svg className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400 sm:h-4 sm:w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                      <span>{data.booking.customerPhone}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="booking-tools flex shrink-0 flex-wrap items-center gap-1.5 pt-0.5 sm:gap-2">
            {data?.booking.status === 'ACTIVE' && !billing && <button type="button" className="booking-add-seats min-h-[40px] rounded-xl border border-line/15 bg-tint/5 px-2.5 text-xs font-semibold disabled:opacity-50 sm:min-h-[44px] sm:px-3" disabled={!online || busy} onClick={() => setAddSeatsOpen(true)}><svg width="18" height="18" className="shrink-0 sm:h-[22px] sm:w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="3" width="12" height="10" rx="2"/><path d="M5 10H3v8h18v-8h-2M5 18v4m14-4v4M6 13h12v5"/></svg><span className="truncate">Add Table</span></button>}
            {data && !tab && !data.sent.length ? (
              <button
                type="button"
                disabled={busy || !online}
                onClick={() => { setCancelError(''); setCancelOpen(true); }}
                className="booking-cancel-btn inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/5 px-2.5 py-1 text-xs font-semibold text-rose-600 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-rose-300 sm:min-h-[44px] sm:px-3 sm:py-1.5"
              >
                <svg aria-hidden="true" className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="m9 9 6 6m0-6-6 6" />
                </svg>
                <span>Cancel</span>
              </button>
            ) : (
              data?.booking.status === 'ACTIVE' && <BookingTimer startedAt={data.booking.createdAt} />
            )}
            {tab && tab.session.status !== 'CLOSED' && (
              <button
                type="button"
                onClick={() => setActionsOpen(true)}
                aria-label="More booking actions"
                aria-haspopup="dialog"
                aria-expanded={actionsOpen}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line/15 bg-tint/[0.06] text-content/80 transition-colors hover:bg-tint/15 hover:text-content active:scale-95"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.75" />
                  <circle cx="12" cy="12" r="1.75" />
                  <circle cx="19" cy="12" r="1.75" />
                </svg>
              </button>
            )}
          </div>
        </div>
        {tab && (tab.session.status === 'OPEN' || tab.session.status !== 'CLOSED') && (
          <div className="booking-bill-actions mt-2.5 !mb-0 flex items-center justify-center gap-2 border-t border-line/10 pt-2.5 sm:mt-3 sm:gap-2.5 sm:pt-3">
            {tab.session.status === 'OPEN' && (
              <button
                type="button"
                disabled={busy || !online || needsVerification}
                onClick={() => setBillConfirmOpen(true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-[1.5px] border-emerald-400/75 bg-emerald-50/95 px-3.5 py-1.5 text-sm font-bold text-[#065F46] shadow-sm transition-all duration-[180ms] hover:border-transparent hover:bg-[#059669] hover:text-white active:scale-[0.98] disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8] disabled:shadow-none sm:flex-none sm:rounded-full sm:px-5 sm:py-2 [[data-theme='dark']_&]:border-emerald-400/35 [[data-theme='dark']_&]:bg-emerald-500/15 [[data-theme='dark']_&]:text-emerald-200 [[data-theme='dark']_&]:hover:bg-emerald-600 [[data-theme='dark']_&]:hover:text-white [[data-theme='dark']_&]:disabled:border-transparent [[data-theme='dark']_&]:disabled:bg-tint/10 [[data-theme='dark']_&]:disabled:text-content/40"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                  <path d="M8 7h8" />
                  <path d="M8 11h8" />
                  <path d="M8 15h5" />
                </svg>
                <span className="whitespace-nowrap">Close &amp; Bill</span>
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            )}
            {tab.session.status !== 'CLOSED' && (
              <button
                type="button"
                aria-label="Print Bill"
                title="Print Bill"
                onClick={() => { setPaidNote(false); setPrintId(tab.session.id); }}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-[1.5px] border-slate-300/85 bg-slate-50/90 text-slate-700 shadow-sm transition-all duration-[180ms] hover:border-transparent hover:bg-slate-700 hover:text-white active:scale-95 sm:h-11 sm:w-11 sm:rounded-full [[data-theme='dark']_&]:border-white/20 [[data-theme='dark']_&]:bg-tint/15 [[data-theme='dark']_&]:text-white [[data-theme='dark']_&]:hover:bg-white/25"
              >
                <svg className="h-4 w-4 sm:h-5 sm:w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
                  <rect x="6" y="14" width="12" height="8" rx="1" />
                </svg>
              </button>
            )}
          </div>
        )}
      </section>
      {billing && <div className="mb-4 rounded-2xl bg-sky-glow/10 p-3 text-center font-semibold text-sky-glow">Bill requested — adding items is locked.</div>}
      {billing && (
        <div className="mb-4 flex flex-col items-center gap-2">
          <button
            type="button"
            className="mx-auto inline-flex w-full items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#16A34A] to-[#15803D] px-8 py-3.5 text-base font-bold text-white shadow-[0_4px_14px_rgba(21,128,61,0.28)] transition-all duration-200 hover:from-[#15803D] hover:to-[#166534] active:scale-[0.97] disabled:cursor-not-allowed disabled:from-[#D1D5DB] disabled:to-[#D1D5DB] disabled:text-slate-500 disabled:shadow-none sm:w-auto sm:min-w-[280px]"
            disabled={busy || needsVerification || tab.items.some((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED')}
            onClick={() => setPaying(true)}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold" aria-hidden="true">✓</span>
            <span>Collect payment &amp; close</span>
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          {tab.items.some((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED') && <p className="text-center text-sm text-content/70">Resolve disputed / void-pending items first.</p>}
        </div>
      )}

      <div className="waiter-menu-controls">
      <div className="relative mb-1.5 grid grid-cols-4 gap-1.5 sm:mb-3 sm:gap-2" role="tablist" aria-label="Waiter menu types">
        {view !== 'order' && (() => {
          const idx = Math.max(0, ['bar', 'beverages', 'food', 'tobacco'].indexOf(view));
          return (
            <span
              aria-hidden="true"
              className="theme-selected pointer-events-none absolute inset-y-0 left-0 w-[calc((100%-1.125rem)/4)] rounded-full transition-transform duration-150 ease-out sm:w-[calc((100%-1.5rem)/4)]"
              style={{ transform: `translateX(calc(${idx * 100}% + ${idx * 6}px))` }}
            />
          );
        })()}
        {[
          ['bar', 'Bar', 'BAR'],
          ['beverages', 'Soft Drinks', 'BEVERAGES'],
          ['food', 'Food', 'FOOD'],
          ['tobacco', 'Tobacco', 'TOBACCO'],
        ].map(([v, label, type]) => (
          <button key={v} id={`waiter-tab-${v}`} role="tab" aria-label={label} title={label} aria-selected={view === v} aria-controls={`waiter-panel-${v}`} tabIndex={view === v ? 0 : -1}
            onClick={() => selectPanel(v)} onKeyDown={(e) => {
              const keys = ['bar', 'beverages', 'food', 'tobacco'];
              const next = e.key === 'ArrowRight' ? keys[(keys.indexOf(v) + 1) % keys.length] : e.key === 'ArrowLeft' ? keys[(keys.indexOf(v) + keys.length - 1) % keys.length] : e.key === 'Home' ? 'bar' : e.key === 'End' ? 'tobacco' : null;
              if (next) { e.preventDefault(); selectPanel(next); document.getElementById(`waiter-tab-${next}`)?.focus(); }
            }}
            className={`relative z-10 inline-flex min-h-[38px] min-w-0 flex-row items-center justify-center gap-1.5 rounded-full px-1 text-[11px] font-bold transition-all duration-150 active:scale-95 sm:min-h-[48px] sm:gap-2 sm:text-base ${
              view === v
                ? 'border border-white/25 text-white ring-2 ring-violet-500/25'
                : 'border-[1.5px] border-[#C4B5FD] bg-[#F5F3FF]/90 text-[#25213A] shadow-[0_2px_8px_rgba(109,40,217,0.08)] hover:border-[#7C3AED] hover:bg-white dark:border-violet-400/30 dark:bg-white/[0.08] dark:text-content/85 dark:hover:border-violet-400/60 dark:hover:bg-white/15'
            }`}
          >
            <span className={`inline-flex items-center justify-center transition-transform duration-150 ${view === v ? 'scale-110' : 'opacity-90'}`}>
              {menuTypeSvg(type, 'text-[26px] sm:text-[20px]')}
            </span>
            <span className="hidden truncate sm:inline">{label}</span>
            {view === v && (
              <span aria-hidden="true" className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white text-[#5b21b6] shadow-sm sm:hidden">
                <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
            )}
          </button>
        ))}
      </div>

      {view !== 'order' && MenuControls}
      </div>

      <div ref={viewMotion} id={`waiter-panel-${view}`} role={view === 'order' ? 'region' : 'tabpanel'} aria-label={view === 'order' ? 'Current order' : undefined} aria-labelledby={view === 'order' ? undefined : `waiter-tab-${view}`} className="min-w-0 pb-20">
        {view === 'order' ? OrderPane : MenuPane}
      </div>

      {view !== 'order' && draftCount > 0 && readyToVerify.length === 0 && (
        <div className="waiter-cart-bar fixed inset-x-3 bottom-[calc(max(.75rem,var(--safe-b))+4.85rem)] z-30 mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-3xl border border-white/90 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-xl dark:border-line/15 dark:bg-ink/95 xl:sticky xl:bottom-4">
          <div className="min-w-0"><p className="text-xs font-bold">{draftCount} {draftCount === 1 ? 'item' : 'items'}</p><p className="whitespace-nowrap text-base font-extrabold tabular-nums">{rupees(draftTotal)}</p></div>
          <button
            type="button"
            onClick={() => selectPanel('order')}
            className="flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#16A34A] to-[#15803D] px-4 text-[15px] font-semibold text-white shadow-[0_4px_12px_rgba(21,128,61,0.24)] transition-all duration-[180ms] ease-out hover:from-[#15803D] hover:to-[#166534] active:scale-[0.98]"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
            <span className="whitespace-nowrap">Place Order</span>
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-xs font-extrabold text-[#15803D] tabular-nums shadow-sm">
                {draftCount}
              </span>
              <svg className="h-4 w-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </span>
          </button>
        </div>
      )}

      {readyToVerify.length > 0 && (
        <button
          type="button"
          disabled={busy || !online}
          onClick={() => setVerifying(readyToVerify[0])}
          className="verify-customer-button max-w-[calc(100%-2rem)] fixed bottom-[calc(var(--safe-b)+6.25rem)] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2.5 rounded-full border-[1.5px] border-[#FB923C] bg-[linear-gradient(135deg,#FFF7ED_0%,#FFEDD5_100%)] px-4 py-3.5 text-[#7C2D12] shadow-[0_8px_20px_rgba(234,88,12,0.16)] transition-all duration-200 hover:brightness-95 active:scale-95 disabled:opacity-50 xl:bottom-10 xl:left-[calc(50%+125px)]"
          aria-label={`Verify Customer Round ${readyToVerify[0].n}`}
        >
          <svg className="h-5 w-5 shrink-0 text-[#7C2D12]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8V6a2 2 0 0 1 2-2h2" />
            <path d="M16 4h2a2 2 0 0 1 2 2v2" />
            <path d="M20 16v2a2 2 0 0 1-2 2h-2" />
            <path d="M8 20H6a2 2 0 0 1-2-2v-2" />
            <path d="M7 12h10" className="animate-scan-sweep" />
          </svg>
          <span className="whitespace-nowrap text-base font-extrabold tracking-tight text-[#7C2D12]">Verify Customer</span>
          <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[11px] font-bold text-white">R{readyToVerify[0].n}</span>
          <span aria-hidden="true" className="text-base leading-none text-[#7C2D12]">›</span>
        </button>
      )}

      <AddSeatsSheet open={addSeatsOpen} onClose={() => setAddSeatsOpen(false)} bookingId={bookingId} online={online} onSaved={load} />
      <Sheet open={cancelOpen} onClose={() => { if (!cancelInFlight.current) setCancelOpen(false); }} title="Cancel this booking?">
        <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-red-100 dark:bg-red-500/20" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 10 18H2L12 3Z" /><path d="M12 9v4m0 4h.01" /></svg>
            </span>
            <p className="font-bold">This will release the selected seats</p>
          </div>
          <p className="text-sm leading-relaxed">This booking will be cancelled. You cannot continue adding orders to it. To seat these guests again, start a new booking.</p>
        </div>
        {cancelError && <p role="alert" className="mb-4 text-sm text-red-600 dark:text-red-300">{cancelError}</p>}
        {!online && <p role="status" className="mb-4 text-sm text-content/70">Reconnect to cancel this booking.</p>}
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <button type="button" className="btn-ghost !min-h-[48px]" disabled={busy} onClick={() => setCancelOpen(false)}>Keep booking</button>
          <button type="button" className="min-h-[48px] rounded-2xl bg-red-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50" disabled={busy || !online} onClick={cancelBooking}>{busy ? 'Cancelling…' : 'Cancel booking'}</button>
        </div>
      </Sheet>

      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title="More booking actions">
        <div className="space-y-2">
      {tab && tab.session.status !== 'CLOSED' && (
        <button className="btn-danger mb-4 !min-h-[48px] !whitespace-normal !text-base !leading-tight" onClick={() => { setActionsOpen(false); setEscReason(''); setEscaping(true); }}>🚪 Customer left without paying</button>
      )}
      {tab && tab.session.status !== 'CLOSED' && <button className="btn-ghost mb-3" disabled={!online} onClick={() => { setActionsOpen(false); setRecoveryOpen(true); setRecovery(null); setRecoveryPhone(''); }}>Restore customer access</button>}
      {data?.joinToken && !billing && (
        <button className="btn-ghost mb-4 !min-h-[48px] !whitespace-normal !text-base !leading-tight" onClick={() => { setActionsOpen(false); setQrJoin(true); setQrToken(data.joinToken); }}>📲 Show QR again (customer lost it)</button>
      )}
        </div>
      </Sheet>

      <Sheet open={recoveryOpen} onClose={() => setRecoveryOpen(false)} title="Restore customer access">
        <div className="space-y-4">
          <p className="text-sm text-content/80">Verify the customer at this table and enter their booking mobile number. Their existing orders and bill will continue.</p>
          {!recovery ? <>
            <input className="input" type="tel" autoComplete="off" aria-label="Booking mobile number" placeholder="Booking mobile number" value={recoveryPhone} onChange={(e) => setRecoveryPhone(e.target.value)} />
            <button className="btn-primary" disabled={busy || !online || !recoveryPhone.trim()} onClick={() => run(async () => setRecovery(await staffApi.post(`/staff/bookings/${bookingId}/recovery`, { customerPhone: recoveryPhone })))}>Verified customer · Show recovery QR</button>
          </> : <>
            <div className="qr-frame"><QRCodeSVG value={`${location.origin}/recover/${recovery.token}`} size={240} /></div>
            <p className="text-sm text-center">Customer scans on their phone. One use only; expires at {timeOf(recovery.expiresAt)}. Previous owner access will be removed.</p>
            <button className="btn-ghost" onClick={() => setRecovery(null)}>Generate a new QR</button>
          </>}
        </div>
      </Sheet>
      <Sheet open={!!qrToken} onClose={() => setQrToken(null)} title={qrJoin ? 'Re-join this tab' : (data?.booking?.customerName?.trim() ? `Welcome ${data.booking.customerName.trim()}! Scan to view your order` : 'Welcome! Scan to view your order')}>
        <div className="text-center">
          <div className="mx-auto inline-block max-w-full rounded-3xl bg-gradient-to-br from-indigo-500/25 via-purple-500/20 to-cyan-400/25 p-1.5 shadow-lg shadow-indigo-500/10">
            <div className="qr-frame !m-0 !rounded-[20px] !bg-white !p-3">
              <div className="relative">
                <QRCodeSVG value={qrUrl} size={280} fgColor="#312E81" bgColor="#FFFFFF" level="H" minVersion={6} marginSize={4}
                  imageSettings={{ src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="104" height="32"><rect width="104" height="32" fill="white"/></svg>'), width: 104, height: 32, excavate: true }} />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="max-w-[37%] truncate rounded-lg border border-amber-400 bg-gradient-to-br from-amber-100 to-amber-200 px-2 py-1 text-sm font-black leading-5 tracking-wide text-amber-950 shadow-sm" title={data?.booking?.customerName || 'Welcome'}>{data?.booking?.customerName || 'Welcome'}</span></div>
              </div>
            </div>
          </div>
          {qrJoin
            ? <p className="mt-4 rounded-xl bg-tint/[0.06] p-3 text-sm text-content/85">Scanning on a new phone sends a join request. The <b>tab owner</b> must approve it. If the owner lost access, close this and use Restore customer access.</p>
            : <div className="mt-4 flex items-center justify-center gap-2 font-semibold text-accent"><span className="h-2.5 w-2.5 animate-ping rounded-full bg-violet-300" /> Waiting for scan…</div>}
          {localOnly && <p className="mt-3 rounded-xl bg-amber-glow/10 p-3 text-sm text-amber-glow">You opened this on “localhost”, so a phone can't reach this QR. Open the staff app using the PC's network address (e.g. http://192.168.x.x:5173).</p>}
          <p className="mt-3 break-all text-xs text-content/60">{qrUrl}</p>
        </div>
      </Sheet>

      <Sheet open={!!verifying} onClose={() => setVerifying(null)} title={verifying ? `Scan customer · Round ${verifying.n}` : ''}>
        <div className="mb-3 rounded-2xl bg-tint/5 p-3"><p className="font-bold">{data && layoutLabel(data.booking.layout)}</p><p className="text-lg font-semibold">{data?.booking.customerName || 'Guest'}</p></div>
        <p className="mb-3 text-sm text-content/85">Scan the QR on the customer's phone, or type the 6-digit code shown there. The customer’s page shows it once every item is confirmed or rejected.</p>
        {verifying && <CodeScanner key={verifying.id} busy={busy || !online} onCode={verifyWithCode} />}
      </Sheet>

      <Sheet open={escaping} onClose={() => setEscaping(false)} title="Customer left without paying">
        <p className="mb-3 text-content/85">This closes the tab and frees the seats. Confirmed items <b className="text-content">{tab && rupees(tab.totals.confirmedTotal)}</b> are recorded as <b className="text-rose-glow">unpaid</b> and the manager is notified in the log.</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {['Left without paying', 'Ran away', 'Refused to pay'].map((r) => (
            <button key={r} className={`chip min-h-[44px] px-4 text-sm ${escReason === r ? 'border-transparent bg-rose-glow/30 text-content' : 'border-line/20 bg-tint/5 text-content/90'}`} onClick={() => setEscReason(r)}>{r}</button>
          ))}
        </div>
        <input className="input mb-4" placeholder="Reason (required)" value={escReason} onChange={(e) => setEscReason(e.target.value)} />
        <button className="btn-danger" disabled={busy || escReason.trim().length < 3} onClick={markEscaped}>Close as unpaid</button>
      </Sheet>

      <Sheet open={paying} onClose={() => setPaying(false)} title="Collect payment">
        <BillCharges bill={payBill} card />
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="bill-discount-input" className="text-sm font-semibold text-content">Discount (%)</label>
            <div className="flex items-center gap-1.5">
              {['5', '10', '15'].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDiscount(pct)}
                  className={`min-h-[44px] min-w-[44px] rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    discount === pct
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-line/20 bg-white/80 text-content/80 hover:border-line/40 dark:bg-white/[0.06] dark:border-white/15'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-line/20 bg-white/80 p-1.5 pl-4 transition-all focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 dark:border-white/15 dark:bg-white/[0.05] dark:focus-within:border-indigo-400">
            <input
              id="bill-discount-input"
              className="min-h-[44px] min-w-0 flex-1 bg-transparent text-base text-content !outline-none focus-visible:!outline-none placeholder:text-content/50"
              type="text"
              inputMode="decimal"
              placeholder="Enter %"
              value={discount}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || (/^\d{1,3}(\.\d{0,2})?$/.test(value) && Number(value) >= 1 && Number(value) <= 100)) setDiscount(value);
              }}
            />
            <button
              type="button"
              disabled={busy || !payBill || discount === '' || !Number.isFinite(Number(discount)) || Number(discount) < 1 || Number(discount) > 100}
              onClick={() => run(async () => { const bill = await staffApi.patch(`/staff/sessions/${tab.session.id}/discount`, { percent: Number(discount) }); setPayBill(bill); setDiscount(''); setShowQr(false); })}
              className="min-h-[44px] shrink-0 rounded-full bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Apply
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
            <p className="text-xs text-content/65">Applied after offers, before tax</p>
            {payBill?.discountPercent > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(async () => { const bill = await staffApi.patch(`/staff/sessions/${tab.session.id}/discount`, { percent: 0 }); setPayBill(bill); setDiscount(''); setShowQr(false); })}
                className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 active:scale-[0.98] disabled:opacity-45 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
              >
                <span aria-hidden="true">✕</span>
                Remove {payBill.discountPercent}% discount
              </button>
            )}
          </div>
        </div>

        <div className="mb-4 rounded-2xl border border-indigo-200/70 bg-indigo-50/60 p-3.5 dark:border-indigo-400/25 dark:bg-indigo-500/10">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-content">Amount due</p>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#1D4ED8] dark:text-sky-300">
                {payBill ? rupees(payBill.total) : tab && rupees(tab.totals.confirmedTotal)}
              </p>
              <p className="mt-0.5 text-xs text-content/65">Confirmed items only</p>
            </div>
            {payBill?.upiUri && (
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-line/20 bg-white px-3.5 py-2.5 text-xs font-bold text-content shadow-sm transition hover:bg-tint/5 active:scale-[0.98] dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/15"
              >
                <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="5" height="5" x="3" y="3" rx="1" />
                  <rect width="5" height="5" x="16" y="3" rx="1" />
                  <rect width="5" height="5" x="3" y="16" rx="1" />
                  <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
                  <path d="M21 21v.01" />
                  <path d="M12 7v3a2 2 0 0 1-2 2H7" />
                  <path d="M3 12h.01" />
                  <path d="M12 3h.01" />
                  <path d="M12 16v.01" />
                  <path d="M16 12h1" />
                  <path d="M21 12v.01" />
                  <path d="M12 21v-1" />
                </svg>
                {showQr ? 'Hide QR' : 'Show QR'}
              </button>
            )}
          </div>
          {showQr && payBill?.upiUri && (
            <div className="mt-3 border-t border-indigo-200/60 pt-3 text-center dark:border-indigo-400/20">
              <UpiQr uri={payBill.upiUri} />
              <p className="mt-2 text-xs text-content/75">Customer scans this with their UPI app. Confirm in your bank app, then record it below.</p>
            </div>
          )}
        </div>

        <p className="mb-2 text-sm font-semibold text-content/80">Select payment method</p>
        <div className="mb-4 grid grid-cols-3 gap-2.5">
          {[['CASH', '💵', 'Cash'], ['UPI', '📱', 'UPI'], ['CARD', '💳', 'Card']].map(([m, icon, label]) => {
            const selected = payMethod === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={selected}
                onClick={() => setPayMethod(m)}
                className={`relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border py-3.5 transition-all ${
                  selected
                    ? 'border-2 border-indigo-600 bg-indigo-50/80 text-indigo-900 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-white'
                    : 'border-line/20 bg-white/80 text-content/85 hover:border-line/40 dark:border-white/15 dark:bg-white/[0.04]'
                }`}
              >
                {selected && (
                  <span aria-hidden="true" className="absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-indigo-600 text-[10px] font-bold text-white dark:bg-indigo-400 dark:text-slate-950">
                    ✓
                  </span>
                )}
                <span className="text-2xl" aria-hidden="true">{icon}</span>
                <span className="text-xs font-bold">{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={busy || !payBill || discount !== '' || !payMethod}
          onClick={() => closeTab(payMethod)}
          className="inline-flex w-full items-center justify-center rounded-full bg-gradient-to-r from-[#16A34A] to-[#15803D] px-6 py-3.5 text-sm font-bold text-white shadow-[0_4px_14px_rgba(21,128,61,0.28)] transition-all duration-200 hover:from-[#15803D] hover:to-[#166534] active:scale-[0.97] disabled:cursor-not-allowed disabled:from-[#D1D5DB] disabled:to-[#D1D5DB] disabled:text-slate-500 disabled:shadow-none"
        >
          Confirm Payment · {payBill ? rupees(payBill.total) : tab ? rupees(tab.totals.confirmedTotal) : ''}
        </button>
      </Sheet>

      <PrintBill
        sessionId={printId || tab?.session.id}
        open={!!printId}
        title={paidNote ? 'Payment recorded' : 'Print bill'}
        note={paidNote ? '✓ Payment recorded and the table is free. Print the receipt for the customer.' : undefined}
        onClose={() => { setPrintId(null); if (paidNote) { setPaidNote(false); nav('/staff'); } }}
      />

      <Sheet open={!!repeating} onClose={() => { if (!busy) setRepeating(null); }} title="Repeat item">
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-indigo-300/40 bg-indigo-500/[0.06] p-3.5 dark:border-indigo-400/30 dark:bg-indigo-500/10">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/80 text-2xl shadow-sm dark:bg-white/10">
              {repeating ? iconFor(repeating.name, repeating.type) : '🍸'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold leading-tight text-content">{repeating?.name}</p>
              {repeatServing ? (
                <p className="mt-0.5 text-sm text-content/75">
                  <span className="font-extrabold tabular-nums text-[#1D4ED8] dark:text-sky-300">{rupees(repeatServing.price)}</span> each · adds to new round draft
                </p>
              ) : (
                <p className="mt-0.5 text-sm text-content/75">Choose the quantity to add to the new round draft.</p>
              )}
            </div>
          </div>
          {repeatServing ? <>
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-line/15 bg-tint/[0.04] px-4 py-3">
              <div>
                <span className="block text-sm font-bold text-content">Quantity</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease repeat quantity"
                  disabled={busy || repeatQty <= 1}
                  className="btn-ghost !h-11 !min-h-0 !w-11 shrink-0 !rounded-xl !p-0 !text-xl !font-bold focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed"
                  onClick={() => setRepeatQty((qty) => Math.max(1, Number(qty) - 1))}
                >
                  −
                </button>
                <output
                  aria-label="Repeat quantity"
                  className="min-w-[2.25rem] text-center text-xl font-extrabold tabular-nums text-content"
                >
                  {repeatQty}
                </output>
                <button
                  type="button"
                  aria-label="Increase repeat quantity"
                  disabled={busy || repeatQty >= 50}
                  className="btn-primary !h-11 !min-h-0 !w-11 shrink-0 !rounded-xl !p-0 !text-xl !font-bold focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:shadow-none"
                  onClick={() => setRepeatQty((qty) => Math.min(50, Number(qty) + 1))}
                >
                  +
                </button>
              </div>
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || !canAdd || !Number.isInteger(repeatQty) || repeatQty < 1 || repeatQty > 50}
              onClick={submitRepeat}
            >
              Add to round{Number.isInteger(repeatQty) && repeatQty > 0 && repeatQty <= 50 ? ` · ${rupees(repeatServing.price * repeatQty)}` : ''}
            </button>
          </> : <p className="text-rose-glow">This serving is currently unavailable. Choose another item from the menu.</p>}
        </div>
      </Sheet>

      <Sheet open={!!voiding} onClose={() => setVoiding(null)} title="Return / cancel item">
        <p className="mb-2 font-semibold">{voiding?.qty} × {voiding?.name}</p>
        <p className="mb-3 text-sm text-content/80">Cancels this entire item quantity and removes its charge from the bill and invoice.</p>
        <label className="mb-2 block text-sm font-semibold text-content/80" htmlFor="void-reason">Reason for cancellation</label>
        <div className="relative mb-4">
          <select id="void-reason" className="void-reason-select min-h-[56px] w-full cursor-pointer appearance-none rounded-2xl border border-line/20 bg-tint/5 py-3 pl-4 pr-14 text-base font-medium text-content shadow-sm transition hover:border-rose-glow/50 focus:border-rose-glow focus:outline-none focus:ring-4 focus:ring-rose-glow/10" value={voidReason} onChange={(e) => { setVoidReason(e.target.value); setText(''); }}>
            <option value="" disabled>Select a reason</option>
            {voidReasonsFor(voiding?.type).map((reason) => <option key={reason} value={reason}>{reason}</option>)}
            <option value="OTHER">Others</option>
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg bg-rose-glow/10 text-rose-glow" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </div>
        {voidReason === 'OTHER' && <>
          <label className="mb-2 block" htmlFor="void-other">Other reason</label>
          <input id="void-other" className="input mb-4" placeholder="Enter the reason" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </>}
        <button className="btn-danger" disabled={busy || !voidReason || (voidReason === 'OTHER' && !text.trim())} onClick={submitVoid}>Confirm cancellation</button>
      </Sheet>

      <Sheet open={!!noting} onClose={() => setNoting(null)} title="Waiter note">
        <input className="input mb-4" placeholder="e.g. no ice, extra spicy" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        <button className="btn-primary" disabled={busy || !text.trim()} onClick={submitNote}>Save note</button>
      </Sheet>

      <Sheet open={billConfirmOpen} onClose={() => { if (!busy) setBillConfirmOpen(false); }} title="Close tab & generate bill">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/[0.08] p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Confirmed tab total</p>
              <p className="mt-0.5 truncate text-sm font-bold text-content">{data ? layoutLabel(data.booking.layout) : ''}</p>
            </div>
            <span className="shrink-0 text-xl font-black tabular-nums text-[#1D4ED8] dark:text-sky-300">
              {tab ? rupees(tab.totals.confirmedTotal) : ''}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-content/80">
            Generating the bill will lock this tab for payment. No new items can be added after this.
          </p>
          {draftCount > 0 && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
              Note: You still have {draftCount} unsent {draftCount === 1 ? 'item' : 'items'} in your draft — those will not be included in this bill.
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => setBillConfirmOpen(false)}
              className="inline-flex h-[46px] items-center justify-center rounded-xl border border-line/20 bg-tint/[0.06] px-4 text-sm font-bold text-content transition-colors hover:bg-tint/15 active:scale-[0.98] disabled:opacity-50"
            >
              Keep Open
            </button>
            <button
              type="button"
              disabled={busy || !online || !tab}
              onClick={() => run(async () => {
                await staffApi.post(`/staff/sessions/${tab.session.id}/request-bill`);
                setBillConfirmOpen(false);
                await load();
              })}
              className="inline-flex h-[46px] items-center justify-center rounded-xl bg-[#059669] px-4 text-sm font-bold text-white shadow-[0_4px_12px_rgba(5,150,105,0.28)] transition-all hover:bg-[#047857] active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Closing…' : 'Yes, Close & Bill'}
            </button>
          </div>
        </div>
      </Sheet>

      <Sheet open={catSheetOpen} onClose={() => setCatSheetOpen(false)} title={`${menuType === 'BAR' ? 'Bar' : menuType === 'BEVERAGES' ? 'Soft Drinks' : menuType === 'FOOD' ? 'Food' : 'Tobacco'} Categories`}>
        {menuType === 'BAR' ? (
          <div className="space-y-4">
            {barCategoryGroups.map((categories, index) => categories.length > 0 && (
              <div key={index}>
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-content/60">
                  {index ? 'Imported' : 'Domestic'} ({categories.length})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {categories.map((category) => renderCategoryButton(category, pickCategory))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {cats.map((category) => renderCategoryButton(category, pickCategory))}
          </div>
        )}
      </Sheet>

      {flash && <div className="fixed inset-x-0 top-6 z-[90] mx-auto w-fit max-w-[92vw] rounded-full bg-mint px-5 py-3 font-bold text-[#04140d] shadow-xl animate-rise">{flash}</div>}
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
