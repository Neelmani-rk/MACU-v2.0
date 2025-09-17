import { NextRequest, NextResponse } from 'next/server';
import { getData, writeData } from '@/lib/google-sheet-utils';

export const dynamic = 'force-dynamic';

// GET /api/transportation-rules - Fetch all transportation rules
export async function GET() {
  try {
    const data = await getData('MACU_Configuration');
    
    // Transform Google Sheets data to frontend format
    const rules = data.map((row: any, index: number) => ({
      id: row['Team Name'] || `team-${index}`,
      name: row['Team Name'] || '',
      vansRequired: parseInt(row['Vans Required']) || 0,
      busEligibilityStatus: row['Bus Eligibility Status'] || 'Bus Eligible',
      priority: parseInt(row['Priority']) || 1,
    }));

    return NextResponse.json({ rules }, { status: 200 });
  } catch (error: any) {
    console.error('GET /api/transportation-rules failed:', error?.message || error);
    return NextResponse.json({ error: 'Failed to fetch transportation rules' }, { status: 500 });
  }
}

// POST /api/transportation-rules - Add a new transportation rule
export async function POST(req: NextRequest) {
  try {
    const { name, vansRequired, busEligibilityStatus, priority } = await req.json();
    
    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Team name is required' }, { status: 400 });
    }

    // Validate bus eligibility status
    const validStatuses = ['Bus Eligible', 'Bus ONLY', 'Bus + Vans'];
    if (!validStatuses.includes(busEligibilityStatus)) {
      return NextResponse.json({ error: 'Invalid bus eligibility status' }, { status: 400 });
    }

    // Validate priority range
    if (priority < 1 || priority > 15) {
      return NextResponse.json({ error: 'Priority must be between 1 and 15' }, { status: 400 });
    }

    // Get existing data
    const existingData = await getData('MACU_Configuration');
    
    // Check if team already exists
    const existingTeam = existingData.find((row: any) => row['Team Name'] === name);
    if (existingTeam) {
      return NextResponse.json({ error: 'Team already exists' }, { status: 409 });
    }

    // Add new rule
    const newRule = {
      'Team Name': name,
      'Vans Required': vansRequired || 0,
      'Bus Eligibility Status': busEligibilityStatus,
      'Priority': priority || 1,
    };

    const updatedData = [...existingData, newRule];
    await writeData('MACU_Configuration', updatedData);

    return NextResponse.json({ 
      message: 'Transportation rule added successfully',
      rule: {
        id: name,
        name,
        vansRequired: vansRequired || 0,
        busEligibilityStatus,
        priority: priority || 1,
      }
    }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/transportation-rules failed:', error?.message || error);
    return NextResponse.json({ error: 'Failed to add transportation rule' }, { status: 500 });
  }
}

// PUT /api/transportation-rules - Update existing transportation rules (batch update)
export async function PUT(req: NextRequest) {
  try {
    const { rules } = await req.json();
    
    if (!Array.isArray(rules)) {
      return NextResponse.json({ error: 'Rules must be an array' }, { status: 400 });
    }

    // Validate each rule
    for (const rule of rules) {
      if (!rule.name || typeof rule.name !== 'string') {
        return NextResponse.json({ error: 'Each rule must have a valid team name' }, { status: 400 });
      }

      const validStatuses = ['Bus Eligible', 'Bus ONLY', 'Bus + Vans'];
      if (!validStatuses.includes(rule.busEligibilityStatus)) {
        return NextResponse.json({ error: 'Invalid bus eligibility status' }, { status: 400 });
      }

      if (rule.priority < 1 || rule.priority > 15) {
        return NextResponse.json({ error: 'Priority must be between 1 and 15' }, { status: 400 });
      }
    }

    // Transform to Google Sheets format
    const sheetData = rules.map((rule: any) => ({
      'Team Name': rule.name,
      'Vans Required': rule.vansRequired || 0,
      'Bus Eligibility Status': rule.busEligibilityStatus,
      'Priority': rule.priority || 1,
    }));

    await writeData('MACU_Configuration', sheetData);

    return NextResponse.json({ 
      message: 'Transportation rules updated successfully',
      count: rules.length
    }, { status: 200 });
  } catch (error: any) {
    console.error('PUT /api/transportation-rules failed:', error?.message || error);
    return NextResponse.json({ error: 'Failed to update transportation rules' }, { status: 500 });
  }
}
