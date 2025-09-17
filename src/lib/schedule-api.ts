import type { ScheduleEvent } from './types';

// API utility functions for schedule operations

export interface ScheduleApiResponse {
  data: any[];
  team: string;
  count: number;
}

export interface UpdateScheduleData {
  date?: string | null;
  time?: string;
  opponent?: string;
  location?: string;
  distance?: number;
  checkIn?: string | null;
  checkInTime?: string;
  checkOut?: string | null;
  checkOutTime?: string;
  needsTransportation?: 'Not Required' | 'Required' | 'Charted';
}

/**
 * Fetch all schedule data for a specific team
 */
export async function fetchTeamSchedule(team: string): Promise<ScheduleEvent[]> {
  try {
    const response = await fetch(`/api/schedule/${team}`, {
      method: 'GET',
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch ${team} schedule: ${response.statusText}`);
    }

    const result: ScheduleApiResponse = await response.json();
    
    // Convert API response to ScheduleEvent format
    return result.data.map((item: any) => ({
      id: item.id,
      team: item.team,
      date: item.date ? new Date(item.date) : new Date(),
      time: item.time || 'TBD',
      opponent: item.opponent || '',
      location: item.location || '',
      distance: item.distance || 0,
      checkIn: item.checkIn ? new Date(item.checkIn) : new Date(),
      checkInTime: item.checkInTime || 'TBD',
      checkOut: item.checkOut ? new Date(item.checkOut) : new Date(),
      checkOutTime: item.checkOutTime || 'TBD',
      needsTransportation: item.needsTransportation || 'Not Required',
    }));
  } catch (error) {
    console.error(`Error fetching ${team} schedule:`, error);
    throw error;
  }
}

/**
 * Update a specific schedule record
 */
export async function updateScheduleRecord(
  team: string, 
  rowId: number, 
  updates: UpdateScheduleData
): Promise<void> {
  try {
    const response = await fetch(`/api/schedule/${team}/${rowId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates)
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `Failed to update record: ${response.statusText}`);
    }

    const result = await response.json();
    console.log('Update successful:', result.message);
  } catch (error) {
    console.error(`Error updating ${team} record ${rowId}:`, error);
    throw error;
  }
}

/**
 * Delete a specific schedule record
 */
export async function deleteScheduleRecord(team: string, rowId: number): Promise<void> {
  try {
    const response = await fetch(`/api/schedule/${team}/${rowId}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `Failed to delete record: ${response.statusText}`);
    }

    const result = await response.json();
    console.log('Delete successful:', result.message);
  } catch (error) {
    console.error(`Error deleting ${team} record ${rowId}:`, error);
    throw error;
  }
}

/**
 * Convert ScheduleEvent to API update format
 */
export function scheduleEventToApiFormat(event: ScheduleEvent): UpdateScheduleData {
  return {
    date: event.date ? event.date.toISOString() : null,
    time: event.time,
    opponent: event.opponent,
    location: event.location,
    distance: event.distance,
    checkIn: event.checkIn ? event.checkIn.toISOString() : null,
    checkInTime: event.checkInTime,
    checkOut: event.checkOut ? event.checkOut.toISOString() : null,
    checkOutTime: event.checkOutTime,
    needsTransportation: event.needsTransportation,
  };
}

/**
 * Extract team and row number from event ID
 */
export function parseEventId(id: string): { team: string; rowNumber: number } | null {
  try {
    const [team, rowStr] = id.split('-');
    const rowNumber = parseInt(rowStr);
    
    if (!team || isNaN(rowNumber)) {
      return null;
    }
    
    return { team, rowNumber: rowNumber + 1 }; // +1 for Google Sheets row indexing
  } catch (error) {
    console.error('Error parsing event ID:', id, error);
    return null;
  }
}

/**
 * Batch fetch schedules for multiple teams
 */
export async function fetchMultipleTeamSchedules(teams: string[]): Promise<ScheduleEvent[]> {
  try {
    const promises = teams.map(team => fetchTeamSchedule(team));
    const results = await Promise.allSettled(promises);
    
    const allEvents: ScheduleEvent[] = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        allEvents.push(...result.value);
      } else {
        console.error(`Failed to fetch ${teams[index]} schedule:`, result.reason);
      }
    });
    
    return allEvents;
  } catch (error) {
    console.error('Error in batch fetch:', error);
    throw error;
  }
}

/**
 * Test connection to Google Sheets
 */
export async function testSheetsConnection(): Promise<boolean> {
  try {
    const response = await fetch('/api/sheets/names', {
      method: 'GET',
      cache: 'no-store'
    });
    
    if (!response.ok) {
      return false;
    }
    
    const result = await response.json();
    return !!result.connected;
  } catch (error) {
    console.error('Error testing sheets connection:', error);
    return false;
  }
}
