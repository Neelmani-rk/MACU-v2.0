"use client";

import { useSchedule } from "@/contexts/schedule-context";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScheduleTable } from "@/components/dashboard/schedule-table";
import { useState, useMemo } from "react";
import { addDays, format, isSameDay, getMonth, getYear, startOfMonth, endOfMonth, eachDayOfInterval, eachMonthOfInterval, startOfYear, endOfYear, differenceInDays, isWithinInterval, isAfter, startOfToday } from "date-fns";
import type { ScheduleEvent, TeamConfig, RawScheduleEvent } from "@/lib/types";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList } from 'recharts';
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { RefreshCw, AlertCircle, Calendar } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";

const TEAM_COLOR_PALETTE: { [key: string]: string } = {
    'WBB': '#FF1493',    // DeepPink
    'VB': '#00BFFF',     // DeepSkyBlue
    'WSOC': '#9400D3',   // DarkViolet
    'R-WSOC': '#00FF7F', // SpringGreen
    'R-MSOC': '#1E90FF', // DodgerBlue
    'MSOC': '#FF8C00',   // DarkOrange
    'MBB': '#FFD700',    // Gold
    'JV-MBB': '#DA70D6', // Orchid
    'D-MSOC': '#778899', // LightSlateGray
    'XC-T&F': '#32CD32', // LimeGreen
    'R-WBB': '#FFA500',  // Orange
};

const getPeakVehicleInfo = (schedule: ScheduleEvent[], teamConfig: TeamConfig[]) => {
    try {
        if (!schedule || schedule.length === 0 || !teamConfig || teamConfig.length === 0) {
            return { peakDay: "N/A", vehiclesRequired: 0, nextEventVehicles: 0 };
        }

        const today = startOfToday();
        const futureEvents = schedule.filter(event => 
            event?.checkIn && 
            event.checkIn >= today && 
            event.needsTransportation === 'Required'
        );
        
        if (futureEvents.length === 0) {
           return { peakDay: "N/A", vehiclesRequired: 0, nextEventVehicles: 0 };
        }

        let nextEventVehicles = 0;
        const sortedFutureEvents = [...futureEvents].sort((a, b) => 
            a.checkIn.getTime() - b.checkIn.getTime()
        );
        
        if (sortedFutureEvents.length > 0) {
            const nextEventDate = sortedFutureEvents[0].checkIn;
            const nextEvents = sortedFutureEvents.filter(e => isSameDay(e.checkIn, nextEventDate));
            nextEventVehicles = nextEvents.reduce((acc, event) => {
                const config = teamConfig.find(tc => tc.id.toLowerCase() === event.team.toLowerCase());
                if (!config) return acc;
                
                return acc + (config.vansRequired || 0);
            }, 0);
        }

        const dailyVehicleNeeds: { [key: string]: number } = {};

        schedule.forEach(event => {
            try {
                if (event.needsTransportation !== 'Required' || !event.checkIn || !event.checkOut) return;

                const config = teamConfig.find(tc => tc.id.toLowerCase() === event.team.toLowerCase());
                if (!config) return;

                let vansNeeded = config.vansRequired || 0;
               
                const daysOfTrip = eachDayOfInterval({start: event.checkIn, end: event.checkOut});

                daysOfTrip.forEach(day => {
                    const dateStr = format(day, "yyyy-MM-dd");
                    dailyVehicleNeeds[dateStr] = (dailyVehicleNeeds[dateStr] || 0) + vansNeeded;
                });
            } catch (error) {
                console.error('Error processing event for peak vehicle calculation:', event, error);
            }
        });

        let peakDay = "N/A";
        let vehiclesRequired = 0;
        for (const date in dailyVehicleNeeds) {
            if (dailyVehicleNeeds[date] > vehiclesRequired) {
                vehiclesRequired = dailyVehicleNeeds[date];
                peakDay = date;
            }
        }

        return { 
            peakDay: peakDay !== "N/A" ? format(new Date(peakDay), "MMM d, yyyy") : "N/A", 
            vehiclesRequired,
            nextEventVehicles
        };
    } catch (error) {
        console.error('Error in getPeakVehicleInfo:', error);
        return { peakDay: "N/A", vehiclesRequired: 0, nextEventVehicles: 0 };
    }
};

