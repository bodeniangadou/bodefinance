import { createServerClient } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { SUPABASE_KEY, SUPABASE_URL, isConfigured, isPublicPath } from '@/lib/supabase/config';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const path = request.nextUrl.pathname;
  const go = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  if (!isConfigured) return isPublicPath(path) ? response : go('/login?erreur=acces');

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  let user: User | null = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) return isPublicPath(path) ? response : go('/login?erreur=acces');
    user = data.user;
  } catch {
    return isPublicPath(path) ? response : go('/login?erreur=acces');
  }
  if (!user && !isPublicPath(path)) return go('/login');
  if (user && path === '/login') return go('/dashboard');
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|icons/|sw.js|offline.html|manifest.webmanifest).*)'] };
