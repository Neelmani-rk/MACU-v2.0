'use server';

import { google } from 'googleapis';

// Force load environment variables at the start.
require('dotenv').config();

const getAuthClient = () => {
    if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
        throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not found in environment variables.");
    }
    try {
        const serviceAccountKey = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
        if (!serviceAccountKey.client_email || !serviceAccountKey.private_key) {
            throw new Error("Service account key missing required fields (client_email or private_key)");
        }
        // Normalize private key newlines
        let privateKey: string = serviceAccountKey.private_key;
        if (privateKey && !privateKey.includes('\n')) {
            privateKey = privateKey.replace(/\\n/g, '\n');
        }
        const scopes = ['https://www.googleapis.com/auth/spreadsheets'];
        // Use JWT client directly (no getClient())
        const jwt = new google.auth.JWT({
            email: serviceAccountKey.client_email,
            key: privateKey,
            scopes,
        });
        return jwt;
    } catch (e) {
        console.error("Failed to parse Google service account key:", e);
        throw new Error("Invalid Google service account key format.");
    }
};

const getSheetsClient = () => {
    try {
        const auth = getAuthClient();
        return google.sheets({ version: 'v4', auth });
    } catch (error) {
        console.error("Failed to create Google Sheets client:", error);
        throw error;
    }
};

const convertToSheetData = (data: any[]): any[][] => {
    if (!data || data.length === 0) return [[]];
    const headers = Object.keys(data[0]);
    const rows = data.map(item => headers.map(header => item[header] ?? ""));
    return [headers, ...rows];
};

const convertToObjectArray = (data: any[][]): any[] => {
    if (!data || data.length < 1) return [];
    const headers = data[0].map((h) => String(h).trim());
    if (data.length < 2) return [];
    const rows = data.slice(1);
    
    console.log('Headers found:', headers);
    console.log('Number of data rows:', rows.length);
    
    return rows.map((row, rowIndex) => {
        const obj: { [key: string]: any } = {};
        headers.forEach((header, index) => {
            // Ensure we capture all data, even if row is shorter than headers
            const cellValue = index < row.length ? row[index] : '';
            obj[header] = cellValue === null || cellValue === undefined ? '' : String(cellValue).trim();
        });
        
        // Debug log for first few rows to verify data integrity
        if (rowIndex < 3) {
            console.log(`Row ${rowIndex + 1} data:`, obj);
        }
        
        return obj;
    });
};

export async function getSheetNames(): Promise<string[] | null> {
    if (!process.env.GOOGLE_SHEETS_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
        console.warn('Google Sheets integration is disabled');
        console.warn(`GOOGLE_SHEETS_ID: ${process.env.GOOGLE_SHEETS_ID ? 'Present' : 'Missing'}`);
        console.warn(`GOOGLE_SERVICE_ACCOUNT_KEY: ${process.env.GOOGLE_SERVICE_ACCOUNT_KEY ? 'Present' : 'Missing'}`);
        return null;
    }
    try {
        console.log('Attempting to connect to Google Sheets...');
        console.log('Sheets ID:', process.env.GOOGLE_SHEETS_ID);
        const sheets = getSheetsClient();
        const response = await sheets.spreadsheets.get({
            spreadsheetId: process.env.GOOGLE_SHEETS_ID,
        });
        const sheetNames = response.data.sheets?.map((s) => s.properties?.title || '').filter(Boolean);
        console.log('Retrieved sheet names:', sheetNames);
        return sheetNames || null;
    } catch (error: any) {
        console.error("Detailed error information retrieving sheet names:");
        console.error("Error code:", error.code);
        console.error("Error message:", error.message);
        console.error("Full error:", error);
        if (error.code === 403) {
            console.error("Permission denied. Ensure the spreadsheet is shared with the service account (Editor).");
        } else if (error.code === 404) {
            console.error("Spreadsheet not found. Check GOOGLE_SHEETS_ID.");
        } else if (error.code === 401) {
            console.error("Authentication failed. Check your service account credentials.");
        }
        return null;
    }
}

