'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';
import { isConfigured } from '@/lib/supabase/config';

const ACCESS_MESSAGE = 'Vous ne pouvez pas accéder à l’application. Vérifiez votre connexion ou contactez l’administrateur.';

export function AuthForm({ mode, initialMessage = '' }: { mode: 'login' | 'forgot' | 'reset'; initialMessage?: string }) {
  const [msg, setMsg] = useState(initialMessage);
  const [busy, setBusy] = useState(false);
  const title = { login: 'Connexion', forgot: 'Mot de passe oublié', reset: 'Nouveau mot de passe' }[mode];

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') || ''), password = String(f.get('password') || '');
    setBusy(true); setMsg('');
    try {
      if (!isConfigured) { setMsg(ACCESS_MESSAGE); return; }
      const sb = supabaseBrowser();
      if (mode === 'login') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) setMsg('Connexion impossible. Vérifiez vos identifiants et réessayez.'); else location.assign('/dashboard');
      } else if (mode === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback` });
        setMsg(error ? 'Envoi impossible pour le moment. Réessayez plus tard.' : 'Si ce compte existe, un email de réinitialisation a été envoyé.');
      } else if (password.length < 12) setMsg('12 caractères minimum.');
      else {
        const { error } = await sb.auth.updateUser({ password });
        if (error) setMsg('Modification impossible. Vérifiez votre connexion et réessayez.'); else location.assign('/dashboard');
      }
    } catch {
      setMsg(mode === 'login' ? 'Vous ne pouvez pas accéder à l’application pour le moment. Vérifiez votre connexion et réessayez.' : 'Action impossible pour le moment. Vérifiez votre connexion et réessayez.');
    } finally { setBusy(false); }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-yellow-200 to-yellow-400 p-4">
      <div className="fade w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl">
        <img src="/icons/icon-192.png" alt="" width={56} height={56} />
        <p className="mt-3 text-sm font-bold tracking-widest text-yellow-700">MY FINANCE</p>
        <h1 className="mb-5 text-2xl font-semibold">{title}</h1>
        {!isConfigured ? <p role="alert" className="text-sm text-red-700">{ACCESS_MESSAGE}</p> : <form onSubmit={submit} className="space-y-4">
          {mode !== 'reset' && <label className="block text-sm">Email<input className="field mt-1" name="email" type="email" required autoComplete="email" /></label>}
          {mode !== 'forgot' && <label className="block text-sm">Mot de passe<input className="field mt-1" name="password" type="password" required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
          <button disabled={busy} className="w-full rounded-lg bg-yellow-400 py-2.5 font-semibold text-stone-900 hover:bg-yellow-300 disabled:opacity-50">{busy ? 'Patientez…' : 'Valider'}</button>
          {msg && <p role="alert" className="text-sm text-amber-700">{msg}</p>}
          {mode === 'login' && <Link className="block text-sm text-yellow-700 underline" href="/forgot-password">Mot de passe oublié ?</Link>}
          {mode === 'forgot' && <Link className="block text-sm text-yellow-700 underline" href="/login">Retour à la connexion</Link>}
        </form>}
        {isConfigured && initialMessage && <p role="alert" className="mt-3 text-sm text-red-700">{initialMessage}</p>}
      </div>
    </main>
  );
}
