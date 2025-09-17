"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, ChevronLeft, ChevronRight } from "lucide-react";
import { useSchedule } from '@/contexts/schedule-context';
import { format, addMonths, subMonths, isSameDay, isWithinInterval, eachDayOfInterval, startOfMonth, endOfMonth, addDays, startOfToday, isAfter, endOfDay, isValid, differenceInDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import type { ScheduleEvent } from "@/lib/types";
import { DailyCard } from '@/components/fleet-planner/daily-card';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const dayHeaders = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface DailyAllocation {
    date: Date;
    events: ScheduleEvent[];
}

export default function FleetPlannerPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const { schedule, teamConfig, rentalRates, fleet, teamColors } = useSchedule();
  const [showAllDays, setShowAllDays] = useState(false);
  const [today, setToday] = useState<Date | null>(null);
  const [downloadRange, setDownloadRange] = useState('30');
  const plannerContentRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    setToday(new Date());
  }, []);

  const goToNextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const goToPreviousMonth = () => setCurrentDate(subMonths(currentDate, 1));

 const processedSchedule = useMemo(() => {
    if (!schedule || schedule.length === 0 || !today) {
      return [];
    }

    const eventsWithAssignments = schedule.map(e => ({ ...e, assignedVehicles: [] as string[] }));

    // Filter events based on transportation needs and validity
    const filteredEvents = eventsWithAssignments.filter(e => {
        // Show all events in planner but only allocate vehicles to "Required" ones
        return isValid(e.fullCheckIn) && isValid(e.fullCheckOut) && isAfter(e.fullCheckOut, startOfToday());
    });

    const sortedEvents = filteredEvents.sort((a, b) => {
        if(a.fullCheckIn.getTime() !== b.fullCheckIn.getTime()) {
            return a.fullCheckIn.getTime() - b.fullCheckIn.getTime();
        }
        const priorityA = teamConfig.find(tc => tc.name.toLowerCase().includes(a.team.split(' ')[0].toLowerCase()))?.priority || 99;
        const priorityB = teamConfig.find(tc => tc.name.toLowerCase().includes(b.team.split(' ')[0].toLowerCase()))?.priority || 99;
        return priorityA - priorityB;
    });

    // Initialize owned vehicles with proper naming: "MACU Van 1", "MACU Van 2", etc.
    const ownedVansState: { id: string; freeAfter: Date }[] = Array.from({ length: fleet.totalOwnedVans }, (_, i) => ({
        id: `MACU Van ${i + 1}`,
        freeAfter: new Date(0),
    }));
    const busStateInternal: { id: string; freeAfter: Date }[] = Array.from({ length: fleet.totalOwnedBuses }, (_, i) => ({
        id: `MACU Bus ${i + 1}`,
        freeAfter: new Date(0),
    }));

    let rentalVanCounter = 1;

    // Only allocate vehicles to events with "Required" transportation
    const eventsNeedingAllocation = sortedEvents.filter(e => e.needsTransportation === 'Required');

    eventsNeedingAllocation.forEach(event => {
        const config = teamConfig.find(tc => tc.name.toLowerCase().includes(event.team.split(' ')[0].toLowerCase()));
        if (!config || !event.fullCheckIn) return;

        let vansStillNeeded = config.vans;
        let busStillNeeded = config.busAndVan ? 1 : (config.busOnly ? 1 : 0);

        // 1. Attempt Bus Allocation first
        if (busStillNeeded > 0) {
            busStateInternal.sort((a,b) => a.freeAfter.getTime() - b.freeAfter.getTime());
            for(const bus of busStateInternal) {
                if(busStillNeeded > 0 && bus.freeAfter <= event.fullCheckIn) {
                    event.assignedVehicles.push(bus.id);
                    bus.freeAfter = event.fullCheckOut;
                    busStillNeeded = 0;
                    if(config.busOnly) vansStillNeeded = 0;
                }
            }
        }

        // 2. Allocate available owned vans
        if (vansStillNeeded > 0) {
            ownedVansState.sort((a, b) => a.freeAfter.getTime() - b.freeAfter.getTime());
            for(const van of ownedVansState) {
                if (vansStillNeeded > 0 && van.freeAfter <= event.fullCheckIn) {
                    van.freeAfter = event.fullCheckOut;
                    event.assignedVehicles.push(van.id);
                    vansStillNeeded--;
                }
            }
        }

        // 3. Allocate rental vans for remaining needs
        const totalVehiclesNeeded = (busStillNeeded * 3) + vansStillNeeded;

        if (totalVehiclesNeeded > 0) {
            for (let i = 0; i < totalVehiclesNeeded; i++) {
                event.assignedVehicles.push(`Rental Van ${rentalVanCounter++}`);
            }
        }
    });

    return sortedEvents;
  }, [schedule, teamConfig, fleet, today]);

 const dailyAllocation = useMemo(() => {
    if (!today || !processedSchedule || processedSchedule.length === 0) return [];
    
    const daysToView = downloadRange === '0' ? 365 : parseInt(downloadRange, 10);
    const plannerStartDate = startOfToday();
    const plannerEndDate = addDays(plannerStartDate, daysToView - 1);
    
    const displayDays = eachDayOfInterval({start: plannerStartDate, end: plannerEndDate})
    
    const dailyData: { [key: string]: DailyAllocation } = {};
    displayDays.forEach(day => {
        const dateStr = format(day, 'yyyy-MM-dd');
        dailyData[dateStr] = { date: day, events: [] };
    });

    processedSchedule.forEach(event => {
        if (!isValid(event.fullCheckIn) || !isValid(event.fullCheckOut)) return;
        
        const tripDays = eachDayOfInterval({ start: event.fullCheckIn, end: event.fullCheckOut });

        tripDays.forEach(dayOfTrip => {
           const dayStr = format(dayOfTrip, 'yyyy-MM-dd');
           if (dailyData[dayStr]) {
              const eventWithNoDuplicates = dailyData[dayStr].events.find(e => e.id === event.id);
              if (!eventWithNoDuplicates) {
                 dailyData[dayStr].events.push(event);
              }
           }
        });
    });
    
    let allocationData = Object.values(dailyData);

    if (!showAllDays) {
        allocationData = allocationData.filter(d => d.events.length > 0);
    }

    return allocationData.sort((a, b) => a.date.getTime() - b.date.getTime());

  }, [processedSchedule, downloadRange, showAllDays, today]);

 const downloadPdf = async () => {
    const content = plannerContentRef.current;
    if (!content) {
        return;
    }

    const canvas = await html2canvas(content, {
        scale: 2,
        useCORS: true,
        logging: true,
        backgroundColor: null, 
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({
        orientation: 'p',
        unit: 'px',
        format: 'a4',
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    
    const ratio = canvasWidth / pdfWidth;
    const scaledCanvasHeight = canvasHeight / ratio;

    let yPosition = 0;
    let heightLeft = scaledCanvasHeight;
    
    const title = downloadRange === '0' ? 'Full Schedule Fleet Plan' : `Upcoming ${downloadRange} Day Fleet Plan`;
    const docTitle = `${title}_${format(new Date(), 'yyyy-MM-dd')}`;
    
    pdf.text(docTitle, 20, 20);
    yPosition = -30;

    let page = 1;
    while (heightLeft > 0) {
        pdf.addImage(imgData, 'PNG', 0, yPosition, pdfWidth, scaledCanvasHeight, undefined, 'FAST');
        heightLeft -= pdfHeight;
        
        if (heightLeft > 0) {
            pdf.addPage();
            yPosition -= pdfHeight;
        }
    }
    
    pdf.save(`${docTitle}.pdf`);
};

  const monthlyCalendarGrid = useMemo(() => {
    const start = startOfMonth(currentDate);
    const end = endOfMonth(currentDate);
    return eachDayOfInterval({ start, end });
  }, [currentDate]);

  const monthlyVehicleAllocation = useMemo(() => {
    if (!today || !processedSchedule || processedSchedule.length === 0) {
        return {};
    }
    const allocation: { [key: string]: { assignments: { team: string; vehicles: string; transportation: string }[] } } = {};
    
    monthlyCalendarGrid.forEach(day => {
      const dateStr = format(day, 'yyyy-MM-dd');
      allocation[dateStr] = { assignments: [] };
    });

    // Show all events in monthly view, regardless of transportation type
    const allEvents = processedSchedule.filter(e => isValid(e.fullCheckIn));
    
    allEvents.forEach(event => {
       const tripDays = eachDayOfInterval({ start: event.fullCheckIn, end: event.fullCheckOut });
        tripDays.forEach(dayOfTrip => {
            const dateStr = format(dayOfTrip, 'yyyy-MM-dd');

            if (allocation[dateStr]) {
                const teamAcronym = event.team.split(' ')[0];
                let teamAssignment = allocation[dateStr].assignments.find(a => a.team === teamAcronym);

                if (!teamAssignment) {
                    teamAssignment = { team: teamAcronym, vehicles: '', transportation: event.needsTransportation };
                    allocation[dateStr].assignments.push(teamAssignment);
                }
                
                // Handle different transportation types
                if (event.needsTransportation === 'Not Required') {
                    teamAssignment.vehicles = 'No Transport';
                } else if (event.needsTransportation === 'Charted') {
                    teamAssignment.vehicles = 'Charted';
                } else if (event.needsTransportation === 'Required' && event.assignedVehicles) {
                    const vehicleSummary = new Map<string, number>();
                    event.assignedVehicles.forEach(v => {
                        let vehicleType = 'Other';
                        if (v.startsWith('MACU Van')) vehicleType = 'MACU Van';
                        else if (v.startsWith('MACU Bus')) vehicleType = 'MACU Bus';
                        else if (v.startsWith('Rental')) vehicleType = 'Rental Van';
                        vehicleSummary.set(vehicleType, (vehicleSummary.get(vehicleType) || 0) + 1);
                    });
                    
                    const vehicleParts: string[] = [];
                    if (vehicleSummary.get('MACU Bus')) vehicleParts.push(`${vehicleSummary.get('MACU Bus')} Bus`);
                    if (vehicleSummary.get('MACU Van')) vehicleParts.push(`${vehicleSummary.get('MACU Van')} Van`);
                    if (vehicleSummary.get('Rental Van')) vehicleParts.push(`${vehicleSummary.get('Rental Van')} Rental`);

                    const existingVehicles = new Set(teamAssignment.vehicles.split(', ').filter(Boolean));
                    vehicleParts.forEach(part => existingVehicles.add(part));
                    
                    teamAssignment.vehicles = Array.from(existingVehicles).join(', ');
                }
            }
        });
    });
    
    return allocation;
  }, [processedSchedule, monthlyCalendarGrid, today]);

  if (!today) {
    return (
        <div className="flex justify-center items-center h-64">
            <p>Loading planner...</p>
        </div>
    );
  }
  
  return (
    <div className="space-y-8">
      <Card>
         <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <CardTitle>Daily Fleet Planner</CardTitle>
                    <CardDescription>Day-by-day view of vehicle assignments and transportation needs.</CardDescription>
                </div>
                 <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex items-center space-x-2">
                        <Switch id="show-all-days" checked={showAllDays} onCheckedChange={setShowAllDays} />
                        <Label htmlFor="show-all-days">Show All Days</Label>
                    </div>
                    <Select value={downloadRange} onValueChange={setDownloadRange}>
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Select range" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="14">Upcoming 14 Days</SelectItem>
                        <SelectItem value="30">Upcoming 30 Days</SelectItem>
                        <SelectItem value="60">Upcoming 60 Days</SelectItem>
                        <SelectItem value="120">Upcoming 120 Days</SelectItem>
                        <SelectItem value="0">Full Schedule</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button onClick={downloadPdf}><Download className="mr-2 h-4 w-4" /> Download Schedule</Button>
                </div>
            </div>
        </CardHeader>
        <CardContent>
             <div ref={plannerContentRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 bg-background p-4">
                {dailyAllocation.map((data) => (
                    <DailyCard 
                        key={data.date.toISOString()}
                        date={data.date}
                        events={data.events}
                        totalOwnedVans={fleet.totalOwnedVans}
                    />
                ))}
            </div>
            {dailyAllocation.length === 0 && <p className="text-muted-foreground p-4">No events scheduled in the selected timeframe.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Monthly Fleet Planner</CardTitle>
            <CardDescription>Monthly vehicle allocation schedule with transportation status.</CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={goToPreviousMonth}>
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-lg font-semibold w-32 text-center">
                    {format(currentDate, 'MMMM yyyy')}
                </span>
                <Button variant="outline" size="icon" onClick={goToNextMonth}>
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 border-t border-l">
              {dayHeaders.map(day => (
                  <div key={day} className="p-2 border-b border-r text-center font-semibold text-sm bg-muted/50">{day}</div>
              ))}
              {Array.from({ length: (monthlyCalendarGrid[0]?.getDay() ?? 0) }).map((_, i) => (
                  <div key={`empty-${i}`} className="border-b border-r bg-muted/20"></div>
              ))}
              {monthlyCalendarGrid.map(day => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const allocation = monthlyVehicleAllocation[dateStr];
                  const isToday = today ? isSameDay(day, today) : false;
                  
                  return (
                      <div key={dateStr} className={cn("h-48 border-b border-r p-1 flex flex-col relative text-xs", isToday ? "bg-blue-50" : "")}>
                         <div className={cn("font-semibold text-right pr-1", isToday ? "text-primary font-bold" : "text-muted-foreground")}>
                              {format(day, 'd')}
                          </div>
                          <div className="flex-grow space-y-1 overflow-y-auto mt-1 text-[10px] leading-tight">
                              <TooltipProvider>
                             {allocation && allocation.assignments.map((assign, index) => {
                                  const teamColor = teamColors[assign.team] || '#A1A1AA';
                                  let displayText = assign.vehicles;
                                  let bgOpacity = '20';
                                  
                                  // Style based on transportation type
                                  if (assign.transportation === 'Charted') {
                                      displayText = 'Charted';
                                      bgOpacity = '30';
                                  } else if (assign.transportation === 'Not Required') {
                                      displayText = 'Home Game';
                                      bgOpacity = '15';
                                  }
                                  
                                  return (
                                      <div key={index} className="px-1 py-0.5 rounded-sm" style={{ backgroundColor: `${teamColor}${bgOpacity}`}}>
                                          <Tooltip>
                                              <TooltipTrigger asChild>
                                                  <p className='truncate'>
                                                      <span className="font-bold" style={{ color: teamColor }}>{assign.team}:</span> 
                                                      <span className="text-gray-700 ml-1">{displayText}</span>
                                                  </p>
                                              </TooltipTrigger>
                                              <TooltipContent>
                                                  <p>{assign.team}: {displayText} ({assign.transportation})</p>
                                              </TooltipContent>
                                          </Tooltip>
                                      </div>
                                  )
                             })}
                             </TooltipProvider>
                          </div>
                      </div>
                  )
              })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}