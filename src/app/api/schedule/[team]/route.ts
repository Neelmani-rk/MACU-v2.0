import { NextRequest, NextResponse } from 'next/server';

// Redirect to the correct endpoint
export async function GET(req: NextRequest, { params }: { params: { team: string } }) {
  const teamName = params.team;
  const url = new URL(req.url);
  url.pathname = `/api/schedule/${teamName}`;
  
  return NextResponse.redirect(url, 301);
}

export async function PUT(req: NextRequest, { params }: { params: { team: string } }) {
  const teamName = params.team;
  const url = new URL(req.url);
  url.pathname = `/api/schedule/${teamName}`;
  
  return NextResponse.redirect(url, 301);
}
