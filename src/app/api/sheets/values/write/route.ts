import { NextRequest, NextResponse } from 'next/server';
import { writeData } from '@/lib/google-sheet-utils';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { sheetName, rows } = await req.json();
    if (!sheetName || typeof sheetName !== 'string') {
      return NextResponse.json({ error: 'sheetName must be provided' }, { status: 400 });
    }
    if (!Array.isArray(rows)) {
      return NextResponse.json({ error: 'rows must be an array' }, { status: 400 });
    }
    await writeData(sheetName, rows);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    console.error('POST /api/sheets/values/write failed:', err?.message || err);
    return NextResponse.json({ error: 'Failed to write sheet data' }, { status: 500 });
  }
}
