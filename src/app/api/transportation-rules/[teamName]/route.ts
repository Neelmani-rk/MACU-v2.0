import { NextRequest, NextResponse } from 'next/server';
import { getData, writeData } from '@/lib/google-sheet-utils';

export const dynamic = 'force-dynamic';

// GET /api/transportation-rules/[teamName] - Get specific team rule
export async function GET(req: NextRequest, { params }: { params: { teamName: string } }) {
  try {
    const teamName = decodeURIComponent(params.teamName);
    const data = await getData('MACU_Configuration');
    
    const teamRule = data.find((row: any) => row['Team Name'] === teamName);
    
    if (!teamRule) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    const rule = {
      id: teamRule['Team Name'],
      name: teamRule['Team Name'],
      vansRequired: parseInt(teamRule['Vans Required']) || 0,
      busEligibilityStatus: teamRule['Bus Eligibility Status'] || 'Bus Eligible',
      priority: parseInt(teamRule['Priority']) || 1,
    };

    return NextResponse.json({ rule }, { status: 200 });
  } catch (error: any) {
    console.error(`GET /api/transportation-rules/${params.teamName} failed:`, error?.message || error);
    return NextResponse.json({ error: 'Failed to fetch team rule' }, { status: 500 });
  }
}

// PUT /api/transportation-rules/[teamName] - Update specific team rule
export async function PUT(req: NextRequest, { params }: { params: { teamName: string } }) {
  try {
    const teamName = decodeURIComponent(params.teamName);
    const { vansRequired, busEligibilityStatus, priority, newName } = await req.json();
    
    // Validate bus eligibility status
    const validStatuses = ['Bus Eligible', 'Bus ONLY', 'Bus + Vans'];
    if (busEligibilityStatus && !validStatuses.includes(busEligibilityStatus)) {
      return NextResponse.json({ error: 'Invalid bus eligibility status' }, { status: 400 });
    }

    // Validate priority range
    if (priority !== undefined && (priority < 1 || priority > 15)) {
      return NextResponse.json({ error: 'Priority must be between 1 and 15' }, { status: 400 });
    }

    // Get existing data
    const existingData = await getData('MACU_Configuration');
    
    // Find the team to update
    const teamIndex = existingData.findIndex((row: any) => row['Team Name'] === teamName);
    if (teamIndex === -1) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    // If renaming, check if new name already exists
    if (newName && newName !== teamName) {
      const nameExists = existingData.some((row: any) => row['Team Name'] === newName);
      if (nameExists) {
        return NextResponse.json({ error: 'Team name already exists' }, { status: 409 });
      }
    }

    // Update the team rule
    const updatedRule = {
      'Team Name': newName || teamName,
      'Vans Required': vansRequired !== undefined ? vansRequired : existingData[teamIndex]['Vans Required'],
      'Bus Eligibility Status': busEligibilityStatus || existingData[teamIndex]['Bus Eligibility Status'],
      'Priority': priority !== undefined ? priority : existingData[teamIndex]['Priority'],
    };

    existingData[teamIndex] = updatedRule;
    await writeData('MACU_Configuration', existingData);

    return NextResponse.json({ 
      message: 'Team rule updated successfully',
      rule: {
        id: updatedRule['Team Name'],
        name: updatedRule['Team Name'],
        vansRequired: parseInt(updatedRule['Vans Required']) || 0,
        busEligibilityStatus: updatedRule['Bus Eligibility Status'],
        priority: parseInt(updatedRule['Priority']) || 1,
      }
    }, { status: 200 });
  } catch (error: any) {
    console.error(`PUT /api/transportation-rules/${params.teamName} failed:`, error?.message || error);
    return NextResponse.json({ error: 'Failed to update team rule' }, { status: 500 });
  }
}

// DELETE /api/transportation-rules/[teamName] - Delete specific team rule
export async function DELETE(req: NextRequest, { params }: { params: { teamName: string } }) {
  try {
    const teamName = decodeURIComponent(params.teamName);
    
    // Get existing data
    const existingData = await getData('MACU_Configuration');
    
    // Find the team to delete
    const teamIndex = existingData.findIndex((row: any) => row['Team Name'] === teamName);
    if (teamIndex === -1) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    // Remove the team rule
    existingData.splice(teamIndex, 1);
    await writeData('MACU_Configuration', existingData);

    return NextResponse.json({ 
      message: 'Team rule deleted successfully',
      teamName
    }, { status: 200 });
  } catch (error: any) {
    console.error(`DELETE /api/transportation-rules/${params.teamName} failed:`, error?.message || error);
    return NextResponse.json({ error: 'Failed to delete team rule' }, { status: 500 });
  }
}
