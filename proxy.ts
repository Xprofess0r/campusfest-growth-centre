import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
/** Refreshes the Supabase session cookie and gates pages. API routes do their own 401 handling. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return res;   // unconfigured: pages render an explicit configuration error
  const sb = createServerClient(url, key, { cookies: { getAll: () => req.cookies.getAll(), setAll: (list) => { list.forEach(({ name, value }) => req.cookies.set(name, value)); res = NextResponse.next({ request: req }); list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)); } } });
  const { data } = await sb.auth.getUser();
  const p = req.nextUrl.pathname;
  if (!data.user && !p.startsWith('/login') && !p.startsWith('/api')) return NextResponse.redirect(new URL('/login', req.url));
  if (data.user && p.startsWith('/login')) return NextResponse.redirect(new URL('/overview', req.url));
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
