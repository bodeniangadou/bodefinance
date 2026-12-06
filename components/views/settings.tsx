'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { Button, Card, PageHeader } from '../ui';
import { useStore } from '@/lib/store';
import { makeBackup, readBackup } from '@/lib/backup';
import { download } from '@/lib/export';
import { isConfigured } from '@/lib/supabase/config';
import { supabaseBrowser } from '@/lib/supabase/client';
import { TABLES, type Data } from '@/lib/types';

function Categories() {
  const { data, save, remove } = useStore();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'income' | 'expense'>('expense');
  const add = async () => {
    const n = name.trim();
    if (!n || data.categories.some((c) => c.kind === kind && c.name.toLowerCase() === n.toLowerCase())) return;
    if (await save('categories', { id: crypto.randomUUID(), name: n, kind })) setName('');
  };
  return (
    <Card title="Catégories">
      <div className="flex flex-wrap gap-2">
        <input aria-label="Nom de la catégorie" className="field !w-auto min-w-0 flex-1" placeholder="Nouvelle catégorie" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <select aria-label="Type de catégorie" className="field !w-auto" value={kind} onChange={(e) => setKind(e.target.value as 'income' | 'expense')}><option value="expense">Dépense</option><option value="income">Revenu</option></select>
        <Button onClick={add}>Ajouter</Button>
      </div>
      {(['income', 'expense'] as const).map((k) => (
        <div key={k} className="mt-4"><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{k === 'income' ? 'Revenus' : 'Dépenses'}</p>
          <ul className="flex flex-wrap gap-2">{data.categories.filter((c) => c.kind === k).map((c) => <li key={c.id} className="flex items-center gap-1 rounded-full border border-stone-200 bg-yellow-50 py-1 pl-3 pr-1 text-sm">{c.name}<button aria-label={`Supprimer ${c.name}`} className="rounded-full p-1 text-stone-500 hover:text-red-600" onClick={() => confirm(`Supprimer « ${c.name} » ? Les anciennes opérations gardent leur catégorie.`) && remove('categories', c.id)}><Trash2 size={14} /></button></li>)}</ul>
        </div>
      ))}
    </Card>
  );
}

function Backup() {
  const { data, restore, now } = useStore();
  const [pending, setPending] = useState<Data | null>(null);
  const [msg, setMsg] = useState('');
  return (
    <Card title="Sauvegarde et restauration">
      <Button onClick={async () => download(`my-finance-sauvegarde-${now}.json`, await makeBackup(data), 'application/json')}>Télécharger une sauvegarde</Button>
      <p className="mb-3 mt-2 text-xs text-stone-500">Faites-le régulièrement, et avant toute restauration.</p>
      <input type="file" aria-label="Fichier de sauvegarde" accept="application/json" className="field" onChange={async (e) => {
        setPending(null); setMsg('');
        const file = e.target.files?.[0]; if (!file) return;
        try { setPending(await readBackup(await file.text())); } catch (err) { setMsg((err as Error).message); }
      }} />
      {pending && <div className="mt-3 text-sm">
        <p className="font-medium text-green-700">Fichier vérifié ✓ · {TABLES.map((t) => `${t} : ${pending[t].length}`).join(' · ')}</p>
        <p className="my-2 text-yellow-900">{isConfigured ? 'Les éléments existants sont mis à jour, les autres ajoutés. Rien n’est effacé.' : 'Les données locales actuelles seront remplacées.'}</p>
        <Button onClick={async () => { if (!confirm('Confirmer la restauration ?')) return; try { await restore(pending); setMsg('Restauration terminée ✓'); setPending(null); } catch (err) { setMsg('Échec, aucune donnée modifiée : ' + (err as Error).message); } }}>Restaurer</Button>
      </div>}
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Card>
  );
}

export function Settings() {
  const { prefs, setPrefs, saveName, email } = useStore();
  return (<>
    <PageHeader title="Paramètres" />
    <Card title="Profil">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Votre nom<input className="field mt-1" maxLength={60} defaultValue={prefs.name} key={prefs.name} onBlur={(e) => e.target.value.trim() !== prefs.name && saveName(e.target.value.trim())} /></label>
        <label className="text-sm font-medium">Libellé de la devise<input className="field mt-1" maxLength={6} value={prefs.currency} onChange={(e) => setPrefs({ currency: e.target.value })} /></label>
      </div>
      <p className="mt-2 text-xs text-stone-500">{email ? `Connecté : ${email}. ` : ''}Changer le libellé ne convertit pas les montants.</p>
    </Card>
    <Card title="Alertes">
      <label className="text-sm font-medium">Prévenir quand un compte passe sous (0 = désactivé)<input type="number" min={0} className="field mt-1 max-w-xs" value={prefs.low || ''} placeholder="0" onChange={(e) => setPrefs({ low: Math.max(0, Math.floor(Number(e.target.value)) || 0) })} /></label>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-yellow-500" checked={!prefs.mutedAlerts} onChange={(e) => setPrefs({ mutedAlerts: !e.target.checked })} />Afficher les alertes sur l’accueil (la cloche reste toujours disponible)</label>
    </Card>
    <Categories />
    <Card title="Sécurité">
      {isConfigured ? <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/reset-password" className="rounded-lg bg-yellow-400 px-3 py-2 font-semibold">Changer le mot de passe</Link>
        <Button variant="outline" onClick={async () => { await supabaseBrowser().auth.signOut({ scope: 'global' }); location.assign('/login'); }}>Déconnecter tous les appareils</Button>
      </div> : <p className="text-sm">Mode local : aucune authentification, les données sont lisibles par toute personne ayant accès à ce navigateur. Configurez Supabase avant d’y mettre vos vraies finances.</p>}
    </Card>
    <Backup />
  </>);
}
