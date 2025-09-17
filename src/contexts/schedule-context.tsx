"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import type { ScheduleEvent, TeamConfig, RentalRate, FleetConfig, RawScheduleEvent } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { debugScheduleData, debugDateParsing, validateScheduleEvent } from '@/lib/debug-utils';

// Inline mock data to avoid import issues
const mockScheduleData: ScheduleEvent[] = [];
const mockRawScheduleData: RawScheduleEvent[] = [];
const mockTeamConfig: TeamConfig[] = [
  { id: 'WSOC', name: "WSOC (Women's Soccer)", vansRequired: 3, busEligibilityStatus: 'Bus Eligible', priority: 2, color: '#EF4444' },
  { id: 'VB', name: 'VB (Volleyball)', vansRequired: 2, busEligibilityStatus: 'Bus ONLY', priority: 2, color: '#3B82F6' },
  { id: 'MSOC', name: 'MSOC (Men\'s Soccer)', vansRequired: 3, busEligibilityStatus: 'Bus + Vans', priority: 1, color: '#10B981' },
  { id: 'R-MSOC', name: 'R-MSOC (Reserve Men\'s Soccer)', vansRequired: 1, busEligibilityStatus: 'Bus Eligible', priority: 4, color: '#F59E0B' },
  { id: 'D-MSOC', name: 'D-MSOC (Developmental Men\'s Soccer)', vansRequired: 3, busEligibilityStatus: 'Bus Eligible', priority: 3, color: '#8B5CF6' },
  { id: 'XC-T&F', name: 'XC-T&F (Cross Country / Track & Field)', vansRequired: 3, busEligibilityStatus: 'Bus Eligible', priority: 3, color: '#06B6D4' },
  { id: 'JV-MBB', name: 'JV-MBB (JV Men\'s Basketball)', vansRequired: 2, busEligibilityStatus: 'Bus ONLY', priority: 4, color: '#84CC16' },
  { id: 'MBB', name: 'MBB (Men\'s Basketball)', vansRequired: 3, busEligibilityStatus: 'Bus + Vans', priority: 1, color: '#F97316' },
  { id: 'WBB', name: 'WBB (Women\'s Basketball)', vansRequired: 2, busEligibilityStatus: 'Bus Eligible', priority: 2, color: '#6366F1' },
  { id: 'R-WBB', name: 'R-WBB (Reserve Women\'s Basketball)', vansRequired: 2, busEligibilityStatus: 'Bus ONLY', priority: 4, color: '#EC4899' },
  { id: 'R-WSOC', name: 'R-WSOC (Reserve Women\'s Soccer)', vansRequired: 2, busEligibilityStatus: 'Bus Eligible', priority: 4, color: '#A1A1AA' },
];
const mockRentalRates: RentalRate[] = [
  { id: 'capps_daily', serviceName: 'Capps Daily', serviceCharge: 200 },
  { id: 'enterprise_daily', serviceName: 'Enterprise Daily', serviceCharge: 154.35 },
  { id: 'enterprise_monthly', serviceName: 'Enterprise Monthly', serviceCharge: 3000 },
  { id: 'capps_mileage_limit', serviceName: 'Capps Mileage Limit', serviceCharge: 400 },
  { id: 'capps_overage_fee', serviceName: 'Capps Overage Fee', serviceCharge: 0.35 },
];
const mockFleetConfig: FleetConfig[] = [
  { id: 'fleet-van', vehicleType: 'MACU Van', numberOfVehicles: 4 },
  { id: 'fleet-bus', vehicleType: 'MACU Bus', numberOfVehicles: 1 },
];

interface ScheduleContextType {
  // Legacy schedule data (for backward compatibility)
  scheduleData: ScheduleEvent[];
  setScheduleData: (data: ScheduleEvent[]) => void;
  
  // Raw schedule data (new, preserves Google Sheets format)
  rawScheduleData: { [teamName: string]: RawScheduleEvent[] };
  setRawScheduleData: (data: { [teamName: string]: RawScheduleEvent[] }) => void;
  
