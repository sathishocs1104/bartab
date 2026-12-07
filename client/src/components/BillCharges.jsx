import { rupees } from '../lib/format.js';
export default function BillCharges({ bill, card = false, subtotalHint }) {
  if (!bill) return null;
  const rows = [['Subtotal', bill.subtotal ?? bill.total], ...(bill.offerDiscount > 0 ? [['Offer discount', -bill.offerDiscount]] : []), ...(bill.discountPercent ? [[`Discount ${bill.discountPercent}%`, -bill.discountAmount]] : []), ...(bill.gstRate ? [[`CGST (${bill.gstRate / 2}%)`, bill.cgst], [`SGST (${bill.gstRate / 2}%)`, bill.sgst]] : []), ...(bill.vatRate ? [[`VAT (${bill.vatRate}%)`, bill.vat]] : []), ['Round off', bill.roundOff || 0]];
  if (card) {
    return (
      <div className="mb-4 rounded-2xl border border-line/15 bg-tint/[0.04] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
        <div className="space-y-2 text-sm">
          {rows.map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-3">
              <span className="text-content/70">{label}</span>
              <div className="text-right"><b className="font-semibold tabular-nums text-content">{rupees(amount)}</b>{label === 'Subtotal' && subtotalHint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{subtotalHint}</p>}</div>
            </div>
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-dashed border-line/20 pt-2.5">
          <span className="text-base font-extrabold text-content">Grand Total</span>
          <span className="text-lg font-extrabold tabular-nums text-[#1D4ED8] dark:text-sky-300">{rupees(bill.total)}</span>
        </div>
      </div>
    );
  }
  return <div className="my-3 space-y-2 text-sm">{rows.map(([label,amount]) => <div key={label} className="flex justify-between gap-3"><span>{label}</span><div className="text-right"><b>{rupees(amount)}</b>{label === 'Subtotal' && subtotalHint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{subtotalHint}</p>}</div></div>)}<div className="flex justify-between gap-3 border-t border-line/20 pt-2 text-xl font-bold"><span>Grand Total</span><span>{rupees(bill.total)}</span></div></div>;
}
