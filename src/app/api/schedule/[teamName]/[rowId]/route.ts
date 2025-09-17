import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';

export const dynamic = 'force-dynamic';

// Helper function to get Google Sheets client
const getSheetsClient = () => {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not found in environment variables.");
  }
  
  try {
    const serviceAccountKey = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
    let privateKey: string = serviceAccountKey.private_key;
    if (privateKey && !privateKey.includes('\n')) {
      privateKey = privateKey.replace(/\\n/g, '\n');
    }
    
    const scopes = ['https://www.googleapis.com/auth/spreadsheets'];
    const jwt = new google.auth.JWT({
      email: serviceAccountKey.client_email,
      key: privateKey,
      scopes,
    });
    
    return google.sheets({ version: 'v4', auth: jwt });
  } catch (e) {
    console.error("Failed to create Google Sheets client:", e);
    throw new Error("Invalid Google service account key format.");
  }
};

// PUT /api/schedule/[teamName]/[rowId] - Update specific row in team schedule
export async function PUT(
  req: NextRequest, 
  { params }: { params: { teamName: string; rowId: string } }
) {
  try {
    const teamName = decodeURIComponent(params.teamName);
    const rowId = parseInt(params.rowId);
    
    if (!process.env.GOOGLE_SHEETS_ID) {
      return NextResponse.json({ error: 'Google Sheets ID not configured' }, { status: 500 });
    }

    if (isNaN(rowId) || rowId < 2) {
      return NextResponse.json({ 
        error: 'Invalid row ID. Must be a number >= 2 (row 1 is headers)' 
      }, { status: 400 });
    }

    const updateData = await req.json();
    console.log(`🔄 Updating ${teamName} row ${rowId} with:`, updateData);

    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEETS_ID;

    // First, get the current headers to know column positions
    const headersResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${teamName}!1:1`,
      valueRenderOption: 'FORMATTED_VALUE'
    });

    const headers = headersResponse.data.values?.[0] || [];
    console.log('📝 Sheet headers:', headers);

    // Create the update row array based on headers
    const updateRow: string[] = [];
    
    headers.forEach((header, index) => {
      const cleanHeader = String(header).trim();
      let cellValue = '';
      
      // Map update data to correct column positions using UI column names
      switch (cleanHeader) {
        case 'Date':
          cellValue = updateData['Date'] || '';
          break;
        case 'Time':
          cellValue = updateData['Time'] || '';
          break;
        case 'Opponent':
          cellValue = updateData['Opponent/Meet'] || '';
          break;
        case 'Location':
          cellValue = updateData['Location'] || '';
          break;
        case 'Distance from MACU':
          cellValue = updateData['Distance'] || '';
          break;
        case 'Checkout Date':
        case 'Checkout Date (Start of Rental)':
          cellValue = updateData['Checkout Date'] || '';
          break;
        case 'Checkout Time':
        case 'Checkout Time (Start of Rental)':
          cellValue = updateData['Checkout Time'] || '';
          break;
        case 'Checkin Date':
        case 'Checkin Date (End of Rental)':
          cellValue = updateData['Checkin Date'] || '';
          break;
        case 'Checkin Time':
        case 'Checkin Time (End of Rental)':
          cellValue = updateData['Checkin Time'] || '';
          break;
        case 'Transportation':
        case 'E Transportation':
          cellValue = updateData['Transportation'] || '';
          break;
        default:
          // Handle any additional columns
          cellValue = updateData[cleanHeader] || '';
      }
      
      updateRow[index] = String(cellValue).trim();
    });

    console.log('📤 Update row data:', updateRow);

    // Update the specific row
    const range = `${teamName}!${rowId}:${rowId}`;
    const updateResponse = await sheets.spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: 'USER_ENTERED', // Allows Google Sheets to interpret the data naturally
      requestBody: {
        values: [updateRow]
      }
    });

    console.log(`✅ Successfully updated ${teamName} row ${rowId}`);

    // Fetch the updated row to return current state
    const updatedRowResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
      valueRenderOption: 'FORMATTED_VALUE',
      dateTimeRenderOption: 'FORMATTED_STRING'
    });

    const updatedRowData = updatedRowResponse.data.values?.[0] || [];
    
    // Process the updated row back to our UI format
    const processedUpdate: any = {
      id: `${teamName}-${rowId - 1}`,
      rowId: rowId,
      team: teamName,
    };

    headers.forEach((header, colIndex) => {
      const cellValue = updatedRowData[colIndex] || '';
      const cleanHeader = String(header).trim();
      
      // Map back to UI column names
      switch (cleanHeader) {
        case 'Date':
          processedUpdate['Date'] = String(cellValue).trim();
          break;
        case 'Time':
          processedUpdate['Time'] = String(cellValue).trim();
          break;
        case 'Opponent':
          processedUpdate['Opponent/Meet'] = String(cellValue).trim();
          break;
        case 'Location':
          processedUpdate['Location'] = String(cellValue).trim();
          break;
        case 'Distance from MACU':
          processedUpdate['Distance'] = String(cellValue).trim();
          processedUpdate['DistanceNumeric'] = parseFloat(cellValue) || 0;
          break;
        case 'Checkout Date':
        case 'Checkout Date (Start of Rental)':
          processedUpdate['Checkout Date'] = String(cellValue).trim();
          break;
        case 'Checkout Time':
        case 'Checkout Time (Start of Rental)':
          processedUpdate['Checkout Time'] = String(cellValue).trim();
          break;
        case 'Checkin Date':
        case 'Checkin Date (End of Rental)':
          processedUpdate['Checkin Date'] = String(cellValue).trim();
          break;
        case 'Checkin Time':
        case 'Checkin Time (End of Rental)':
          processedUpdate['Checkin Time'] = String(cellValue).trim();
          break;
        case 'Transportation':
        case 'E Transportation':
          processedUpdate['Transportation'] = String(cellValue).trim();
          break;
        default:
          processedUpdate[cleanHeader] = String(cellValue).trim();
      }
    });

    return NextResponse.json({
      success: true,
      data: processedUpdate,
      meta: {
        team: teamName,
        rowId: rowId,
        updatedCells: updateResponse.data.updatedCells || 0,
        updatedAt: new Date().toISOString()
      }
    });

  } catch (error: any) {
    console.error(`❌ Error updating ${params.teamName} row ${params.rowId}:`, error);
    
    let errorMessage = 'Failed to update schedule data';
    if (error.code === 403) {
      errorMessage = 'Permission denied. Check Google Sheets sharing settings.';
    } else if (error.code === 404) {
      errorMessage = `Team sheet "${params.teamName}" not found.`;
    } else if (error.code === 401) {
      errorMessage = 'Authentication failed. Check service account credentials.';
    } else if (error.message) {
      errorMessage = error.message;
    }

    return NextResponse.json({
      success: false,
      error: errorMessage,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }, { status: 500 });
  }
}
