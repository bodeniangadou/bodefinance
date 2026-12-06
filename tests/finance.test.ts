import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { alerts, balance, breakdown, flows, monthly, total } from '@/lib/finance';
import { applyFilters, defaultFilters } from '@/lib/filters';
import { periodRange, previousRange } from '@/lib/periods';
import { makeBackup, readBackup } from '@/lib/backup';
import { toCsv, toPdf, toXlsx } from '@/lib/export';
import { transactionForm } from '@/lib/forms';
import { isPublicPath } from '@/lib/supabase/config';
import { emptyData, type Account, type Transaction } from '@/lib/types';

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const acc = (n: number, type: string, pole: 'personal' | 'business', initial: number): Account => ({ id: id(n), name: `C${n}`, type, pole, initial_balance: initial, archived: false });
let seq = 100;
const tx = (p: Partial<Transaction>): Transaction => ({ id: id(seq++), kind: 'expense', amount: 0, date: '2026-03-10', account_id: id(1), ...p });
const d = emptyData();
d.accounts = [acc(1, 'wave', 'personal', 100000), acc(2, 'cash', 'business', 20000)];
d.transactions = [
  tx({ kind: 'income', amount: 200000, category: 'Salaire' }),
  tx({ amount: 30000, category: 'Alimentation', note: '=HACK()' }),
  tx({ kind: 'transfer', amount: 50000, to_account_id: id(2), note: 'mise de fonds' }),
  tx({ kind: 'transfer', amount: 10000, account_id: id(2), to_account_id: id(1) }),
  tx({ amount: 888888, deleted_at: '2026-03-11' }),
];
const all = periodRange('all', '2026-03-15');

describe('calculs', () => {
  it('soldes', () => { expect(balance(d, id(1))).toBe(100000 + 200000 - 30000 - 50000 + 10000); expect(balance(d, id(2))).toBe(20000 + 50000 - 10000); });
  it('un transfert ne change pas le total', () => expect(total(d)).toBe(120000 + 200000 - 30000 - 0));
  it('les transferts ne sont ni revenus ni dépenses, et se classent investi / pris', () => { const f = flows(d, all); expect(f.income).toBe(200000); expect(f.expense).toBe(30000); expect(f.invested).toBe(50000); expect(f.taken).toBe(10000); });
  it('suppression douce exclue, archivé exclu des totaux', () => {
    expect(balance(d, id(1))).not.toBe(balance(d, id(1)) - 888888);
    const e = { ...d, accounts: [d.accounts[0], { ...d.accounts[1], archived: true }] };
    expect(total(e)).toBe(balance(d, id(1)));
  });
  it('répartition et série mensuelle', () => { expect(breakdown(d, all, 'all', 'expense')[0]).toEqual({ name: 'Alimentation', value: 30000 }); expect(monthly(d, 'all', '2026-03-15', 3).at(-1)!.total).toBe(total(d)); });
  it('alertes', () => {
    const neg = { ...d, accounts: [acc(1, 'wave', 'personal', -5)], transactions: [] };
    expect(alerts(neg, '2026-03-15').some((a) => a.level === 'danger')).toBe(true);
    expect(alerts({ ...neg, accounts: [acc(1, 'wave', 'personal', 500)] }, '2026-03-15', 1000)[0].text).toMatch(/faible/);
  });
});
describe('filtres, périodes, formulaires', () => {
  it('semaine commençant lundi et période précédente', () => {
    expect(periodRange('week', '2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(previousRange('month', periodRange('month', '2026-03-15'))).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
  it('combine les filtres', () => {
    const live = d.transactions.filter((t) => !t.deleted_at);
    expect(applyFilters(d, live, { ...defaultFilters, kind: 'expense', q: 'hack' }, '2026-03-15')).toHaveLength(1);
    expect(applyFilters(d, live, { ...defaultFilters, account: id(2) }, '2026-03-15')).toHaveLength(2);
  });
  it('validation des opérations', () => {
    const s = transactionForm(d, 'transfer').schema;
    const base = { amount: '1000', date: '2026-03-10', account_id: id(1), to_account_id: id(2) };
    expect(s.safeParse(base).success).toBe(true);
    expect(s.safeParse({ ...base, to_account_id: id(1) }).success).toBe(false);
    expect(s.safeParse({ ...base, amount: '10.5' }).success).toBe(false);
    expect(s.safeParse({ ...base, amount: '-5' }).success).toBe(false);
    expect(s.safeParse({ ...base, date: '2999-01-01' }).success).toBe(false);
  });
});
describe('exports, restauration, routes', () => {
  const report = { title: 'Test', period: 'Tout', currency: 'FCFA', summary: [['Revenus', 200000]] as [string, number][], transactions: d.transactions, chart: [{ name: 'Alimentation', value: 30000 }] };
  it('CSV protégé contre les formules', () => expect(toCsv(d, d.transactions)).toContain("'=HACK()"));
  it('Excel', async () => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await toXlsx(d, report)); expect(wb.worksheets.map((w) => w.name)).toEqual(['Résumé', 'Opérations', 'Comptes']); });
  it('PDF', async () => expect(new TextDecoder().decode((await toPdf(d, report)).slice(0, 5))).toBe('%PDF-'));
  it('sauvegarde intègre, altérée refusée', async () => {
    const b = await makeBackup(d);
    expect((await readBackup(b)).transactions).toHaveLength(d.transactions.length);
    await expect(readBackup(b.replace('200000', '900000'))).rejects.toThrow(/Intégrité/);
  });
  it('seules les pages d’authentification sont publiques', () => { expect(isPublicPath('/login')).toBe(true); expect(isPublicPath('/dashboard')).toBe(false); });
});