const calculateEstimatedCost = (
    schedule: ScheduleEvent[], 
    teamConfig: TeamConfig[], 
    rates: any, 
    fleet: any
) => {
    try {
        if (!schedule || !teamConfig || !rates || !fleet) {
            return 0;
        }

        let totalRentalCost = 0;
        const today = new Date();
        const currentMonthStart = startOfMonth(today);
        const currentMonthEnd = endOfMonth(today);
        
        // --- Master Allocation Logic ---
        const sortedEvents = [...schedule]
            .filter(e => 
                e?.needsTransportation === 'Required' && 
                e?.checkOut && 
                isAfter(e.checkOut, startOfToday())
            )
            .sort((a, b) => {
                if(a.checkIn.getTime() !== b.checkIn.getTime()) {
                    return a.checkIn.getTime() - b.checkIn.getTime();
                }
                const priorityA = teamConfig.find(tc => tc.id.toLowerCase() === a.team.toLowerCase())?.priority || 99;
                const priorityB = teamConfig.find(tc => tc.id.toLowerCase() === b.team.toLowerCase())?.priority || 99;
                return priorityA - priorityB;
            });

        const totalOwnedVans = Array.isArray(fleet)
            ? fleet.filter((f: any) => String(f.vehicleType || '').toLowerCase().includes('van'))
                    .reduce((sum: number, f: any) => sum + (f.numberOfVehicles || 0), 0)
            : (fleet?.totalOwnedVans || 0);

        const ownedVansState: { id: string; freeAfter: Date }[] = Array.from({ length: totalOwnedVans }, (_, i) => ({
            id: `MACU Van ${i + 1}`,
            freeAfter: new Date(0), 
        }));
        const busStateInternal = { id: 'B1', freeAfter: new Date(0) };
        
        // Process each event chronologically to assign vehicles
        sortedEvents.forEach(event => {
            try {
                const config = teamConfig.find(tc => tc.id.toLowerCase() === event.team.toLowerCase());
                if (!config || !event.checkIn) return;

                let vansStillNeeded = config.vansRequired || 0;
                let busStillNeeded = 0; // no bus flags in current schema
                
                // 1. Attempt Bus Allocation first
                if (busStillNeeded > 0 && busStateInternal.freeAfter <= event.checkIn) {
                    busStateInternal.freeAfter = event.checkOut;
                    busStillNeeded = 0;
                }
                
                // 2. Allocate available owned vans
                if (vansStillNeeded > 0) {
                    ownedVansState.sort((a, b) => a.freeAfter.getTime() - b.freeAfter.getTime());
                    for(const van of ownedVansState) {
                        if (vansStillNeeded > 0 && van.freeAfter <= event.checkIn) {
                            van.freeAfter = event.checkOut;
                            vansStillNeeded--;
                        }
                    }
                }

                const totalVehiclesNeeded = (busStillNeeded * 3) + vansStillNeeded;

                // 3. Allocate rental vans if still needed and calculate cost
                if (totalVehiclesNeeded > 0) {
                    const eventStart = new Date(event.checkIn);
                    const eventEnd = new Date(event.checkOut);
                    
                    if (isWithinInterval(eventStart, { start: currentMonthStart, end: currentMonthEnd }) ||
                        isWithinInterval(eventEnd, { start: currentMonthStart, end: currentMonthEnd }) ||
                        (eventStart < currentMonthStart && eventEnd > currentMonthEnd)) {

                        const rentalStart = isAfter(eventStart, currentMonthStart) ? eventStart : currentMonthStart;
                        const rentalEnd = isAfter(currentMonthEnd, eventEnd) ? eventEnd : currentMonthEnd;
                        
                        const rentalDurationDays = differenceInDays(rentalEnd, rentalStart) + 1;
                        
                        if (rentalDurationDays > 0) {
                            const enterpriseDaily = Array.isArray(rates)
                                ? (rates.find((r: any) => String(r.id || '').includes('enterprise_daily') || String(r.serviceName || '').toLowerCase().includes('enterprise daily'))?.serviceCharge || 0)
                                : (rates?.enterpriseDaily || 0);
                            totalRentalCost += totalVehiclesNeeded * rentalDurationDays * enterpriseDaily;
                        }
                    }
                }
            } catch (error) {
                console.error('Error processing event for cost calculation:', event, error);
            }
        });

        return totalRentalCost;
    } catch (error) {
        console.error('Error in calculateEstimatedCost:', error);
        return 0;
    }
};

