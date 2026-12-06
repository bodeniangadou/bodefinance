import { periodRange, type PeriodKey } from './periods';
import type { Data, Transaction } from './types';

export type Filters = { period: PeriodKey; from: string; to: string; kind: string; category: string; account: string; q: string; sort: 'date' | 'amount'; dir: 'asc' | 'desc' };
export const defaultFilters: Filters = { period: 'all', from: '', to: '', kind: '', category: '', account: '', q: '', sort: 'date', dir: 'desc' };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function applyFilters(d: Data, list: Transaction[], f: Filters, now: string): Transaction[] {
  const r = periodRange(f.period, now, { from: f.from, to: f.to });
  const name = (id?: string | null) => d.accounts.find((a) => a.id === id)?.name || '';
  const q = norm(f.q.trim());
  const out = list.filter((t) => t.date >= r.from && t.date <= r.to && (!f.kind || t.kind === f.kind) && (!f.category || t.category === f.category) &&
    (!f.account || t.account_id === f.account || t.to_account_id === f.account) &&
    (!q || norm([t.note, t.category, name(t.account_id), name(t.to_account_id)].filter(Boolean).join(' ')).includes(q)));
  const key = (t: Transaction) => (f.sort === 'amount' ? t.amount : Number(t.date.replace(/-/g, '')) * 1e6 + (Date.parse(t.created_at || '') / 1e6 || 0));
  return out.sort((a, b) => (f.dir === 'asc' ? key(a) - key(b) : key(b) - key(a)));
}
