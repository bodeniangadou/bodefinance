'use client';
import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Button, Card, Empty, EntityForm, Grid, Modal, PageHeader, Stat, useDraft } from '../ui';
import { Series } from '../charts';
import { TransactionList, useTransactionEditor } from '../transactions';
import { useStore } from '@/lib/store';
import { balance, effect, live, monthly, total, typeLabel } from '@/lib/finance';
import { accountForm } from '@/lib/forms';
import { POLES, type Account } from '@/lib/types';
import { iso, money } from '@/lib/format';

export function Accounts() {
  const { data, save, now, prefs } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const { draft, open, close } = useDraft<Account>();
  const editor = useTransactionEditor();
  const editing = !!draft && data.accounts.some((a) => a.id === draft.id);
  const m = (v: number) => money(v, prefs.currency);
  const form = draft && <Modal title={editing ? 'Modifier le compte' : 'Nouveau compte'} onClose={close}><EntityForm def={accountForm(editing)} initial={draft} onSubmit={async (v) => { if (await save('accounts', { ...draft, ...v })) close(); }} /></Modal>;
  const list = [...data.accounts].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
  const acc = data.accounts.find((a) => a.id === openId);

  if (acc) {
    const tx = live(data).filter((t) => t.account_id === acc.id || t.to_account_id === acc.id);
    const inflow = tx.reduce((s, t) => s + Math.max(0, effect(t, acc.id)), 0), outflow = tx.reduce((s, t) => s - Math.min(0, effect(t, acc.id)), 0);
    const history = monthly(data, 'all', now, 12).map(({ month }) => { const [y, mo] = month.split('-').map(Number); return { month, solde: balance(data, acc.id, iso(new Date(y, mo, 0))) }; });
    return (<>
      <Button variant="ghost" onClick={() => setOpenId(null)}>← Tous les comptes</Button>
      <PageHeader title={acc.name} sub={`${typeLabel(acc.type)} · ${POLES[acc.pole]}${acc.archived ? ' · Archivé' : ''}`}>
        <Button variant="outline" onClick={() => open(acc)}><Pencil size={16} />Modifier</Button>
      </PageHeader>
      <Grid><Stat hero big label="Solde actuel" value={balance(data, acc.id)} /><Stat label="Solde de départ" value={acc.initial_balance} /><Stat label="Total entré" value={inflow} /><Stat label="Total sorti" value={outflow} /></Grid>
      <Card title="Évolution du solde"><Series area data={history} series={[{ key: 'solde', label: 'Solde' }]} /></Card>
      <TransactionList accountId={acc.id} storageKey={`account-${acc.id}`} title="Opérations de ce compte" />
      {form}{editor.modal}
    </>);
  }
  return (<>
    <PageHeader title="Comptes" sub="Là où se trouve votre argent"><Button onClick={() => open()}><Plus size={16} />Ajouter un compte</Button></PageHeader>
    <Grid><Stat hero label="Total" value={total(data)} /><Stat label="Personnel" value={total(data, 'personal')} /><Stat label="Business" value={total(data, 'business')} /></Grid>
    {!list.length ? <Card><Empty text="Aucun compte. Ajoutez Espèces, Wave, Orange Money, votre banque… avec le montant que vous avez dedans." /></Card> : (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <Card key={a.id} className={a.archived ? 'opacity-60' : ''}>
            <div className="flex items-start justify-between gap-2">
              <button type="button" onClick={() => setOpenId(a.id)} className="min-w-0 text-left">
                <p className="truncate font-semibold">{a.name}</p>
                <p className="text-xs text-stone-500">{typeLabel(a.type)} · {POLES[a.pole]}{a.archived && ' · Archivé'}</p>
                <p className="num mt-2 text-2xl font-bold">{m(balance(data, a.id))}</p>
              </button>
              <Button variant="ghost" aria-label="Modifier" onClick={() => open(a)}><Pencil size={16} /></Button>
            </div>
          </Card>
        ))}
      </div>
    )}
    {form}
  </>);
}