export async function getData(sheetName: string): Promise<any[]> {
    if (!process.env.GOOGLE_SHEETS_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
        console.warn('Google Sheets integration is disabled - missing required environment variables');
        return [];
    }
    try {
        const sheets = getSheetsClient();
        
        // Use explicit range to ensure we get all columns (A:Z covers up to column 26)
        const range = `${sheetName}!A:Z`;
        console.log(`Fetching data from range: ${range}`);
        
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: process.env.GOOGLE_SHEETS_ID,
            range: range,
            valueRenderOption: 'UNFORMATTED_VALUE', // Get raw values
            dateTimeRenderOption: 'FORMATTED_STRING' // Get formatted date strings
        });
        
        const data = response.data.values;
        if (!data || data.length === 0) {
            console.log(`No data found in sheet: ${sheetName}`);
            return [];
        }
        
        console.log(`Fetched ${data.length} rows from ${sheetName}`);
        console.log('First row (headers):', data[0]);
        if (data.length > 1) {
            console.log('Second row (sample data):', data[1]);
        }
        
        return convertToObjectArray(data);
    } catch (error: any) {
        if (error.code === 400 && error.errors?.[0]?.message.includes('Unable to parse range')) {
            console.log(`Sheet "${sheetName}" not found. A new one will be created on write.`);
            return [];
        }
        console.error(`Failed to read from sheet "${sheetName}":`, error.message);
        throw new Error(`Failed to read data from ${sheetName}.`);
    }
}

export async function batchGetData(sheetNames: string[]): Promise<{ [key: string]: any[] } | null> {
    if (!process.env.GOOGLE_SHEETS_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
        console.warn('Google Sheets integration is disabled - missing required environment variables');
        return null;
    }
    if (sheetNames.length === 0) {
        return {};
    }
    try {
        const sheets = getSheetsClient();
        
        // Create ranges with explicit column range for each sheet
        const ranges = sheetNames.map(sheetName => `${sheetName}!A:Z`);
        console.log('Batch fetching ranges:', ranges);
        
        const response = await sheets.spreadsheets.values.batchGet({
            spreadsheetId: process.env.GOOGLE_SHEETS_ID,
            ranges: ranges,
            valueRenderOption: 'UNFORMATTED_VALUE',
            dateTimeRenderOption: 'FORMATTED_STRING'
        });
        
        const valueRanges = response.data.valueRanges;
        if (!valueRanges) return null;
        
        const result: { [key: string]: any[] } = {};
        valueRanges.forEach((valueRange, index) => {
            const sheetName = sheetNames[index]; // Use original sheet name
            if (sheetName && valueRange.values) {
                console.log(`Processing ${sheetName}: ${valueRange.values.length} rows`);
                result[sheetName] = convertToObjectArray(valueRange.values);
            }
        });
        return result;
    } catch (error: any) {
        console.error(`Failed to batch read from sheets:`, error.message);
        console.error("Full error:", error);
        throw new Error(`Failed to batch read data.`);
    }
}

export async function writeData(sheetName: string, data: any[]): Promise<void> {
    if (!process.env.GOOGLE_SHEETS_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
        console.warn(`Google Sheets integration is disabled. Could not write to sheet "${sheetName}".`);
        return;
    }
    const writeOrUpdate = async (sheets: any) => {
        let values: any[][] = [[]];
        if (data.length > 0) {
            values = convertToSheetData(data);
        } else {
            try {
                await sheets.spreadsheets.values.clear({
                    spreadsheetId: process.env.GOOGLE_SHEETS_ID,
                    range: sheetName,
                });
                console.log(`Cleared all data from sheet "${sheetName}".`);
            } catch (clearError: any) {
                if (!(clearError.code === 400 && clearError.errors?.[0]?.message.includes('Unable to parse range'))) {
                    throw clearError;
                }
            }
            return;
        }
        await sheets.spreadsheets.values.update({
            spreadsheetId: process.env.GOOGLE_SHEETS_ID,
            range: sheetName,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values },
        });
    };
    try {
        const sheets = getSheetsClient();
        await writeOrUpdate(sheets);
    } catch (error: any) {
        if (error.code === 400 && error.errors?.[0]?.message.includes('Unable to parse range')) {
            console.log(`Sheet "${sheetName}" not found. Creating it...`);
            const sheets = getSheetsClient();
            await sheets.spreadsheets.batchUpdate({
                spreadsheetId: process.env.GOOGLE_SHEETS_ID,
                requestBody: {
                    requests: [{ addSheet: { properties: { title: sheetName } } }],
                },
            });
            await writeOrUpdate(sheets);
        } else {
            console.error(`Failed to write to sheet "${sheetName}":`, error);
            throw new Error(`Failed to write data to ${sheetName}.`);
        }
    }
}
