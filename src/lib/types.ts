// Raw schedule event that preserves exact Google Sheets string values
export interface RawScheduleEvent {
  id: string;
  rowIndex: number; // Google Sheets row number (1-indexed)
  team: string;
  
  // All fields preserved as strings exactly as they appear in Google Sheets
  date: string; // MM/DD/YYYY or "TBD"
  time: string; // HH:MM AM/PM or "TBD"
  opponent: string;
  location: string;
  distance: string; // String representation of number or "TBD"
  distanceNumeric?: number; // Parsed numeric value for calculations
  
  // Rental fields
  checkoutDate: string; // MM/DD/YYYY or "TBD"
  checkoutTime: string; // HH:MM AM/PM or "TBD"
  checkinDate: string; // MM/DD/YYYY or "TBD"
  checkinTime: string; // HH:MM AM/PM or "TBD"
  
  // Transportation
  transportation: string; // "Required", "Not Required", "Charted"
  
  // Any additional columns from Google Sheets
  [key: string]: any;
}

// Legacy schedule event (for backward compatibility)
export interface ScheduleEvent {
  id: string; // Can be a composite key like "Team-RowIndex"
  team: string;
  date: Date;
  time: string;
  opponent: string;
  location: string;
  checkIn: Date;
  checkOut: Date;
  checkInTime: string;
  checkOutTime: string;
  distance: number;
  needsTransportation: 'Not Required' | 'Required' | 'Charted';
  assignedVehicles?: string[];
}

export interface TeamConfig {
  id: string;
  name: string; // Team Name from Google Sheets
  vansRequired: number; // Vans Required from Google Sheets
  busEligibilityStatus: 'Bus Eligible' | 'Bus ONLY' | 'Bus + Vans'; // Bus Eligibility Status from Google Sheets
  priority: number; // Priority (1-15) from Google Sheets
  color?: string;
}

export interface RentalRate {
  id: string;
  serviceName: string;
  serviceCharge: number;
}

export interface FleetConfig {
  id: string;
  vehicleType: string;
  numberOfVehicles: number;
}

export interface LocationDistance {
  id: string;
  location: string;
  distance: number;
}
