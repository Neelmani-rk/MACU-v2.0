// Debug utilities for data integrity issues
export const debugScheduleData = (data: any, teamName: string) => {
  console.group(`🔍 DEBUG: ${teamName} Schedule Data`);
  
  if (!data || !Array.isArray(data)) {
    console.error('❌ Invalid data structure:', typeof data);
    console.groupEnd();
    return;
  }
  
  console.log(`📊 Total rows: ${data.length}`);
  
  if (data.length === 0) {
    console.warn('⚠️ No data rows found');
    console.groupEnd();
    return;
  }
  
  // Check if first row is headers
  const firstRow = data[0];
  const isObjectFormat = typeof firstRow === 'object' && !Array.isArray(firstRow);
  
  console.log(`📋 Data format: ${isObjectFormat ? 'Object' : 'Array'}`);
  
  if (isObjectFormat) {
    // Object format - check headers
    const headers = Object.keys(firstRow);
    console.log('📝 Headers found:', headers);
    
    // Check for expected columns
    const expectedColumns = [
      'Date', 'Time', 'Opponent', 'Location', 'Distance from MACU',
      'Checkout Date', 'Checkout Time', 'Checkin Date', 'Checkin Time', 'E Transportation'
    ];
    
    const missingColumns = expectedColumns.filter(col => !headers.includes(col));
    const extraColumns = headers.filter(col => !expectedColumns.includes(col));
    
    if (missingColumns.length > 0) {
      console.warn('⚠️ Missing expected columns:', missingColumns);
    }
    if (extraColumns.length > 0) {
      console.info('ℹ️ Extra columns found:', extraColumns);
    }
    
    // Sample first few data rows
    console.group('📄 Sample Data Rows:');
    data.slice(0, 3).forEach((row, index) => {
      console.log(`Row ${index + 1}:`, {
        Date: row['Date'],
        Time: row['Time'],
        Opponent: row['Opponent'],
        Location: row['Location'],
        'Distance from MACU': row['Distance from MACU'],
        'Checkout Date': row['Checkout Date'],
        'Checkout Time': row['Checkout Time'],
        'Checkin Date': row['Checkin Date'],
        'Checkin Time': row['Checkin Time'],
        'E Transportation': row['E Transportation']
      });
    });
    console.groupEnd();
    
  } else {
    // Array format - check structure
    console.log('📝 First row (headers):', firstRow);
    
    if (data.length > 1) {
      console.group('📄 Sample Data Rows:');
      data.slice(1, 4).forEach((row, index) => {
        console.log(`Row ${index + 1}:`, row);
        if (Array.isArray(row)) {
          console.log(`  - Columns: ${row.length}`);
          console.log(`  - Data: [${row.slice(0, 10).join(', ')}${row.length > 10 ? '...' : ''}]`);
        }
      });
      console.groupEnd();
    }
  }
  
  console.groupEnd();
};

export const debugDateParsing = (dateStr: string, context: string = '') => {
  console.group(`📅 DEBUG: Date Parsing ${context}`);
  console.log(`Input: "${dateStr}"`);
  console.log(`Type: ${typeof dateStr}`);
  console.log(`Length: ${dateStr?.length || 0}`);
  
  if (!dateStr || dateStr.trim() === '') {
    console.log('Result: ❌ Empty or null');
    console.groupEnd();
    return null;
  }
  
  const trimmed = dateStr.trim();
  console.log(`Trimmed: "${trimmed}"`);
  
  // Test different parsing methods
  const methods = [
    {
      name: 'MM/DD/YYYY',
      test: () => {
        if (trimmed.includes('/')) {
          const parts = trimmed.split('/');
          if (parts.length === 3) {
            const [month, day, year] = parts;
            let fullYear = parseInt(year);
            if (fullYear < 100) {
              fullYear = fullYear < 50 ? 2000 + fullYear : 1900 + fullYear;
            }
            return new Date(fullYear, parseInt(month) - 1, parseInt(day));
          }
        }
        return null;
      }
    },
    {
      name: 'MM-DD-YYYY',
      test: () => {
        if (trimmed.includes('-')) {
          const parts = trimmed.split('-');
          if (parts.length === 3) {
            const [month, day, year] = parts;
            let fullYear = parseInt(year);
            if (fullYear < 100) {
              fullYear = fullYear < 50 ? 2000 + fullYear : 1900 + fullYear;
            }
            return new Date(fullYear, parseInt(month) - 1, parseInt(day));
          }
        }
        return null;
      }
    },
    {
      name: 'Standard Date()',
      test: () => new Date(trimmed)
    }
  ];
  
  for (const method of methods) {
    try {
      const result = method.test();
      if (result && !isNaN(result.getTime())) {
        console.log(`✅ ${method.name}: ${result.toISOString()} (${result.toLocaleDateString()})`);
        console.groupEnd();
        return result;
      } else {
        console.log(`❌ ${method.name}: Failed`);
      }
    } catch (error) {
      console.log(`❌ ${method.name}: Error - ${error.message}`);
    }
  }
  
  console.log('Result: ❌ All parsing methods failed');
  console.groupEnd();
  return null;
};

export const validateScheduleEvent = (event: any, rowIndex: number, teamName: string) => {
  console.group(`✅ VALIDATE: ${teamName} Row ${rowIndex + 1}`);
  
  const issues: string[] = [];
  
  // Check required fields
  if (!event.id) issues.push('Missing ID');
  if (!event.team) issues.push('Missing team');
  if (!event.date || event.date.getFullYear() === 1900) issues.push('Invalid or missing date');
  if (!event.time || event.time === 'TBD') issues.push('Missing time');
  if (!event.opponent) issues.push('Missing opponent');
  if (!event.location) issues.push('Missing location');
  if (event.distance === 0) issues.push('Distance is 0');
  if (!event.checkIn || event.checkIn.getFullYear() === 1900) issues.push('Invalid or missing checkout date');
  if (!event.checkInTime || event.checkInTime === 'TBD') issues.push('Missing checkout time');
  if (!event.checkOut || event.checkOut.getFullYear() === 1900) issues.push('Invalid or missing checkin date');
  if (!event.checkOutTime || event.checkOutTime === 'TBD') issues.push('Missing checkin time');
  
  if (issues.length === 0) {
    console.log('✅ All fields valid');
  } else {
    console.warn('⚠️ Issues found:', issues);
  }
  
  console.log('Event data:', {
    id: event.id,
    team: event.team,
    date: event.date?.toLocaleDateString(),
    time: event.time,
    opponent: event.opponent,
    location: event.location,
    distance: event.distance,
    checkIn: event.checkIn?.toLocaleDateString(),
    checkInTime: event.checkInTime,
    checkOut: event.checkOut?.toLocaleDateString(),
    checkOutTime: event.checkOutTime,
    needsTransportation: event.needsTransportation
  });
  
  console.groupEnd();
  return issues.length === 0;
};
