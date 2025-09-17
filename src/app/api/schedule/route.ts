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

// GET /api/schedule - Fetch all schedules from all team tabs
export async function GET(req: NextRequest) {
  try {
    if (!process.env.GOOGLE_SHEETS_ID) {
      return NextResponse.json({ error: 'Google Sheets ID not configured' }, { status: 500 });
    }

    console.log('🔍 Fetching all schedule data from Google Sheets...');

    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEETS_ID;
    
    // Define all team tabs to fetch
    const teamTabs = ['VB', 'WSOC', 'R-WSOC', 'MSOC', 'R-MSOC', 'D-MSOC', 'XC-T&F', 'MBB', 'JV-MBB', 'WBB', 'R-WBB'];
    
    // Prepare batch request for all team tabs
    const ranges = teamTabs.map(team => `${team}!A:K`);
    
    console.log('📊 Batch fetching ranges:', ranges);
    
    const batchResponse = await sheets.spreadsheets.values.batchGet({
      spreadsheetId,
      ranges,
      valueRenderOption: 'FORMATTED_VALUE', // Get formatted strings as they appear in sheets
      dateTimeRenderOption: 'FORMATTED_STRING' // Preserve date/time formatting
    });

    const allEvents: any[] = [];
    let totalProcessed = 0;

    // Process each team's data
    batchResponse.data.valueRanges?.forEach((range, index) => {
      const teamName = teamTabs[index];
      const rawData = range.values;
      
      if (!rawData || rawData.length === 0) {
        console.log(`⚠️ No data found for team: ${teamName}`);
        return;
      }

      console.log(`Processing ${teamName}: ${rawData.length} rows`);
      
      // Process data while preserving original string values
      const headers = rawData[0] || [];
      const dataRows = rawData.slice(1);
      
      console.log('Headers found:', headers);
      console.log(`Number of data rows: ${dataRows.length}`);
      
      // Log first few rows for debugging
      dataRows.slice(0, 3).forEach((row, idx) => {
        const rowObj: any = {};
        headers.forEach((header, colIndex) => {
          const cellValue = row[colIndex] || '';
          const cleanHeader = String(header).trim();
          rowObj[cleanHeader] = String(cellValue).trim();
        });
        console.log(`Row ${idx + 1} data:`, rowObj);
      });

      dataRows.forEach((row, index) => {
        // Ensure row has enough columns, pad with empty strings if needed
        const paddedRow = [...row];
        while (paddedRow.length < headers.length) {
          paddedRow.push('');
        }
        
        const eventData: any = {
          id: `${teamName}-${index + 1}`,
          rowId: index + 2, // Google Sheets is 1-indexed, +1 for header row
          team: teamName,
        };
        
        // Map each column exactly as it appears in Google Sheets to UI format
        headers.forEach((header, colIndex) => {
          const cellValue = paddedRow[colIndex] || '';
          const cleanHeader = String(header).trim();
          
          // Map to UI column names as specified in requirements
          switch (cleanHeader) {
            case 'Date':
              eventData['Date'] = String(cellValue).trim();
              break;
            case 'Time':
              eventData['Time'] = String(cellValue).trim();
              break;
            case 'Opponent':
              eventData['Opponent/Meet'] = String(cellValue).trim();
              break;
            case 'Location':
              eventData['Location'] = String(cellValue).trim();
              break;
            case 'Distance from MACU':
              eventData['Distance'] = String(cellValue).trim();
              // Also provide numeric value for calculations
              eventData['DistanceNumeric'] = parseFloat(cellValue) || 0;
              break;
            case 'Checkout Date':
            case 'Checkout Date (Start of Rental)':
              eventData['Checkout Date'] = String(cellValue).trim();
              break;
            case 'Checkout Time':
            case 'Checkout Time (Start of Rental)':
              eventData['Checkout Time'] = String(cellValue).trim();
              break;
            case 'Checkin Date':
            case 'Checkin Date (End of Rental)':
              eventData['Checkin Date'] = String(cellValue).trim();
              break;
            case 'Checkin Time':
            case 'Checkin Time (End of Rental)':
              eventData['Checkin Time'] = String(cellValue).trim();
              break;
            case 'Transportation':
            case 'E Transportation':
              eventData['Transportation'] = String(cellValue).trim();
              break;
            default:
              // Store any additional columns with their original names
              eventData[cleanHeader] = String(cellValue).trim();
          }
        });
        
        allEvents.push(eventData);
        totalProcessed++;
      });
    });

    console.log(`✅ Successfully processed ${totalProcessed} total events from ${teamTabs.length} teams`);

    return NextResponse.json({
      success: true,
      data: allEvents,
      meta: {
        totalEvents: totalProcessed,
        teamsProcessed: teamTabs.length,
        teams: teamTabs,
        lastUpdated: new Date().toISOString()
      }
    });

  } catch (error: any) {
    console.error('❌ Error fetching all schedules:', error);
    
    let errorMessage = 'Failed to fetch schedule data';
    if (error.code === 403) {
      errorMessage = 'Permission denied. Check Google Sheets sharing settings.';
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

// POST /api/schedule - Add new event to specified team tab
export async function POST(req: NextRequest) {
  try {
    if (!process.env.GOOGLE_SHEETS_ID) {
      return NextResponse.json({ error: 'Google Sheets ID not configured' }, { status: 500 });
    }

    const eventData = await req.json();
    console.log('🆕 Adding new event:', eventData);

    if (!eventData.team) {
      return NextResponse.json({ 
        error: 'Team is required to add new event' 
      }, { status: 400 });
    }

    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEETS_ID;
    const teamName = eventData.team;

    // First, get the current headers to know column positions
    const headersResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${teamName}!1:1`,
      valueRenderOption: 'FORMATTED_VALUE'
    });

    const headers = headersResponse.data.values?.[0] || [];
    console.log('📝 Sheet headers:', headers);

    // Create the new row array based on headers
    const newRow: string[] = [];
    
    headers.forEach((header, index) => {
      const cleanHeader = String(header).trim();
      let cellValue = '';
      
      // Map event data to correct column positions
      switch (cleanHeader) {
        case 'Date':
          cellValue = eventData['Date'] || '';
          break;
        case 'Time':
          cellValue = eventData['Time'] || '';
          break;
        case 'Opponent':
          cellValue = eventData['Opponent/Meet'] || '';
          break;
        case 'Location':
          cellValue = eventData['Location'] || '';
          break;
        case 'Distance from MACU':
          cellValue = eventData['Distance'] || '';
          break;
        case 'Checkout Date':
        case 'Checkout Date (Start of Rental)':
          cellValue = eventData['Checkout Date'] || '';
          break;
        case 'Checkout Time':
        case 'Checkout Time (Start of Rental)':
          cellValue = eventData['Checkout Time'] || '';
          break;
        case 'Checkin Date':
        case 'Checkin Date (End of Rental)':
          cellValue = eventData['Checkin Date'] || '';
          break;
        case 'Checkin Time':
        case 'Checkin Time (End of Rental)':
          cellValue = eventData['Checkin Time'] || '';
          break;
        case 'Transportation':
        case 'E Transportation':
          cellValue = eventData['Transportation'] || '';
          break;
        default:
          // Handle any additional columns
          cellValue = eventData[cleanHeader] || '';
      }
      
      newRow[index] = String(cellValue).trim();
    });

    console.log('📤 New row data:', newRow);

    // Append the new row to the sheet
    const appendResponse = await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${teamName}!A:K`,
      valueInputOption: 'USER_ENTERED', // Allows Google Sheets to interpret the data naturally
      requestBody: {
        values: [newRow]
      }
    });

    console.log(`✅ Successfully added new event to ${teamName}`);

    // Calculate the new row ID
    const updatedRange = appendResponse.data.updates?.updatedRange;
    const newRowId = updatedRange ? parseInt(updatedRange.split('!')[1].split(':')[0].replace(/\D/g, '')) : 0;

    return NextResponse.json({
      success: true,
      data: {
        ...eventData,
        id: `${teamName}-${newRowId - 1}`,
        rowId: newRowId
      },
      meta: {
        team: teamName,
        rowId: newRowId,
        updatedCells: appendResponse.data.updates?.updatedCells || 0,
        createdAt: new Date().toISOString()
      }
    });

  } catch (error: any) {
    console.error('❌ Error adding new event:', error);
    
    let errorMessage = 'Failed to add new event';
    if (error.code === 403) {
      errorMessage = 'Permission denied. Check Google Sheets sharing settings.';
    } else if (error.code === 404) {
      errorMessage = 'Team sheet not found.';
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
