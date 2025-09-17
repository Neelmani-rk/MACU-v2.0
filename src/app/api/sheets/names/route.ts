import { NextResponse } from 'next/server';
import { getSheetNames } from '@/lib/google-sheet-utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const names = await getSheetNames();
    if (!names) {
      return NextResponse.json({ names: [], connected: false }, { status: 200 });
    }
    return NextResponse.json({ names, connected: true }, { status: 200 });
  } catch (err: any) {
    console.error('GET /api/sheets/names failed:', err?.message || err);
    return NextResponse.json({ error: 'Failed to fetch sheet names' }, { status: 500 });
  }
}
