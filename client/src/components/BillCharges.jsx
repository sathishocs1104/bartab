import { rupees } from '../lib/format.js';
export default function BillCharges({ bill }) {
  if (!bill) return null;
  const rows = [['Subtotal', bill.subtotal ?? bill.total], ...(bill.discountPercent ? [[`Discount ${bill.discountPercent}%`, -bill.discountAmount]] : []), ...(bill.gstRate ? [[`CGST ${bill.gstRate / 2}%`, bill.cgst], [`SGST ${bill.gstRate / 2}%`, bill.sgst]] : []), ...(bill.vatRate ? [[`VAT ${bill.vatRate}%`, bill.vat]] : []), ['Round off', bill.roundOff || 0]];
  return <div className="my-3 space-y-2 text-sm">{rows.map(([label,amount]) => <div key={label} className="flex justify-between gap-3"><span>{label}</span><b>{rupees(amount)}</b></div>)}<div className="flex justify-between gap-3 border-t border-line/20 pt-2 text-xl font-bold"><span>Grand Total</span><span>{rupees(bill.total)}</span></div></div>;
}