  // Configuration data
  teamConfig: TeamConfig[];
  setTeamConfig: (config: TeamConfig[]) => void;
  rentalRates: RentalRate[];
  setRentalRates: (rates: RentalRate[]) => void;
  fleetConfig: FleetConfig[];
  setFleetConfig: (config: FleetConfig[]) => void;
  
  // Connection state
  isLoading: boolean;
  isConnected: boolean;
  hasLoadedOnce: boolean;
  
  // Actions
  updateScheduleEvent: (eventId: string, updates: Partial<ScheduleEvent>) => void;
  addScheduleEvent: (event: Omit<ScheduleEvent, 'id'>) => void;
  deleteScheduleEvent: (eventId: string) => void;
  syncWithSheets: () => Promise<void>;
  refreshData: () => Promise<void>;
  
  // Configuration actions
  updateTeamConfig: (config: TeamConfig[]) => void;
  updateRentalRates: (rates: RentalRate[]) => void;
  updateFleetConfig: (config: FleetConfig[]) => void;
  
  // Raw schedule actions
  fetchTeamSchedule: (teamName: string) => Promise<RawScheduleEvent[]>;
  updateTeamScheduleRow: (teamName: string, rowId: number, data: Partial<RawScheduleEvent>) => Promise<void>;
}

const ScheduleContext = createContext<ScheduleContextType | undefined>(undefined);

