'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as I from 'lucide-react';
import { StoreProvider, useStore } from '@/lib/store';
import { isConfigured } from '@/lib/supabase/config';
import { supabaseBrowser } from '@/lib/supabase/client';
import { AlertsBell, Button, cx } from './ui';

const NAV: [string, string, I.LucideIcon][] = [['/dashboard', 'Accueil', I.LayoutDashboard], ['/operations', 'Opérations', I.ArrowLeftRight], ['/accounts', 'Comptes', I.Wallet], ['/settings', 'Paramètres', I.Settings]];

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { ready, error, toast, reload, prefs, email } = useStore();
  const who = prefs.name || email.split('@')[0] || 'Mon profil';
  const logout = async () => { await supabaseBrowser().auth.signOut(); location.assign('/login'); };
  const brand = <p className="flex items-center gap-2 font-bold tracking-wide"><img src="/icons/icon-192.png" alt="" width={32} height={32} className="rounded-lg" />MY FINANCE</p>;
  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="p-4">{brand}</div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.map(([href, label, Icon]) => <Link key={href} href={href} className={cx('flex items-center gap-3 rounded-xl px-3 py-3 text-sm', path === href ? 'bg-yellow-300 font-semibold text-stone-900' : 'text-stone-600 hover:bg-yellow-50')}><Icon size={19} />{label}</Link>)}
          {isConfigured && <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-stone-600 hover:bg-yellow-50"><I.LogOut size={19} />Déconnexion</button>}
        </nav>
        <div className="flex items-center gap-3 border-t border-stone-200 p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-yellow-400 font-bold uppercase">{who.charAt(0)}</span>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{who}</span><span className="block truncate text-xs text-stone-500">{email || 'Mode local'}</span></span>
        </div>
      </aside>
      {!isConfigured && <p className="bg-yellow-100 px-4 py-2 text-center text-xs text-yellow-900">Mode local, sans base de données : vos saisies restent dans ce navigateur, sans mot de passe.</p>}
      <main className="mx-auto max-w-6xl space-y-4 p-4 pb-28 lg:p-6">
        <div className="flex items-center justify-between"><span className="lg:hidden">{brand}</span><span className="ml-auto"><AlertsBell /></span></div>
        <div id="form-slot" className="empty:hidden" />
        {error ? <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800"><p>Chargement impossible : {error}</p><Button variant="outline" className="mt-2" onClick={reload}>Réessayer</Button></div>
          : !ready ? <div className="animate-pulse space-y-3" aria-label="Chargement"><div className="h-8 w-48 rounded bg-yellow-100" /><div className="h-28 rounded-2xl bg-yellow-100" /><div className="h-64 rounded-2xl bg-yellow-100" /></div> : children}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map(([href, label, Icon]) => <Link key={href} href={href} className={cx('flex flex-col items-center gap-1 py-2 text-[11px]', path === href ? 'font-semibold text-stone-900' : 'text-stone-500')}><span className={cx('rounded-full px-4 py-1', path === href && 'bg-yellow-300')}><Icon size={20} /></span>{label}</Link>)}
      </nav>
      {toast && <p role="status" className="fixed right-4 top-4 z-50 rounded-xl bg-stone-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</p>}
    </div>
  );
}
export const Shell = ({ children }: { children: React.ReactNode }) => <StoreProvider><Frame>{children}</Frame></StoreProvider>;
