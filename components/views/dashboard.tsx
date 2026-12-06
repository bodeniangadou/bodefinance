'use client';
import { useState } from 'react';
import Link from 'next/link';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { Button, Card, Empty, Grid, PageHeader, Segmented, Select, Stat, cx } from '../ui';
import { Donut, Series } from '../charts';
import { TransactionList } from '../transactions';
import { useStore } from '@/lib/store';
import { accountsIn, alerts, balance, breakdown, flows, holdings, live, monthly, poleAccounts, total, typeLabel, variation, type PoleView } from '@/lib/finance';
import { PERIODS, periodRange, previousRange, type PeriodKey } from '@/lib/periods';
import { dateFr, money, pct } from '@/lib/format';
import { download, toPdf, toXlsx, type Report } from '@/lib/export';

export function Dashboard() {
  const { data, now, prefs } = useStore();
  const [pole, setPole] = useState<PoleView>('all');
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [busy, setBusy] = useState(false);
  const range = periodRange(period, now, custom), prevR = previousRange(period, range);
  const f = flows(data, range, pole), prev = prevR && flows(data, prevR, pole);
  const m = (v: number) => money(v, prefs.currency);
  const vs = (a: number, b?: number) => (b === undefined ? undefined : `${pct(variation(a, b))} vs période précédente`);
  const all = total(data, pole);
  const accounts = accountsIn(data, pole).map((a) => ({ a, value: balance(data, a.id) })).sort((x, y) => y.value - x.value);
  const label = { all: 'Total de tout mon argent', personal: 'Total personnel', business: 'Total business' }[pole];
  const list = alerts(data, now, prefs.low, prefs.currency);

  const run = async (fmt: 'pdf' | 'xlsx') => {
    setBusy(true);
    try {
      const ids = new Set(poleAccounts(data, pole).map((a) => a.id));
      const tx = live(data).filter((t) => t.date >= range.from && t.date <= range.to && (ids.has(t.account_id) || ids.has(t.to_account_id || ''))).sort((a, b) => a.date.localeCompare(b.date));
      const report: Report = { title: `Rapport · ${label}`, period: period === 'all' ? 'Depuis le lancement' : `${dateFr(range.from)} au ${dateFr(range.to)}`, currency: prefs.currency, transactions: tx, chart: breakdown(data, range, pole, 'expense'),
        summary: [[label, all], ['Revenus', f.income], ['Dépenses', f.expense], ['Résultat', f.net], ['Investi dans le business', f.invested], ['Pris du business', f.taken]] };
      if (fmt === 'pdf') download(`my-finance-${now}.pdf`, await toPdf(data, report), 'application/pdf');
      else download(`my-finance-${now}.xlsx`, await toXlsx(data, report), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch (e) { alert('Export impossible : ' + (e as Error).message); }
    setBusy(false);
  };

  return (<>
    <PageHeader title="Accueil" sub={`${prefs.name ? prefs.name + ' · ' : ''}${dateFr(now)}`}>
      <Button variant="outline" disabled={busy} onClick={() => run('pdf')}><FileText size={16} />PDF</Button>
      <Button variant="outline" disabled={busy} onClick={() => run('xlsx')}><FileSpreadsheet size={16} />Excel</Button>
    </PageHeader>
    <div className="flex flex-wrap items-end gap-3">
      <Segmented value={pole} onChange={setPole} options={[['all', 'Tout'], ['personal', 'Personnel'], ['business', 'Business']]} />
      <Select label="Période" value={period} onChange={(v) => setPeriod(v as PeriodKey)} options={Object.entries(PERIODS)} />
      {period === 'custom' && (['from', 'to'] as const).map((k) => <input key={k} aria-label={k === 'from' ? 'Du' : 'Au'} type="date" className="field !w-auto" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: e.target.value })} />)}
    </div>
    {!data.accounts.length && <Card><Empty text="Commencez par créer vos comptes (Espèces, Wave, Orange Money, banque…) avec le montant que vous avez dedans." action={<Link href="/accounts" className="rounded-lg bg-yellow-400 px-4 py-2 font-semibold">Créer un compte</Link>} /></Card>}
    <Grid>
      <Stat big hero id={`total-${pole}`} label={label} value={all} hint={holdings(data, pole).filter((h) => h.value !== 0).map((h) => `${h.name} ${m(h.value)}`).join(' · ') || 'Espèces, Mobile Money et banque réunis'} />
      {pole === 'all' && <><Stat id="personnel" label="Dans mon personnel" value={total(data, 'personal')} /><Stat id="business" label="Dans le business" value={total(data, 'business')} /></>}
      <Stat id="revenus" label="Revenus" value={f.income} hint={vs(f.income, prev?.income)} />
      <Stat id="depenses" label="Dépenses" value={f.expense} hint={vs(f.expense, prev?.expense)} />
      <Stat id="resultat" label="Résultat (revenus − dépenses)" value={f.net} />
      {pole === 'all' && <><Stat id="investi" label="Investi dans le business" value={f.invested} hint="Personnel → Business" /><Stat id="pris" label="Pris du business" value={f.taken} hint="Business → Personnel" /></>}
    </Grid>
    {!prefs.mutedAlerts && list.length > 0 && <Card title="Alertes"><ul className="space-y-2">{list.slice(0, 4).map((a, i) => <li key={i} className={cx('rounded-lg px-3 py-2 text-sm', a.level === 'danger' ? 'bg-red-50 text-red-800' : 'bg-yellow-50 text-yellow-900')}>{a.text}</li>)}</ul></Card>}
    <Card title="Mes comptes" action={<Link className="text-sm font-medium text-yellow-800 underline" href="/accounts">Gérer</Link>}>
      {!accounts.length ? <Empty text="Aucun compte." /> : <ul className="divide-y divide-stone-100">{accounts.map(({ a, value }) => <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{a.name}</span><span className="text-xs text-stone-500">{typeLabel(a.type)} · {a.pole === 'business' ? 'Business' : 'Personnel'}</span></span><span className="num font-semibold">{m(value)}</span></li>)}</ul>}
    </Card>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Revenus et dépenses (6 mois)"><Series data={monthly(data, pole, now, 6)} series={[{ key: 'income', label: 'Revenus' }, { key: 'expense', label: 'Dépenses' }]} /></Card>
      <Card title="Évolution de mon argent"><Series area data={monthly(data, pole, now, 12)} series={[{ key: 'total', label: 'Total' }]} /></Card>
      <Card title="Où est mon argent"><Donut data={accounts.map(({ a, value }) => ({ name: a.name, value }))} /></Card>
      <Card title="Dépenses par catégorie"><Donut data={breakdown(data, range, pole, 'expense')} /></Card>
      <Card title="Revenus par catégorie"><Donut data={breakdown(data, range, pole, 'income')} /></Card>
    </div>
    <TransactionList title="Dernières opérations" limit={6} add={[]} storageKey="home" />
    <p className="text-center text-sm"><Link className="font-medium text-yellow-800 underline" href="/operations">Voir toutes les opérations</Link></p>
  </>);
}
