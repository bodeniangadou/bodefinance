'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isConfigured } from './supabase/config';
import { supabaseBrowser } from './supabase/client';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TABLES, emptyData, type Data, type TableName } from './types';
import { today } from './format';

type Row = { id: string; [k: string]: unknown };
export type Prefs = { currency: string; name: string; masked: string[]; mutedAlerts: boolean; low: number };
const defaultPrefs: Prefs = { currency: 'FCFA', name: '', masked: [], mutedAlerts: false, low: 0 };
const KEY = 'myfinance2:data', PREFS = 'myfinance2:prefs';

type Store = {
  data: Data; ready: boolean; error: string; toast: string; prefs: Prefs; now: string; email: string;
  save: (t: TableName, row: object) => Promise<boolean>;
  remove: (t: TableName, id: string) => Promise<boolean>;
  restore: (d: Data) => Promise<void>;
  setPrefs: (p: Partial<Prefs>) => void;
  saveName: (name: string) => Promise<void>;
  reload: () => Promise<void>;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;
const read = <T,>(k: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') as T; } catch { return fallback; } };

function defaultCategories() {
  const stamp = new Date().toISOString();
  return [...INCOME_CATEGORIES.map((name) => ({ name, kind: 'income' as const })), ...EXPENSE_CATEGORIES.map((name) => ({ name, kind: 'expense' as const }))]
    .map((c) => ({ ...c, id: crypto.randomUUID(), created_at: stamp, updated_at: stamp }));
}

async function loadRemote(): Promise<Data> {
  const sb = supabaseBrowser(), data = emptyData() as unknown as Record<string, Row[]>;
  await Promise.all(TABLES.map(async (t) => {
    for (let from = 0; ; from += 1000) { // PostgREST limite chaque réponse
      const { data: rows, error } = await sb.from(t).select('*').order('id').range(from, from + 999);
      if (error) throw new Error(error.message);
      data[t].push(...(rows as Row[]));
      if (rows.length < 1000) break;
    }
  }));
  return data as unknown as Data;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(emptyData);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [prefs, setP] = useState<Prefs>(defaultPrefs);
  const [account, setAccount] = useState({ email: '', name: '' });
  const notify = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3500); };

  const reload = useCallback(async () => {
    try {
      let d: Data;
      if (isConfigured) {
        d = await loadRemote();
        if (!d.categories.length) {
          const { error } = await supabaseBrowser().from('categories').upsert(defaultCategories(), { onConflict: 'name,kind', ignoreDuplicates: true });
          if (error) throw new Error("Accès refusé : vérifiez que ce compte est inscrit dans app_owner (docs/DEMARRAGE.md).");
          d = await loadRemote();
        }
      } else {
        d = { ...emptyData(), ...read<Partial<Data>>(KEY, {}) };
        if (!d.categories.length) d.categories = defaultCategories();
      }
      setData(d); setError('');
    } catch (e) { setError((e as Error).message); }
    setReady(true);
  }, []);

  useEffect(() => {
    setP({ ...defaultPrefs, ...read<Partial<Prefs>>(PREFS, {}) });
    reload();
    if (isConfigured) supabaseBrowser().auth.getUser().then(({ data }) => setAccount({ email: data.user?.email || '', name: String(data.user?.user_metadata?.full_name || '') }));
    const sync = (e: StorageEvent) => { if (e.key === KEY) reload(); };
    addEventListener('storage', sync); addEventListener('online', reload);
    return () => { removeEventListener('storage', sync); removeEventListener('online', reload); };
  }, [reload]);

  async function mutate(t: TableName, id: string, row: Row | null): Promise<boolean> {
    if (isConfigured && !navigator.onLine) { notify('Hors ligne : opération non enregistrée.'); return false; }
    try {
      if (isConfigured) {
        const q = supabaseBrowser().from(t);
        // l'identifiant est créé à l'ouverture du formulaire : un renvoi ne crée pas de doublon
        const { error } = row ? await q.upsert(row) : await q.delete().eq('id', id);
        if (error) throw new Error(error.code === '23505' ? 'Cet élément existe déjà.' : error.message);
        await reload();
      } else {
        const current = { ...emptyData(), ...read<Partial<Data>>(KEY, {}) };
        if (!current.categories.length) current.categories = data.categories;
        const list = current[t] as unknown as Row[];
        const old = list.find((x) => x.id === id);
        const stamp = new Date().toISOString();
        const full = row && { ...old, ...row, created_at: (old?.created_at as string) || stamp, updated_at: stamp };
        const next = full ? (old ? list.map((x) => (x.id === id ? full : x)) : [...list, full]) : list.filter((x) => x.id !== id);
        const merged = { ...current, [t]: next } as Data;
        localStorage.setItem(KEY, JSON.stringify(merged)); setData(merged);
      }
      notify('Enregistré ✓');
      return true;
    } catch (e) { notify((e as Error).message); return false; }
  }

  const store: Store = {
    data, ready, error, toast, now: today(), reload,
    prefs: isConfigured ? { ...prefs, name: account.name } : prefs, email: account.email,
    save: (t, row) => mutate(t, (row as Row).id, row as Row),
    remove: (t, id) => mutate(t, id, null),
    restore: async (d) => {
      if (isConfigured) {
        const { error } = await supabaseBrowser().rpc('restore_backup', { payload: d });
        if (error) throw new Error(error.message);
        await reload();
      } else { localStorage.setItem(KEY, JSON.stringify(d)); setData(d); }
    },
    setPrefs: (p) => setP((old) => { const next = { ...old, ...p }; localStorage.setItem(PREFS, JSON.stringify(next)); return next; }),
    saveName: async (name) => {
      if (!isConfigured) return store.setPrefs({ name });
      const { error } = await supabaseBrowser().auth.updateUser({ data: { full_name: name } });
      if (error) return notify('Nom non enregistré : ' + error.message);
      setAccount((a) => ({ ...a, name })); notify('Nom enregistré ✓');
    },
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
