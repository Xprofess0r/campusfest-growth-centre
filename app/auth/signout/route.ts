import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
export async function POST(req: NextRequest) { const sb = await serverClient(); await sb.auth.signOut(); return NextResponse.redirect(new URL('/login', req.url), { status: 303 }); }