export function ScheduleProvider({ children }: { children: React.ReactNode }) {
  // New raw schedule state (preserves Google Sheets format)
  const [rawScheduleData, setRawScheduleData] = useState<{ [teamName: string]: RawScheduleEvent[] }>({});
  
  // Configuration state
  const [teamConfig, setTeamConfig] = useState<TeamConfig[]>(mockTeamConfig);
  const [rentalRates, setRentalRates] = useState<RentalRate[]>(mockRentalRates);
  const [fleetConfig, setFleetConfig] = useState<FleetConfig[]>(mockFleetConfig);
  
  // App state
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  
  const { toast } = useToast();

  // Fetch team schedule with caching
  const fetchTeamSchedule = useCallback(async (teamName: string): Promise<RawScheduleEvent[]> => {
    try {
      // Check if we already have this team's data
      if (rawScheduleData[teamName] && rawScheduleData[teamName].length > 0) {
        console.log(`📋 Using cached data for ${teamName}`);
        return rawScheduleData[teamName];
      }

      console.log(`🔍 Fetching fresh data for team: ${teamName}`);
      
      const response = await fetch(`/api/schedule/${encodeURIComponent(teamName)}`);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const result = await response.json();
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to fetch schedule data');
      }
      
      // Cache the data
      setRawScheduleData(prev => ({
        ...prev,
        [teamName]: result.data
      }));
      
      console.log(`✅ Cached ${result.data.length} rows for ${teamName}`);
      return result.data;
      
    } catch (error: any) {
      console.error(`Error fetching ${teamName} schedule:`, error);
      toast({
        title: "Fetch Failed",
        description: `Failed to fetch ${teamName} schedule: ${error.message}`,
        variant: "destructive",
      });
      return []; // Return empty array instead of throwing
    }
  }, [rawScheduleData, toast]);

  // Update team schedule row
  const updateTeamScheduleRow = useCallback(async (
    teamName: string, 
    rowId: number, 
    data: Partial<RawScheduleEvent>
  ): Promise<void> => {
    try {
      const response = await fetch(
        `/api/schedule/${encodeURIComponent(teamName)}/${rowId}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        }
      );
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to update row');
      }
      
      // Update cached data
      setRawScheduleData(prev => ({
        ...prev,
        [teamName]: prev[teamName]?.map(row => 
          row.rowIndex === rowId ? result.data : row
        ) || []
      }));
      
      toast({
        title: "Row Updated",
        description: `Successfully updated ${teamName} schedule.`,
        variant: "default",
      });
      
    } catch (error: any) {
      console.error('Error updating row:', error);
      toast({
        title: "Update Failed",
        description: error.message || "Failed to update schedule row.",
        variant: "destructive",
      });
      throw error;
    }
  }, [toast]);

  // Fetch all data (enhanced to include all teams)
  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      console.log('🔄 Fetching all data from Google Sheets...');

      // Fetch configuration data
      const [teamConfRes, ratesRes, fleetRes] = await Promise.all([
        fetch('/api/transportation-rules'),
        fetch('/api/sheets/values/get', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sheetName: 'Pricing_Sheet' })
        }),
        fetch('/api/sheets/values/get', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sheetName: 'MACU_Configuration' })
        })
      ]);

      if (!teamConfRes.ok || !ratesRes.ok || !fleetRes.ok) {
        throw new Error('Failed to fetch configuration data');
      }

      const [teamJson, ratesJson, fleetJson] = await Promise.all([
        teamConfRes.json(), ratesRes.json(), fleetRes.json()
      ]);

      // Process configuration data
      const processedTeams = processTeamConfig(teamJson?.data || []);
      setTeamConfig(processedTeams);

      const processedRates = processRentalRates(ratesJson?.data || []);
      setRentalRates(processedRates);

      const processedFleet = processFleetConfig(fleetJson?.data || []);
      setFleetConfig(processedFleet);

      // Fetch all schedule data using the new comprehensive endpoint
      console.log('📊 Fetching all schedule data...');
      const scheduleRes = await fetch('/api/schedule');
      
      if (!scheduleRes.ok) {
        throw new Error('Failed to fetch schedule data');
      }

      const scheduleJson = await scheduleRes.json();
      
      if (scheduleJson.success && scheduleJson.data) {
        // Group events by team for rawScheduleData format
        const groupedScheduleData: { [key: string]: RawScheduleEvent[] } = {};
        
        scheduleJson.data.forEach((event: any) => {
          const teamName = event.team;
          if (!groupedScheduleData[teamName]) {
            groupedScheduleData[teamName] = [];
          }
          
          // Convert from UI format back to raw format for compatibility
          const rawEvent: RawScheduleEvent = {
            id: event.id,
            rowIndex: event.rowId,
            team: event.team,
            date: event['Date'] || '',
            time: event['Time'] || '',
            opponent: event['Opponent/Meet'] || '',
            location: event['Location'] || '',
            distance: event['Distance'] || '',
            distanceNumeric: event['DistanceNumeric'] || 0,
            checkoutDate: event['Checkout Date'] || '',
            checkoutTime: event['Checkout Time'] || '',
            checkinDate: event['Checkin Date'] || '',
            checkinTime: event['Checkin Time'] || '',
            transportation: event['Transportation'] || 'Not Required'
          };
          
          groupedScheduleData[teamName].push(rawEvent);
        });

        setRawScheduleData(groupedScheduleData);
        console.log(`✅ Loaded ${scheduleJson.data.length} total events from ${Object.keys(groupedScheduleData).length} teams`);
      } else {
        console.warn('⚠️ No schedule data received');
        setRawScheduleData({});
      }

      setIsConnected(true);
      setHasLoadedOnce(true);

    } catch (error: any) {
      console.error('❌ Error in fetchData:', error);
      setIsConnected(false);
      
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to load data from Google Sheets",
        variant: "destructive",
      });
      
      // Set fallback data
      setTeamConfig(mockTeamConfig);
      setRentalRates(mockRentalRates);
      setFleetConfig(mockFleetConfig);
      setRawScheduleData({});
    } finally {
      setIsLoading(false);
    }
  }, [hasLoadedOnce, toast]);

  // Convert raw schedule event to legacy format
  const convertToLegacyFormat = (rawEvent: RawScheduleEvent): ScheduleEvent => {
    const parseDate = (dateStr: string | null): Date => {
      if (!dateStr || dateStr.toLowerCase() === 'tbd' || dateStr.toLowerCase() === 'tba') {
        return new Date('1900-01-01');
      }
      
      try {
        // Handle MM/DD/YYYY format
        if (dateStr.includes('/')) {
          const [month, day, year] = dateStr.split('/');
          let fullYear = parseInt(year);
          
          // Handle 2-digit years
          if (fullYear < 100) {
            fullYear = fullYear < 50 ? 2000 + fullYear : 1900 + fullYear;
          }
          
          const date = new Date(fullYear, parseInt(month) - 1, parseInt(day));
          return isNaN(date.getTime()) ? new Date('1900-01-01') : date;
        }
        
        // Handle other formats
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? new Date('1900-01-01') : date;
      } catch (error) {
        return new Date('1900-01-01');
      }
    };

    return {
      id: rawEvent.id,
      team: rawEvent.team,
      date: parseDate(rawEvent.date),
      time: rawEvent.time || 'TBD',
      opponent: rawEvent.opponent || '',
      location: rawEvent.location || '',
      distance: rawEvent.distanceNumeric || 0,
      checkIn: parseDate(rawEvent.checkoutDate),
      checkInTime: rawEvent.checkoutTime || 'TBD',
      checkOut: parseDate(rawEvent.checkinDate),
      checkOutTime: rawEvent.checkinTime || 'TBD',
      needsTransportation: (rawEvent.transportation as any) || 'Not Required',
    };
  };

  // Convert rawScheduleData to legacy scheduleData format for backward compatibility
  const scheduleData = useMemo(() => {
    try {
      if (!rawScheduleData || Object.keys(rawScheduleData).length === 0) {
        return [];
      }

      const allEvents: ScheduleEvent[] = [];
      
      Object.entries(rawScheduleData).forEach(([teamName, events]) => {
        if (Array.isArray(events)) {
          events.forEach(rawEvent => {
            const convertedEvent = convertToLegacyFormat(rawEvent);
            allEvents.push(convertedEvent);
          });
        }
      });

      console.log(`📊 Converted ${allEvents.length} events for ScheduleTable compatibility`);
      return allEvents;
    } catch (error) {
      console.error('Error converting raw schedule data to legacy format:', error);
      return [];
    }
  }, [rawScheduleData]);

  const processTeamConfig = (data: any[]): TeamConfig[] => {
    try {
      if (!Array.isArray(data) || data.length === 0) return mockTeamConfig;

      // Object-array input
      if (data.length > 0 && typeof data[0] === 'object' && !Array.isArray(data[0])) {
        return data.map((row: any, index: number) => {
          try {
            const id = String(row['Team Name'] ?? row['team'] ?? row['Team'] ?? `team-${index}`);
            return {
              id,
              name: String(row['Team Name'] ?? row['name'] ?? id),
              vansRequired: parseInt(row['Vans Required'] ?? row['vansRequired'] ?? row['vans'] ?? '0') || 0,
              busEligibilityStatus: String(row['Bus Eligibility Status'] ?? row['busEligibilityStatus'] ?? 'Not Eligible'),
              priority: parseInt(row['Priority'] ?? row['priority'] ?? '1') || 1,
              color: generateTeamColor(id),
            } as TeamConfig;
          } catch (e) {
            console.error(`Error processing team config object row ${index}:`, e);
            return {
              id: `team-${index}`,
              name: `Team ${index + 1}`,
              vansRequired: 0,
              busEligibilityStatus: 'Not Eligible',
              priority: 1,
              color: '#A1A1AA',
            };
          }
        });
      }

      // 2D array input with header row
      if (data.length < 2) return mockTeamConfig;
      const rows = data.slice(1);

      return rows.map((row, index) => {
        try {
          return {
            id: row[0] || `team-${index}`,
            name: row[0] || `Team ${index + 1}`,
            vansRequired: parseInt(row[1]) || 0,
            busEligibilityStatus: row[2] || 'Not Eligible',
            priority: parseInt(row[3]) || 1,
            color: generateTeamColor(row[0] || `team-${index}`),
          };
        } catch (error) {
          console.error(`Error processing team config row ${index}:`, error);
          return {
            id: `team-${index}`,
            name: `Team ${index + 1}`,
            vansRequired: 0,
            busEligibilityStatus: 'Not Eligible',
            priority: 1,
            color: '#A1A1AA',
          };
        }
      });
    } catch (error) {
      console.error('Error processing team config:', error);
      return mockTeamConfig;
    }
  };

  const processRentalRates = (data: any[]): RentalRate[] => {
    try {
      if (!Array.isArray(data) || data.length === 0) return mockRentalRates;

      if (data.length > 0 && typeof data[0] === 'object' && !Array.isArray(data[0])) {
        return data.map((row: any, index: number) => {
          try {
            return {
              id: String(row['id'] ?? row['ID'] ?? `rate-${index}`),
              serviceName: String(row['Service Name'] ?? row['serviceName'] ?? row['Service'] ?? 'Unknown Service'),
              serviceCharge: parseFloat(row['Service Charge'] ?? row['serviceCharge'] ?? '0') || 0,
            };
          } catch (e) {
            console.error(`Error processing rental rate object row ${index}:`, e);
            return { id: `rate-${index}`, serviceName: 'Unknown Service', serviceCharge: 0 };
          }
        });
      }

      if (data.length < 2) return mockRentalRates;
      const rows = data.slice(1);

      return rows.map((row, index) => {
        try {
          return {
            id: `rate-${index}`,
            serviceName: row[0] || 'Unknown Service',
            serviceCharge: parseFloat(row[1]) || 0,
          };
        } catch (error) {
          console.error(`Error processing rental rate row ${index}:`, error);
          return {
            id: `rate-${index}`,
            serviceName: 'Unknown Service',
            serviceCharge: 0,
          };
        }
      });
    } catch (error) {
      console.error('Error processing rental rates:', error);
      return mockRentalRates;
    }
  };

  const processFleetConfig = (data: any[]): FleetConfig[] => {
    try {
      if (!Array.isArray(data) || data.length === 0) return mockFleetConfig;

      if (data.length > 0 && typeof data[0] === 'object' && !Array.isArray(data[0])) {
        return data.map((row: any, index: number) => {
          try {
            return {
              id: String(row['id'] ?? row['ID'] ?? `fleet-${index}`),
              vehicleType: String(row['Vehicle Type'] ?? row['vehicleType'] ?? 'Unknown Vehicle'),
              numberOfVehicles: parseInt(row['Number Of Vehicles Owned'] ?? row['numberOfVehicles'] ?? '0') || 0,
            };
          } catch (e) {
            console.error(`Error processing fleet config object row ${index}:`, e);
            return { id: `fleet-${index}`, vehicleType: 'Unknown Vehicle', numberOfVehicles: 0 };
          }
        });
      }

      if (data.length < 2) return mockFleetConfig;
      const rows = data.slice(1);

      return rows.map((row, index) => {
        try {
          return {
            id: `fleet-${index}`,
            vehicleType: row[0] || 'Unknown Vehicle',
            numberOfVehicles: parseInt(row[1]) || 0,
          };
        } catch (error) {
          console.error(`Error processing fleet config row ${index}:`, error);
          return {
            id: `fleet-${index}`,
            vehicleType: 'Unknown Vehicle',
            numberOfVehicles: 0,
          };
        }
      });
    } catch (error) {
      console.error('Error processing fleet config:', error);
      return mockFleetConfig;
    }
  };

  const generateTeamColor = (teamName: string): string => {
    try {
      const colors = [
        '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
        '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'
      ];

      let hash = 0;
      for (let i = 0; i < teamName.length; i++) {
        hash = teamName.charCodeAt(i) + ((hash << 5) - hash);
      }

      return colors[Math.abs(hash) % colors.length];
    } catch (error) {
      console.error('Error generating team color:', error);
      return '#A1A1AA';
    }
  };

  useEffect(() => {
    if (!hasLoadedOnce) {
      fetchData();
    }
  }, [fetchData, hasLoadedOnce]);

  const value: ScheduleContextType = {
    scheduleData,
    setScheduleData: (data: ScheduleEvent[]) => {
      try {
        setRawScheduleData({});
        // TODO: Implement API call to update schedule data
      } catch (error) {
        console.error('Error updating schedule data:', error);
        toast({
          title: "Update Failed",
          description: "Failed to update the schedule data.",
          variant: "destructive",
        });
      }
    },
    rawScheduleData,
    setRawScheduleData,
    teamConfig,
    setTeamConfig,
    rentalRates,
    setRentalRates,
    fleetConfig,
    setFleetConfig,
    isLoading,
    isConnected,
    hasLoadedOnce,
    updateScheduleEvent: (eventId: string, updates: Partial<ScheduleEvent>) => {
      try {
        // TODO: Implement API call to update schedule event
      } catch (error) {
        console.error('Error updating schedule event:', error);
        toast({
          title: "Update Failed",
          description: "Failed to update the schedule event.",
          variant: "destructive",
        });
      }
    },
    addScheduleEvent: (event: Omit<ScheduleEvent, 'id'>) => {
      try {
        const newEvent: ScheduleEvent = {
          ...event,
          id: `new-${Date.now()}`,
        };

        // TODO: Implement API call to add event to sheets
        // await syncWithSheets();
      } catch (error) {
        console.error('Error adding schedule event:', error);
        toast({
          title: "Add Failed",
          description: "Failed to add the schedule event.",
          variant: "destructive",
        });
        throw error;
      }
    },
    deleteScheduleEvent: (eventId: string) => {
      try {
        // TODO: Implement API call to delete event from sheets
        // await syncWithSheets();
      } catch (error) {
        console.error('Error deleting schedule event:', error);
        toast({
          title: "Delete Failed",
          description: "Failed to delete the schedule event.",
          variant: "destructive",
        });
        throw error;
      }
    },
    syncWithSheets: async () => {
      try {
        if (!isConnected) {
          throw new Error('Not connected to Google Sheets');
        }
        // TODO: Implement sync logic
        console.log('Syncing with Google Sheets...');
      } catch (error) {
        console.error('Error syncing with sheets:', error);
        throw error;
      }
    },
    refreshData: async () => {
      try {
        setHasLoadedOnce(false);
        await fetchData();
      } catch (error) {
        console.error('Error refreshing data:', error);
        toast({
          title: "Refresh Failed",
          description: "Failed to refresh data from Google Sheets.",
          variant: "destructive",
        });
      }
    },
    updateTeamConfig: (config: TeamConfig[]) => {
      try {
        setTeamConfig(config);
      } catch (error) {
        console.error('Error updating team config:', error);
        toast({
          title: "Update Failed",
          description: "Failed to update the team config.",
          variant: "destructive",
        });
      }
    },
    updateRentalRates: (rates: RentalRate[]) => {
      try {
        setRentalRates(rates);
      } catch (error) {
        console.error('Error updating rental rates:', error);
        toast({
          title: "Update Failed",
          description: "Failed to update the rental rates.",
          variant: "destructive",
        });
      }
    },
    updateFleetConfig: (config: FleetConfig[]) => {
      try {
        setFleetConfig(config);
      } catch (error) {
        console.error('Error updating fleet config:', error);
        toast({
          title: "Update Failed",
          description: "Failed to update the fleet config.",
          variant: "destructive",
        });
      }
    },
    fetchTeamSchedule,
    updateTeamScheduleRow,
  };

  return (
    <ScheduleContext.Provider value={value}>
      {children}
    </ScheduleContext.Provider>
  );
}

export function useSchedule() {
  const context = useContext(ScheduleContext);
  if (context === undefined) {
    throw new Error('useSchedule must be used within a ScheduleProvider');
  }
  return context;
}
