import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';

export const dynamic = 'force-dynamic';

// Helper function to get authenticated Google Sheets client
const getSheetsClient = () => {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not found in environment variables.");
  }
  
  try {
    const serviceAccountKey = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
    if (!serviceAccountKey.client_email || !serviceAccountKey.private_key) {
      throw new Error("Service account key missing required fields");
    }
    
    let privateKey: string = serviceAccountKey.private_key;
    if (privateKey && !privateKey.includes('\n')) {
      privateKey = privateKey.replace(/\\n/g, '\n');
    }
    
    const jwt = new google.auth.JWT({
      email: serviceAccountKey.client_email,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    
    return google.sheets({ version: 'v4', auth: jwt });
  } catch (error) {
    console.error("Failed to create Google Sheets client:", error);
    throw error;
  }
};

// Helper function to format date for Google Sheets (MM/DD/YYYY)
const formatDateForSheets = (dateStr: string | null): string => {
  if (!dateStr) return 'TBD';
  
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return 'TBD';
    
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const year = date.getFullYear();
    
    return `${month}/${day}/${year}`;
  } catch (error) {
    return 'TBD';
  }
};

// PUT /api/schedule/[team]/[rowId] - Update a specific schedule record
export async function PUT(
  req: NextRequest,
  { params }: { params: { team: string; rowId: string } }
) {
  const teamName = params.team;
  const rowId = params.rowId;
  const url = new URL(req.url);
  url.pathname = `/api/schedule/${teamName}/${rowId}`;
  
  return NextResponse.redirect(url, 301);
}

// PUT /api/schedule/[team]/[rowId]/route - Update a specific schedule record
export async function PUTRoute(
  req: NextRequest,
  { params }: { params: { team: string; rowId: string } }
) {
  try {
    const { team, rowId } = params;
    
    if (!team || !rowId) {
      return NextResponse.json({ 
        error: 'Team and rowId parameters are required' 
      }, { status: 400 });
    }

    const body = await req.json();
    const {
      date,
      time,
      opponent,
      location,
      distance,
      checkIn,
      checkInTime,
      checkOut,
      checkOutTime,
      needsTransportation
    } = body;

    // Convert rowId to actual Google Sheets row number
    const rowNumber = parseInt(rowId);
    if (isNaN(rowNumber) || rowNumber < 2) {
      return NextResponse.json({ 
        error: 'Invalid rowId. Must be a number >= 2 (accounting for header row)' 
      }, { status: 400 });
    }

    // Prepare the data in the correct column order for Google Sheets
    // Expected columns: Date, Time, Opponent, Location, Distance from MACU, 
    // Checkout Date, Checkout Time, Checkin Date, Checkin Time, E Transportation
    const rowData = [
      formatDateForSheets(date),                    // Date
      time || 'TBD',                               // Time
      opponent || '',                              // Opponent
      location || '',                              // Location
      distance ? distance.toString() : '0',       // Distance from MACU
      formatDateForSheets(checkIn),                // Checkout Date
      checkInTime || 'TBD',                        // Checkout Time
      formatDateForSheets(checkOut),               // Checkin Date
      checkOutTime || 'TBD',                       // Checkin Time
      needsTransportation || 'Not Required'       // E Transportation
    ];

    // Update the specific row in Google Sheets
    const sheets = getSheetsClient();
    const range = `${team}!A${rowNumber}:J${rowNumber}`; // A to J covers all 10 columns
    
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID,
      range: range,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [rowData]
      }
    });

    return NextResponse.json({ 
      success: true,
      message: `Successfully updated row ${rowNumber} in ${team} sheet`,
      updatedData: {
        team,
        rowId: rowNumber,
        data: rowData
      }
    }, { status: 200 });

  } catch (error: any) {
    console.error(`PUT /api/schedule/${params?.team}/${params?.rowId} failed:`, error?.message || error);
    return NextResponse.json({ 
      error: 'Failed to update schedule record',
      details: error?.message 
    }, { status: 500 });
  }
}

// DELETE /api/schedule/[team]/[rowId] - Delete a specific schedule record
export async function DELETE(
  req: NextRequest,
  { params }: { params: { team: string; rowId: string } }
) {
  try {
    const { team, rowId } = params;
    
    if (!team || !rowId) {
      return NextResponse.json({ 
        error: 'Team and rowId parameters are required' 
      }, { status: 400 });
    }

    const rowNumber = parseInt(rowId);
    if (isNaN(rowNumber) || rowNumber < 2) {
      return NextResponse.json({ 
        error: 'Invalid rowId. Must be a number >= 2 (accounting for header row)' 
      }, { status: 400 });
    }

    // Clear the specific row in Google Sheets
    const sheets = getSheetsClient();
    const range = `${team}!A${rowNumber}:J${rowNumber}`;
    
    await sheets.spreadsheets.values.clear({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID,
      range: range
    });

    return NextResponse.json({ 
      success: true,
      message: `Successfully deleted row ${rowNumber} in ${team} sheet`
    }, { status: 200 });

  } catch (error: any) {
    console.error(`DELETE /api/schedule/${params?.team}/${params?.rowId} failed:`, error?.message || error);
    return NextResponse.json({ 
      error: 'Failed to delete schedule record',
      details: error?.message 
    }, { status: 500 });
  }
}
