import { NextResponse } from 'next/server';
import { session } from '@/lib/auth';
import { appleBuffer, appleReady, cardData } from '@/lib/wallet';
export const runtime = 'nodejs';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await session();
  if (u?.role !== 'customer' || !appleReady()) return new NextResponse(null, { status: 404 });
  const d = await cardData(Number((await params).id), u.id);
  if (!d) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(await appleBuffer(d)), { headers: { 'content-type': 'application/vnd.apple.pkpass', 'content-disposition': 'attachment; filename="stampqr.pkpass"' } });
}
