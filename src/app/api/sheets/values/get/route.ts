import { NextRequest, NextResponse } from 'next/server';
import { getData } from '@/lib/google-sheet-utils';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { sheetName } = await req.json();
    if (!sheetName || typeof sheetName !== 'string') {
      return NextResponse.json({ error: 'sheetName must be provided' }, { status: 400 });
    }
    const data = await getData(sheetName);
    return NextResponse.json({ data }, { status: 200 });
  } catch (err: any) {
    console.error('POST /api/sheets/values/get failed:', err?.message || err);
    return NextResponse.json({ error: 'Failed to get sheet data' }, { status: 500 });
  }
}
