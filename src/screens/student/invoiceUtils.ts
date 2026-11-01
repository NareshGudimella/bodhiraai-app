import type { ApiInvoice } from '../../api';

/** Rupees with grouping, from paise: 49900 -> "₹499", 49950 -> "₹499.50". */
export function rupees(paise: number, locale: string): string {
  const v = Number(paise) / 100;
  return `₹${v.toLocaleString(locale, { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export const invoiceDate = (iso: string | null, locale: string): string =>
  iso ? new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const statusVariant = (s: ApiInvoice['status']) =>
  s === 'paid' ? 'success' : s === 'pending' ? 'warning' : 'danger';
