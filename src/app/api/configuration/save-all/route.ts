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

// Helper function to convert object array to 2D array for Google Sheets
const convertToSheetData = (data: any[]): any[][] => {
  if (!data || data.length === 0) return [[]];
  const headers = Object.keys(data[0]);
  const rows = data.map(item => headers.map(header => item[header] ?? ""));
  return [headers, ...rows];
};

// POST /api/configuration/save-all - Save all configuration sections
export async function POST(req: NextRequest) {
  try {
    const { teamRules, fleetConfig, rentalCosts } = await req.json();
    
    if (!process.env.GOOGLE_SHEETS_ID) {
      return NextResponse.json({ error: 'Google Sheets ID not configured' }, { status: 500 });
    }

    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEETS_ID;
    
    // Prepare batch update requests
    const batchUpdateRequests: any[] = [];

    // 1. Team Transportation Rules → Configuration tab
    if (teamRules && Array.isArray(teamRules) && teamRules.length > 0) {
      const teamRulesData = teamRules.map(rule => ({
        'Team Name': rule.name || '',
        'Vans Required': rule.vansRequired || 0,
        'Bus Eligibility Status': rule.busEligibilityStatus || 'Bus Eligible',
        'Priority': rule.priority || 1,
      }));
      
      const teamRulesSheetData = convertToSheetData(teamRulesData);
      batchUpdateRequests.push({
        range: 'Configuration',
        majorDimension: 'ROWS',
        values: teamRulesSheetData,
      });
    }

    // 2. Fleet Configuration → MACU_Configuration tab
    if (fleetConfig && Array.isArray(fleetConfig) && fleetConfig.length > 0) {
      const fleetConfigData = fleetConfig.map(config => ({
        'Vehicle Type': config.type || config.vehicleType || '',
        'Number Of Vehicles Owned': config.count || config.numberOfVehicles || 0,
      }));
      
      const fleetConfigSheetData = convertToSheetData(fleetConfigData);
      batchUpdateRequests.push({
        range: 'MACU_Configuration',
        majorDimension: 'ROWS',
        values: fleetConfigSheetData,
      });
    }

    // 3. Rental & Vehicle Costs → Pricing_Sheet tab
    if (rentalCosts && Array.isArray(rentalCosts) && rentalCosts.length > 0) {
      const rentalCostsData = rentalCosts.map(cost => ({
        'Service Name': cost.name || cost.serviceName || '',
        'Service Charge': cost.rate || cost.serviceCharge || 0,
      }));
      
      const rentalCostsSheetData = convertToSheetData(rentalCostsData);
      batchUpdateRequests.push({
        range: 'Pricing_Sheet',
        majorDimension: 'ROWS',
        values: rentalCostsSheetData,
      });
    }

    // Execute batch update if there are requests
    if (batchUpdateRequests.length > 0) {
      console.log(`Executing batch update with ${batchUpdateRequests.length} requests`);
      
      const batchUpdateResponse = await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: 'USER_ENTERED',
          data: batchUpdateRequests,
        },
      });

      console.log('Batch update completed successfully');
      
      return NextResponse.json({
        success: true,
        message: 'All configuration sections saved successfully',
        updatedRanges: batchUpdateResponse.data.updatedRanges || [],
        totalUpdatedCells: batchUpdateResponse.data.totalUpdatedCells || 0,
        sectionsUpdated: {
          teamRules: teamRules?.length || 0,
          fleetConfig: fleetConfig?.length || 0,
          rentalCosts: rentalCosts?.length || 0,
        }
      }, { status: 200 });
    } else {
      return NextResponse.json({
        success: false,
        message: 'No data provided to save',
      }, { status: 400 });
    }

  } catch (error: any) {
    console.error('POST /api/configuration/save-all failed:', error);
    
    // Provide more specific error messages
    let errorMessage = 'Failed to save configuration';
    if (error.code === 403) {
      errorMessage = 'Permission denied. Check Google Sheets sharing settings.';
    } else if (error.code === 404) {
      errorMessage = 'Google Sheet not found. Check GOOGLE_SHEETS_ID.';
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
