import { redirect } from 'next/navigation';
import { Shell } from '@/components/shell';
import { isConfigured } from '@/lib/supabase/config';
import { supabaseServer } from '@/lib/supabase/server';

function AccessDenied() {
  return <p className="p-8 text-center">Vous ne pouvez pas accéder à l’application. Vérifiez votre connexion ou contactez l’administrateur.</p>;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured) return <AccessDenied />;
  let authenticated = false;
  let authorized = false;
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.getUser();
    if (!error && data.user) {
      authenticated = true;
      const { data: owner, error: ownerError } = await sb.rpc('is_owner');
      authorized = !ownerError && owner === true;
    }
  } catch {
    return <AccessDenied />;
  }
  if (!authenticated) redirect('/login');
  if (!authorized) return <AccessDenied />;
  return <Shell>{children}</Shell>;
}
