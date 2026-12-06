'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Empty, EntityForm, Modal, Select, cx, useDraft } from './ui';
import { useStore } from '@/lib/store';
import { applyFilters, defaultFilters, type Filters } from '@/lib/filters';
import { PERIODS } from '@/lib/periods';
import { KINDS, type Kind, type Transaction } from '@/lib/types';
import { dateFr, money } from '@/lib/format';
import { transactionForm } from '@/lib/forms';
import { download, toCsv, toPdf, toXlsx, type Report } from '@/lib/export';

export function useTransactionEditor() {
  const { data, save } = useStore();
  const { draft, open, close } = useDraft<Transaction>();
  const exists = !!draft && data.transactions.some((t) => t.id === draft.id);
  const modal = draft && (
    <Modal title={`${exists ? 'Modifier' : 'Nouveau'} · ${KINDS[draft.kind as Kind]}`} onClose={close}>
      {!data.accounts.some((a) => !a.archived) ? <p className="text-sm">Créez d'abord un compte dans la page <Link className="font-semibold underline" href="/accounts">Comptes</Link>.</p> : (
        <EntityForm def={transactionForm(data, draft.kind as Kind)} initial={draft} onSubmit={async (v) => {
          const row = { deleted_at: null, to_account_id: null, category: null, note: null, ...draft, ...v };
          if (await save('transactions', row)) close();
        }} />
      )}
    </Modal>
  );
  return { modal, create: (kind: Kind, preset?: Partial<Transaction>) => open({ ...preset, kind }), edit: (t: Transaction) => open(t) };
}

