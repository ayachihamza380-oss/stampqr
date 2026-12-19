import { NextResponse } from 'next/server';
import { session } from '@/lib/auth';
import { cardData, googleReady, googleSaveUrl } from '@/lib/wallet';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await session();
  if (u?.role !== 'customer' || !googleReady()) return new NextResponse(null, { status: 404 });
  const d = await cardData(Number((await params).id), u.id);
  if (!d) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(await googleSaveUrl(d));
}
