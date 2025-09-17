"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format, isWithinInterval, startOfDay } from 'date-fns';
import { cn } from "@/lib/utils";
import type { ScheduleEvent } from "@/lib/types";
import { Car, Bus, Home, Truck } from "lucide-react";
import { useSchedule } from "@/contexts/schedule-context";

interface DailyCardProps {
    date: Date;
    events: ScheduleEvent[];
    totalOwnedVans: number;
}

export function DailyCard({ date, events, totalOwnedVans }: DailyCardProps) {
    const { rentalRates, teamColors, schedule } = useSchedule();
    
    const dayStart = startOfDay(date);
    
    // Only count events that require actual vehicle allocation
    const eventsRequiringVehicles = schedule.filter(event => 
        event.needsTransportation === 'Required' &&
        isWithinInterval(dayStart, { start: startOfDay(event.fullCheckIn), end: startOfDay(event.fullCheckOut) })
    );

    const vansOnDay = eventsRequiringVehicles.reduce((sum, event) => sum + (event.assignedVehicles?.filter(v => v.includes("Van")).length || 0), 0);
    const busOnDay = eventsRequiringVehicles.some(event => event.assignedVehicles?.some(v => v.startsWith("MACU Bus")));
    const rentalsOnDay = eventsRequiringVehicles.reduce((sum, event) => sum + (event.assignedVehicles?.filter(v => v.startsWith("Rental")).length || 0), 0);
    const costForDay = rentalsOnDay * rentalRates.enterpriseDaily;

    const isSufficient = rentalsOnDay === 0;

    // Separate events by transportation type
    const requiredEvents = events.filter(e => e.needsTransportation === 'Required');
    const chartedEvents = events.filter(e => e.needsTransportation === 'Charted');
    const notRequiredEvents = events.filter(e => e.needsTransportation === 'Not Required');

    return (
        <Card className={cn("h-full flex flex-col w-full min-w-[300px]", isSufficient ? "" : "border-destructive/50")}>
            <CardHeader className="pb-2">
                <div className="flex justify-between items-center">
                    <CardTitle className="text-base font-bold">{format(date, "EEE, MMM d")}</CardTitle>
                    <div className="flex items-center gap-2 text-sm">
                        {busOnDay && <Bus className="h-5 w-5 text-amber-600" />}
                        <div className="flex items-center gap-1">
                            <Car className="h-5 w-5" />
                            <span className="font-semibold">{vansOnDay}/{totalOwnedVans}</span>
                        </div>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="flex-grow flex flex-col pt-2">
                <div className="mb-2 text-center">
                    {isSufficient ? (
                        <Badge variant="secondary" className="w-full justify-center">Fleet Sufficient</Badge>
                    ) : (
                        <Badge variant="destructive" className="w-full justify-center">{rentalsOnDay} Rental(s) Needed</Badge>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">Est. Rental Cost: ${costForDay.toFixed(2)}</p>
                </div>
                
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Scheduled Events ({events.length})</p>
                
                <div className="space-y-2 flex-grow overflow-y-auto pr-1">
                    {/* Required Transportation Events */}
                    {requiredEvents.map(event => {
                         const teamAcronym = event.team.split(' ')[0];
                         const teamColor = teamColors[teamAcronym] || '#A1A1AA';
                         return (
                            <div key={event.id} className="p-2 border rounded-md" style={{ borderLeftColor: teamColor, borderLeftWidth: '4px' }}>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="font-semibold text-sm leading-tight">{teamAcronym}</p>
                                        <p className="text-xs text-muted-foreground">vs {event.opponent}</p>
                                    </div>
                                    <Badge variant="default" className="text-xs">Required</Badge>
                                </div>
                                <div className="text-xs text-muted-foreground mt-2 flex flex-wrap gap-1">
                                    {event.assignedVehicles?.map(van => (
                                        <Badge key={van} variant={van.startsWith('Rental') ? "destructive" : van.startsWith('MACU Bus') ? "default" : "outline"} className="px-1.5 py-0.5 text-[10px] leading-tight">
                                        {van}
                                        </Badge>
                                    ))}
                                </div>
                            </div>
                        )
                    })}

                    {/* Charted Transportation Events */}
                    {chartedEvents.map(event => {
                         const teamAcronym = event.team.split(' ')[0];
                         const teamColor = teamColors[teamAcronym] || '#A1A1AA';
                         return (
                            <div key={event.id} className="p-2 border rounded-md bg-purple-50" style={{ borderLeftColor: teamColor, borderLeftWidth: '4px' }}>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="font-semibold text-sm leading-tight">{teamAcronym}</p>
                                        <p className="text-xs text-muted-foreground">vs {event.opponent}</p>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <Truck className="h-3 w-3" />
                                        <Badge variant="secondary" className="text-xs bg-purple-200">Charted</Badge>
                                    </div>
                                </div>
                                <p className="text-xs text-purple-600 mt-1">External transportation arranged</p>
                            </div>
                        )
                    })}

                    {/* Not Required Transportation Events (Home Games) */}
                    {notRequiredEvents.map(event => {
                         const teamAcronym = event.team.split(' ')[0];
                         const teamColor = teamColors[teamAcronym] || '#A1A1AA';
                         return (
                            <div key={event.id} className="p-2 border rounded-md bg-green-50" style={{ borderLeftColor: teamColor, borderLeftWidth: '4px' }}>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="font-semibold text-sm leading-tight">{teamAcronym}</p>
                                        <p className="text-xs text-muted-foreground">vs {event.opponent}</p>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <Home className="h-3 w-3" />
                                        <Badge variant="secondary" className="text-xs bg-green-200">Home</Badge>
                                    </div>
                                </div>
                                <p className="text-xs text-green-600 mt-1">No transportation needed</p>
                            </div>
                        )
                    })}

                     {events.length === 0 && <div className="flex items-center justify-center h-full"><p className="text-xs text-muted-foreground text-center pt-4">No events scheduled for this day.</p></div>}
                </div>
            </CardContent>
        </Card>
    );
}
