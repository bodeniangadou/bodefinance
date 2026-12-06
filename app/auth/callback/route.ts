import { NextResponse, type NextRequest } from 'next/server';
import { isConfigured } from '@/lib/supabase/config';
import { supabaseServer } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  if (!isConfigured) return NextResponse.redirect(new URL('/login?erreur=acces', request.url));
  const code = request.nextUrl.searchParams.get('code');
  if (code) {
    try {
      const supabase = await supabaseServer();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      // destination fixe : pas de redirection ouverte
      if (!error) return NextResponse.redirect(new URL('/reset-password', request.url));
    } catch { /* réponse générique ci-dessous */ }
  }
  return NextResponse.redirect(new URL('/login?erreur=lien', request.url));
}
