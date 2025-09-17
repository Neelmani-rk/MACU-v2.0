import { NextRequest, NextResponse } from 'next/server';
import { batchGetData } from '@/lib/google-sheet-utils';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { ranges } = await req.json();
    if (!Array.isArray(ranges)) {
      return NextResponse.json({ error: 'ranges must be an array of sheet names' }, { status: 400 });
    }
    const data = await batchGetData(ranges);
    return NextResponse.json({ data }, { status: 200 });
  } catch (err: any) {
    console.error('POST /api/sheets/batch failed:', err?.message || err);
    return NextResponse.json({ error: 'Failed to batch fetch data' }, { status: 500 });
  }
}