const convertRawToScheduleEvent = (rawEvent: RawScheduleEvent): ScheduleEvent | null => {
  try {
    // Parse date
    let eventDate: Date;
    if (!rawEvent.date || rawEvent.date.toLowerCase() === 'tbd') {
      return null; // Skip TBD dates
    }
    
    try {
      eventDate = new Date(rawEvent.date);
      if (isNaN(eventDate.getTime())) {
        return null;
      }
    } catch {
      return null;
    }

    // Parse checkout date
    let checkoutDate: Date;
    if (!rawEvent.checkoutDate || rawEvent.checkoutDate.toLowerCase() === 'tbd') {
      checkoutDate = eventDate; // Fallback to event date
    } else {
      try {
        checkoutDate = new Date(rawEvent.checkoutDate);
        if (isNaN(checkoutDate.getTime())) {
          checkoutDate = eventDate;
        }
      } catch {
        checkoutDate = eventDate;
      }
    }

    // Parse checkin date
    let checkinDate: Date;
    if (!rawEvent.checkinDate || rawEvent.checkinDate.toLowerCase() === 'tbd') {
      checkinDate = eventDate; // Fallback to event date
    } else {
      try {
        checkinDate = new Date(rawEvent.checkinDate);
        if (isNaN(checkinDate.getTime())) {
          checkinDate = eventDate;
        }
      } catch {
        checkinDate = eventDate;
      }
    }

    // Parse distance
    const distance = parseFloat(rawEvent.distance) || 0;

    // Map transportation
    let needsTransportation: 'Not Required' | 'Required' | 'Charted' = 'Not Required';
    const transportLower = rawEvent.transportation?.toLowerCase() || '';
    if (transportLower.includes('required')) {
      needsTransportation = 'Required';
    } else if (transportLower.includes('charted')) {
      needsTransportation = 'Charted';
    }

    return {
      id: rawEvent.id,
      team: rawEvent.team,
      date: eventDate,
      time: rawEvent.time || 'TBD',
      opponent: rawEvent.opponent || '',
      location: rawEvent.location || '',
      distance: distance,
      checkIn: checkinDate,
      checkInTime: rawEvent.checkinTime || 'TBD',
      checkOut: checkoutDate,
      checkOutTime: rawEvent.checkoutTime || 'TBD',
      needsTransportation: needsTransportation,
    };
  } catch (error) {
    console.error('Error converting raw event:', rawEvent, error);
    return null;
  }
};

const CustomBar = (props: any) => {
    const { fill, x, y, width, height } = props;
    const radius = 8;
    return (
        <g>
        <rect x={x} y={y} width={width} height={height} fill={fill} rx={radius} ry={radius} />
        </g>
    );
};

const CustomizedLabel = (props: any) => {
  const { x, y, value } = props;
  
  if (value === 0) return null;

  return (
    <g>
      <rect
        x={x - 12}
        y={y - 20}
        width={24}
        height={24}
        fill="#FFD700" // Bright yellow
        rx={4}
        ry={4}
      />
      <text
        x={x}
        y={y - 8}
        fill="#000000" // Black
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="12"
        fontWeight="bold"
      >
        {value}
      </text>
    </g>
  );
};

export default function DashboardPage() {
  const { 
    rawScheduleData, 
    teamConfig, 
    rentalRates, 
    fleetConfig, 
    isLoading, 
    isConnected 
  } = useSchedule();

  // Convert raw schedule data to ScheduleEvent format for calculations
  const scheduleData = useMemo(() => {
    try {
      if (!rawScheduleData || Object.keys(rawScheduleData).length === 0) {
        return [];
      }

      const allEvents: ScheduleEvent[] = [];
      
      Object.entries(rawScheduleData).forEach(([teamName, events]) => {
        if (Array.isArray(events)) {
          events.forEach(rawEvent => {
            const convertedEvent = convertRawToScheduleEvent(rawEvent);
            if (convertedEvent) {
              allEvents.push(convertedEvent);
            }
          });
        }
      });

      console.log(`📊 Converted ${allEvents.length} events for dashboard calculations`);
      return allEvents;
    } catch (error) {
      console.error('Error converting schedule data:', error);
      return [];
    }
  }, [rawScheduleData]);

  // Safe data access with null checks
  const safeScheduleData = scheduleData || [];
  const safeTeamConfig = teamConfig || [];
  const safeRentalRates = rentalRates || [];
  const safeFleetConfig = fleetConfig || [];

  // Calculate metrics
  const totalEvents = safeScheduleData.length;
  const vehicleInfo = getPeakVehicleInfo(safeScheduleData, safeTeamConfig);
  const estimatedCost = calculateEstimatedCost(safeScheduleData, safeRentalRates, safeFleetConfig);

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-lg font-medium">Loading Dashboard...</p>
            <p className="text-sm text-gray-600">Fetching data from Google Sheets</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        {!isConnected && (
          <Alert className="w-auto">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Using offline data. Check your connection to Google Sheets.
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Events</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalEvents}</div>
            <p className="text-xs text-muted-foreground">
              Across all teams
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Vehicles Required</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{vehicleInfo.vehiclesRequired}</div>
            <p className="text-xs text-muted-foreground">
              Peak demand: {vehicleInfo.peakDay}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Estimated Cost</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${estimatedCost.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">
              Total transportation cost
            </p>
          </CardContent>
        </Card>
      </div>
      
      {/* Schedule Overview */}
      <Card>
        <CardHeader>
          <CardTitle>Schedule Overview</CardTitle>
          <CardDescription>
            Main schedule for all team events loaded from Google Sheets. Edit or add events as needed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ScheduleTable />
        </CardContent>
      </Card>
    </div>
  );
}