const PAGE = 25;
export function TransactionList({ accountId, title = 'Opérations', storageKey = 'all', add = ['income', 'expense', 'transfer'], limit }: { accountId?: string; title?: string; storageKey?: string; add?: Kind[]; limit?: number }) {
  const { data, save, now, prefs } = useStore();
  const [f, setF] = useState<Filters>(defaultFilters);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const editor = useTransactionEditor();
  const loaded = useRef(false);
  const key = `myfinance2:filters:${storageKey}`;
  // filtres conservés pendant la navigation
  useEffect(() => { try { const s = sessionStorage.getItem(key); if (s) setF({ ...defaultFilters, ...JSON.parse(s) }); } catch {} loaded.current = true; }, [key]);
  const set = (p: Partial<Filters>) => { const next = { ...f, ...p }; setF(next); setPage(0); if (loaded.current) try { sessionStorage.setItem(key, JSON.stringify(next)); } catch {} };

  const base = data.transactions.filter((t) => !t.deleted_at && (!accountId || t.account_id === accountId || t.to_account_id === accountId));
  const list = applyFilters(data, base, f, now);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages - 1);
  const sum = (k: Kind) => list.filter((t) => t.kind === k).reduce((s, t) => s + t.amount, 0);
  const acc = (id?: string | null) => data.accounts.find((a) => a.id === id);
  const label = (t: Transaction) => {
    const [a, b] = [acc(t.account_id), acc(t.to_account_id)];
    if (t.kind !== 'transfer') return a?.name || '—';
    const tag = a?.pole === 'personal' && b?.pole === 'business' ? 'Investi dans le business' : a?.pole === 'business' && b?.pole === 'personal' ? 'Pris du business' : '';
    return `${a?.name} → ${b?.name}${tag ? ` · ${tag}` : ''}`;
  };

  async function exportAs(fmt: 'pdf' | 'xlsx' | 'csv') {
    setBusy(true);
    try {
      const report: Report = { title, period: PERIODS[f.period], currency: prefs.currency, transactions: [...list].reverse(), summary: [['Revenus', sum('income')], ['Dépenses', sum('expense')], ['Transferts', sum('transfer')]] };
      if (fmt === 'pdf') download('my-finance-operations.pdf', await toPdf(data, report), 'application/pdf');
      else if (fmt === 'xlsx') download('my-finance-operations.xlsx', await toXlsx(data, report), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      else download('my-finance-operations.csv', toCsv(data, list), 'text/csv;charset=utf-8');
    } catch (e) { alert('Export impossible : ' + (e as Error).message); }
    setBusy(false);
  }

  const shown = limit ? list.slice(0, limit) : list.slice(current * PAGE, (current + 1) * PAGE);
  const cats = [...new Set(data.categories.map((c) => c.name))].map((n) => [n, n] as [string, string]);
  return (
    <Card title={title} action={<div className="flex flex-wrap justify-end gap-2">{add.map((k) => <Button key={k} variant={k === 'income' ? 'primary' : 'outline'} onClick={() => editor.create(k, accountId ? { account_id: accountId } : undefined)}><Plus size={16} />{KINDS[k]}</Button>)}</div>}>
      {!limit && <>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <label className="col-span-2 text-xs font-medium text-stone-500">Recherche<input className="field mt-1 text-stone-900" placeholder="Mot-clé, compte, catégorie…" value={f.q} onChange={(e) => set({ q: e.target.value })} /></label>
          <Select label="Période" value={f.period} onChange={(v) => set({ period: v as Filters['period'] })} options={Object.entries(PERIODS)} />
          <Select label="Type" value={f.kind} onChange={(v) => set({ kind: v })} options={[['', 'Tous'], ...Object.entries(KINDS)]} />
          {!accountId && <Select label="Compte" value={f.account} onChange={(v) => set({ account: v })} options={[['', 'Tous'], ...data.accounts.map((a) => [a.id, a.name] as [string, string])]} />}
          {f.period === 'custom' && (['from', 'to'] as const).map((k) => <label key={k} className="text-xs font-medium text-stone-500">{k === 'from' ? 'Du' : 'Au'}<input type="date" className="field mt-1 text-stone-900" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>)}
          {more && <>
            <Select label="Catégorie" value={f.category} onChange={(v) => set({ category: v })} options={[['', 'Toutes'], ...cats]} />
            <Select label="Trier par" value={f.sort} onChange={(v) => set({ sort: v as Filters['sort'] })} options={[['date', 'Date'], ['amount', 'Montant']]} />
            <Select label="Ordre" value={f.dir} onChange={(v) => set({ dir: v as Filters['dir'] })} options={[['desc', 'Décroissant'], ['asc', 'Croissant']]} />
          </>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Button variant="ghost" onClick={() => setMore(!more)}>{more ? 'Moins de filtres' : 'Plus de filtres'}</Button>
          <Button variant="ghost" onClick={() => set(defaultFilters)}>Réinitialiser</Button>
          <span className="ml-auto flex flex-wrap gap-1"><Button variant="outline" disabled={!list.length || busy} onClick={() => exportAs('pdf')}><Download size={15} />PDF</Button><Button variant="outline" disabled={!list.length || busy} onClick={() => exportAs('xlsx')}>Excel</Button><Button variant="outline" disabled={!list.length || busy} onClick={() => exportAs('csv')}>CSV</Button></span>
        </div>
        <p className="num mt-2 rounded-lg bg-yellow-50 px-3 py-2 text-sm">{list.length} opération(s) · Revenus <b>{money(sum('income'), prefs.currency)}</b> · Dépenses <b>{money(sum('expense'), prefs.currency)}</b> · Transferts {money(sum('transfer'), prefs.currency)}</p>
      </>}

      {!shown.length ? <Empty text="Aucune opération." /> : (
        <ul className="mt-3 divide-y divide-stone-100">
          {shown.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{t.note || t.category || KINDS[t.kind]}</p>
                <p className="text-xs text-stone-500">{dateFr(t.date)} · {KINDS[t.kind]} · {label(t)}{t.category && t.note ? ` · ${t.category}` : ''}</p>
              </div>
              <p className={cx('num font-semibold', t.kind === 'income' ? 'text-green-700' : t.kind === 'expense' ? 'text-red-600' : 'text-stone-700')}>{t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''}{money(t.amount, prefs.currency)}</p>
              {!limit && <div className="flex">
                <Button variant="ghost" aria-label="Modifier" onClick={() => editor.edit(t)}><Pencil size={16} /></Button>
                <Button variant="danger" aria-label="Supprimer" onClick={() => confirm('Supprimer cette opération ?') && save('transactions', { ...t, deleted_at: new Date().toISOString() })}><Trash2 size={16} /></Button>
              </div>}
            </li>
          ))}
        </ul>
      )}
      {!limit && pages > 1 && <div className="mt-3 flex items-center justify-center gap-3 text-sm"><Button variant="outline" disabled={!current} onClick={() => setPage(current - 1)}>Précédent</Button>Page {current + 1} / {pages}<Button variant="outline" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Suivant</Button></div>}
      {editor.modal}
    </Card>
  );
}
