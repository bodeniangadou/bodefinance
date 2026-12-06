'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from './supabase/client';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TABLES, emptyData, type Data, type TableName } from './types';
import { today } from './format';

type Row = { id: string; [k: string]: unknown };
export type Prefs = { currency: string; name: string; masked: string[]; mutedAlerts: boolean; low: number };
const defaultPrefs: Prefs = { currency: 'FCFA', name: '', masked: [], mutedAlerts: false, low: 0 };
const ACCESS_MESSAGE = 'Vous ne pouvez pas accéder à l’application. Vérifiez votre connexion ou contactez l’administrateur.';
const SAVE_MESSAGE = 'Impossible d’enregistrer. Vérifiez votre connexion et réessayez.';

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

function readPreferences(value: unknown): Partial<Prefs> {
  if (!value || typeof value !== 'object') return {};
  const remote = value as Record<string, unknown>;
  return {
    currency: typeof remote.currency === 'string' && remote.currency.length <= 6 ? remote.currency : defaultPrefs.currency,
    masked: Array.isArray(remote.masked) ? remote.masked.filter((id): id is string => typeof id === 'string').slice(0, 100) : [],
    mutedAlerts: remote.mutedAlerts === true,
    low: typeof remote.low === 'number' && Number.isFinite(remote.low) && remote.low > 0 ? Math.floor(remote.low) : 0,
  };
}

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
      if (error) throw error;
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
  const prefsLoaded = useRef(false);
  const notify = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(''), 3500); }, []);

  const reload = useCallback(async () => {
    try {
      let d = await loadRemote();
      if (!d.categories.length) {
        const { error } = await supabaseBrowser().from('categories').upsert(defaultCategories(), { onConflict: 'name,kind', ignoreDuplicates: true });
        if (error) throw new Error("Accès refusé : vérifiez que ce compte est inscrit dans app_owner (docs/DEMARRAGE.md).");
        d = await loadRemote();
      }
      setData(d); setError('');
    } catch { setError(ACCESS_MESSAGE); }
    setReady(true);
  }, []);

  useEffect(() => {
    let active = true;
    reload();
    supabaseBrowser().auth.getUser().then(({ data, error }) => {
      if (error || !data.user) throw new Error();
      if (!active) return;
      const name = String(data.user.user_metadata?.full_name || '');
      setAccount({ email: data.user.email || '', name });
      setP({ ...defaultPrefs, ...readPreferences(data.user.user_metadata?.preferences), name });
      prefsLoaded.current = true;
    }).catch(() => {
      if (active) { setError(ACCESS_MESSAGE); setReady(true); }
    });
    addEventListener('online', reload);
    return () => { active = false; removeEventListener('online', reload); };
  }, [reload]);

  useEffect(() => {
    if (!prefsLoaded.current) return;
    const timer = setTimeout(async () => {
      try {
        const { error } = await supabaseBrowser().auth.updateUser({ data: { preferences: {
          currency: prefs.currency, masked: prefs.masked, mutedAlerts: prefs.mutedAlerts, low: prefs.low,
        }, full_name: account.name } });
        if (error) notify('Préférences non enregistrées. Vérifiez votre connexion et réessayez.');
      } catch { notify('Préférences non enregistrées. Vérifiez votre connexion et réessayez.'); }
    }, 500);
    return () => clearTimeout(timer);
  }, [prefs, account.name, notify]);

  async function mutate(t: TableName, id: string, row: Row | null): Promise<boolean> {
    if (!navigator.onLine) { notify('Hors ligne : opération non enregistrée.'); return false; }
    try {
      const q = supabaseBrowser().from(t);
      // l'identifiant est créé à l'ouverture du formulaire : un renvoi ne crée pas de doublon
      const { error } = row ? await q.upsert(row) : await q.delete().eq('id', id);
      if (error) throw new Error(error.code === '23505' ? 'Cet élément existe déjà.' : error.code === '42501' ? ACCESS_MESSAGE : SAVE_MESSAGE);
      await reload();
      notify('Enregistré ✓');
      return true;
    } catch (error) {
      const message = error instanceof Error && ['Cet élément existe déjà.', ACCESS_MESSAGE, SAVE_MESSAGE].includes(error.message) ? error.message : SAVE_MESSAGE;
      notify(message);
      return false;
    }
  }

  const store: Store = {
    data, ready, error, toast, now: today(), reload,
    prefs: { ...prefs, name: account.name }, email: account.email,
    save: (t, row) => mutate(t, (row as Row).id, row as Row),
    remove: (t, id) => mutate(t, id, null),
    restore: async (d) => {
      try {
        const { error } = await supabaseBrowser().rpc('restore_backup', { payload: d });
        if (error) throw new Error(error.code === '42501' ? ACCESS_MESSAGE : SAVE_MESSAGE);
        await reload();
      } catch (error) {
        if (error instanceof Error && [ACCESS_MESSAGE, SAVE_MESSAGE].includes(error.message)) throw error;
        throw new Error(SAVE_MESSAGE);
      }
    },
    setPrefs: (p) => setP((old) => ({ ...old, ...p })),
    saveName: async (name) => {
      try {
        const { error } = await supabaseBrowser().auth.updateUser({ data: { full_name: name, preferences: {
          currency: prefs.currency, masked: prefs.masked, mutedAlerts: prefs.mutedAlerts, low: prefs.low,
        } } });
        if (error) return notify('Nom non enregistré. Vérifiez votre connexion et réessayez.');
        setAccount((a) => ({ ...a, name })); notify('Nom enregistré ✓');
      } catch { notify('Nom non enregistré. Vérifiez votre connexion et réessayez.'); }
    },
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
