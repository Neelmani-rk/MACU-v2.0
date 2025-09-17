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

// GET /api/schedule/[teamName] - Fetch team schedule with perfect string preservation
export async function GET(req: NextRequest, { params }: { params: { teamName: string } }) {
  try {
    const teamName = decodeURIComponent(params.teamName);
    
    if (!process.env.GOOGLE_SHEETS_ID) {
      return NextResponse.json({ error: 'Google Sheets ID not configured' }, { status: 500 });
    }

    console.log(`🔍 Fetching schedule for team: ${teamName}`);

    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEETS_ID;
    
    // Use explicit range to ensure we get all columns with raw string values
    const range = `${teamName}!A:K`; // A-K covers all expected columns
    
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
      valueRenderOption: 'FORMATTED_VALUE', // Get formatted strings as they appear in sheets
      dateTimeRenderOption: 'FORMATTED_STRING' // Preserve date/time formatting
    });

    const rawData = response.data.values;
    
    if (!rawData || rawData.length === 0) {
      console.log(`⚠️ No data found for team: ${teamName}`);
      return NextResponse.json({ 
        success: true, 
        data: [], 
        message: `No data found for team ${teamName}` 
      });
    }

    console.log(`📊 Raw data fetched: ${rawData.length} rows`);
    console.log('📝 Headers:', rawData[0]);
    
    // Process data while preserving original string values
    const headers = rawData[0] || [];
    const dataRows = rawData.slice(1);
    
    const processedData = dataRows.map((row, index) => {
      // Ensure row has enough columns, pad with empty strings if needed
      const paddedRow = [...row];
      while (paddedRow.length < headers.length) {
        paddedRow.push('');
      }
      
      const rowData: any = {
        id: `${teamName}-${index + 1}`,
        rowIndex: index + 2, // Google Sheets is 1-indexed, +1 for header row
        team: teamName,
      };
      
      // Map each column exactly as it appears in Google Sheets
      headers.forEach((header, colIndex) => {
        const cellValue = paddedRow[colIndex] || '';
        const cleanHeader = String(header).trim();
        
        // Map to exact schema column names
        switch (cleanHeader) {
          case 'Date':
            rowData.date = String(cellValue).trim();
            break;
          case 'Time':
            rowData.time = String(cellValue).trim();
            break;
          case 'Opponent':
            rowData.opponent = String(cellValue).trim();
            break;
          case 'Location':
            rowData.location = String(cellValue).trim();
            break;
          case 'Distance from MACU':
            // Preserve as string but also provide numeric value
            rowData.distance = String(cellValue).trim();
            rowData.distanceNumeric = parseFloat(cellValue) || 0;
            break;
          case 'Checkout Date':
          case 'Checkout Date (Start of Rental)':
            rowData.checkoutDate = String(cellValue).trim();
            break;
          case 'Checkout Time':
          case 'Checkout Time (Start of Rental)':
            rowData.checkoutTime = String(cellValue).trim();
            break;
          case 'Checkin Date':
          case 'Checkin Date (End of Rental)':
            rowData.checkinDate = String(cellValue).trim();
            break;
          case 'Checkin Time':
          case 'Checkin Time (End of Rental)':
            rowData.checkinTime = String(cellValue).trim();
            break;
          case 'Transportation':
          case 'E Transportation':
            rowData.transportation = String(cellValue).trim();
            break;
          default:
            // Store any additional columns
            rowData[cleanHeader] = String(cellValue).trim();
        }
      });
      
      // Log first few rows for debugging
      if (index < 3) {
        console.log(`📄 Row ${index + 1} processed:`, {
          date: rowData.date,
          time: rowData.time,
          checkoutDate: rowData.checkoutDate,
          checkoutTime: rowData.checkoutTime,
          checkinDate: rowData.checkinDate,
          checkinTime: rowData.checkinTime,
          transportation: rowData.transportation
        });
      }
      
      return rowData;
    });

    console.log(`✅ Successfully processed ${processedData.length} rows for ${teamName}`);

    return NextResponse.json({
      success: true,
      data: processedData,
      meta: {
        team: teamName,
        totalRows: processedData.length,
        headers: headers,
        lastUpdated: new Date().toISOString()
      }
    });

  } catch (error: any) {
    console.error(`❌ Error fetching schedule for ${params.teamName}:`, error);
    
    let errorMessage = 'Failed to fetch schedule data';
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
