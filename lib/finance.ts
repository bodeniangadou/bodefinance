import type { Data, Pole, Transaction } from './types';
import { ACCOUNT_TYPES } from './types';
import { iso, money, parse } from './format';
import { periodRange, type Range } from './periods';

export type PoleView = Pole | 'all';
export const live = (d: Data) => d.transactions.filter((t) => !t.deleted_at);
const inRange = (date: string, r: Range) => date >= r.from && date <= r.to;
const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0);

/** Effet d'une opération sur le solde d'un compte. Un transfert retire d'un compte et ajoute à l'autre. */
export function effect(t: Transaction, id: string): number {
  if (t.kind === 'income') return t.account_id === id ? t.amount : 0;
  if (t.kind === 'expense') return t.account_id === id ? -t.amount : 0;
  return (t.account_id === id ? -t.amount : 0) + (t.to_account_id === id ? t.amount : 0);
}
/** Solde = solde de départ + entrées - sorties. */
export function balance(d: Data, id: string, at = '9999-12-31'): number {
  const a = d.accounts.find((x) => x.id === id);
  return a ? a.initial_balance + sum(live(d).filter((t) => t.date <= at), (t) => effect(t, id)) : 0;
}
export const poleAccounts = (d: Data, pole: PoleView) => d.accounts.filter((a) => pole === 'all' || a.pole === pole);
/** Comptes actifs (les comptes archivés sont exclus des totaux). */
export const accountsIn = (d: Data, pole: PoleView) => poleAccounts(d, pole).filter((a) => !a.archived);
export const total = (d: Data, pole: PoleView = 'all', at?: string) => sum(accountsIn(d, pole), (a) => balance(d, a.id, at));

export function holdings(d: Data, pole: PoleView) {
  const groups: [string, string[]][] = [['Espèces', ['cash']], ['Mobile Money', ['wave', 'orange', 'mobile']], ['Banque', ['bank']], ['Autres', ['custom']]];
  return groups.map(([name, types]) => ({ name, value: sum(accountsIn(d, pole).filter((a) => types.includes(a.type)), (a) => balance(d, a.id)) }));
}
export const typeLabel = (t: string) => ACCOUNT_TYPES[t] || t;

/** Flux réels. Les transferts (dont investissement et prélèvement) ne sont ni revenus ni dépenses. */
export function flows(d: Data, range: Range, pole: PoleView = 'all') {
  const ids = new Set(poleAccounts(d, pole).map((a) => a.id));
  const tx = live(d).filter((t) => inRange(t.date, range));
  const income = sum(tx.filter((t) => t.kind === 'income' && ids.has(t.account_id)), (t) => t.amount);
  const expense = sum(tx.filter((t) => t.kind === 'expense' && ids.has(t.account_id)), (t) => t.amount);
  const poleOf = (id?: string | null) => d.accounts.find((a) => a.id === id)?.pole;
  const moves = tx.filter((t) => t.kind === 'transfer');
  const invested = sum(moves.filter((t) => poleOf(t.account_id) === 'personal' && poleOf(t.to_account_id) === 'business'), (t) => t.amount);
  const taken = sum(moves.filter((t) => poleOf(t.account_id) === 'business' && poleOf(t.to_account_id) === 'personal'), (t) => t.amount);
  return { income, expense, net: income - expense, invested, taken, moved: sum(moves, (t) => t.amount) };
}
export const variation = (now: number, before: number) => (before === 0 ? null : ((now - before) / Math.abs(before)) * 100);

export function breakdown(d: Data, range: Range, pole: PoleView, kind: 'income' | 'expense') {
  const ids = new Set(poleAccounts(d, pole).map((a) => a.id));
  const map = new Map<string, number>();
  for (const t of live(d)) if (t.kind === kind && inRange(t.date, range) && ids.has(t.account_id)) map.set(t.category || 'Sans catégorie', (map.get(t.category || 'Sans catégorie') || 0) + t.amount);
  return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

/** Série mensuelle : revenus, dépenses et argent total en fin de mois. */
export function monthly(d: Data, pole: PoleView, now: string, max = 12) {
  const first = live(d).map((t) => t.date).sort()[0] || now;
  const a = parse(first), e = parse(now);
  const count = Math.max(1, Math.min(max, (e.getFullYear() - a.getFullYear()) * 12 + e.getMonth() - a.getMonth() + 1));
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(e.getFullYear(), e.getMonth() - (count - 1 - i), 1);
    const r = { from: iso(start), to: iso(new Date(start.getFullYear(), start.getMonth() + 1, 0)) };
    const f = flows(d, r, pole);
    return { month: r.from.slice(0, 7), income: f.income, expense: f.expense, total: total(d, pole, r.to) };
  });
}

export function alerts(d: Data, now: string, low = 0, currency = 'FCFA'): { level: 'warn' | 'danger'; text: string }[] {
  const out: { level: 'warn' | 'danger'; text: string }[] = [];
  for (const a of accountsIn(d, 'all')) {
    const v = balance(d, a.id);
    if (v < 0) out.push({ level: 'danger', text: `Solde négatif sur ${a.name} : ${money(v, currency)}` });
    else if (low > 0 && v < low) out.push({ level: 'warn', text: `Solde faible sur ${a.name} : ${money(v, currency)}` });
  }
  const month = flows(d, periodRange('month', now));
  if (month.expense > month.income && month.expense > 0) out.push({ level: 'warn', text: `Ce mois, vos dépenses (${money(month.expense, currency)}) dépassent vos revenus (${money(month.income, currency)}).` });
  const exp = live(d).filter((t) => t.kind === 'expense');
  if (exp.length >= 10) {
    const avg = sum(exp, (t) => t.amount) / exp.length;
    for (const t of exp.filter((t) => t.date.slice(0, 7) === now.slice(0, 7) && t.amount > avg * 3)) out.push({ level: 'warn', text: `Dépense inhabituelle : ${t.note || t.category || 'sans nom'} (${money(t.amount, currency)})` });
  }
  return out;
}
