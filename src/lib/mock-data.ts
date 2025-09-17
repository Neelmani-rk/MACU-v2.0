import type { ScheduleEvent, TeamConfig, RentalRate, FleetConfig } from './types';

export const mockScheduleData: ScheduleEvent[] = [];

export const mockTeamConfig: TeamConfig[] = [
  { id: 'WSOC', name: "WSOC (Women’s Soccer)", vansRequired: 3, busEligible: true, priority: 2, color: '#EF4444' },
  { id: 'VB', name: 'VB (Volleyball)', vansRequired: 2, busEligible: false, priority: 2, color: '#3B82F6' },
  { id: 'MSOC', name: "MSOC (Men’s Soccer)", vansRequired: 3, busEligible: false, priority: 1, color: '#10B981' },
  { id: 'R-MSOC', name: "R-MSOC (Reserve Men’s Soccer)", vansRequired: 1, busEligible: true, priority: 4, color: '#F59E0B' },
  { id: 'D-MSOC', name: 'D-MSOC (Developmental Men’s Soccer)', vansRequired: 3, busEligible: true, priority: 3, color: '#8B5CF6' },
  { id: 'XC-T&F', name: 'XC-T&F (Cross Country / Track & Field)', vansRequired: 3, busEligible: true, priority: 3, color: '#06B6D4' },
  { id: 'JV-MBB', name: 'JV-MBB (JV Men’s Basketball)', vansRequired: 2, busEligible: false, priority: 4, color: '#84CC16' },
  { id: 'MBB', name: 'MBB (Men’s Basketball)', vansRequired: 3, busEligible: false, priority: 1, color: '#F97316' },
  { id: 'WBB', name: "WBB (Women’s Basketball)", vansRequired: 2, busEligible: false, priority: 2, color: '#6366F1' },
  { id: 'R-WBB', name: "R-WBB (Reserve Women’s Basketball)", vansRequired: 2, busEligible: false, priority: 4, color: '#EC4899' },
  { id: 'R-WSOC', name: "R-WSOC (Reserve Women’s Soccer)", vansRequired: 2, busEligible: false, priority: 4, color: '#A1A1AA' },
];

export const mockRentalRates: RentalRate[] = [
  { id: 'capps_daily', serviceName: 'Capps Daily', serviceCharge: 200 },
  { id: 'enterprise_daily', serviceName: 'Enterprise Daily', serviceCharge: 154.35 },
  { id: 'enterprise_monthly', serviceName: 'Enterprise Monthly', serviceCharge: 3000 },
  { id: 'capps_mileage_limit', serviceName: 'Capps Mileage Limit', serviceCharge: 400 },
  { id: 'capps_overage_fee', serviceName: 'Capps Overage Fee', serviceCharge: 0.35 },
];

export const mockFleetConfig: FleetConfig[] = [
  { id: 'fleet-van', vehicleType: 'MACU Van', numberOfVehicles: 4 },
  { id: 'fleet-bus', vehicleType: 'MACU Bus', numberOfVehicles: 1 },
];
