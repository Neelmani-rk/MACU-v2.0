"use client";

import * as React from "react";
import {
  ColumnDef,
  ColumnFiltersState,
  SortingState,
  VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  FilterFn,
} from "@tanstack/react-table";
import { format, isValid, isSameDay, isBefore, startOfToday, isWithinInterval, startOfDay, eachDayOfInterval } from "date-fns";
import { DateRange } from "react-day-picker";
import { Calendar as CalendarIcon, Save, Pencil, MoreHorizontal, PlusCircle, X as ClearIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import type { ScheduleEvent } from "@/lib/types";
import { useSchedule } from "@/contexts/schedule-context";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ScrollArea, ScrollBar } from "../ui/scroll-area";
import { Switch } from "@/components/ui/switch";


const TeamCell = ({ team, color }: { team: string, color: string }) => {
  try {
    return (
      <div className="flex items-center">
        <span className="h-2 w-2 rounded-full mr-2 shrink-0" style={{ backgroundColor: color }}></span>
        <div className="font-medium">{team || 'Unknown Team'}</div>
      </div>
    );
  } catch (error) {
    console.error('Error rendering TeamCell:', error);
    return <div className="font-medium">{team || 'Unknown Team'}</div>;
  }
};

const combineDateAndTime = (date: Date, time: string): Date => {
    try {
        if (!date || !time || time.toLowerCase() === "tba" || time.toLowerCase() === "tbd") {
            return date || new Date();
        }
        const timeParts = time.match(/(\d{1,2}):(\d{2})\s?(AM|PM)?/i);
        if (timeParts) {
            let hours = parseInt(timeParts[1], 10);
            const minutes = parseInt(timeParts[2], 10);
            const ampm = timeParts[3];

            if (ampm && ampm.toLowerCase() === 'pm' && hours < 12) {
                hours += 12;
            }
            if (ampm && ampm.toLowerCase() === 'am' && hours === 12) { // Midnight case
                hours = 0;
            }
            
            const newDate = new Date(date);
            newDate.setHours(hours, minutes, 0, 0);
            return newDate;
        }
        return date;
    } catch (error) {
        console.error('Error combining date and time:', error);
        return date || new Date();
    }
}

const EditableCell = ({
    getValue,
    row,
    column,
    updateData,
    isEditing,
}: {
    getValue: () => any,
    row: { original: ScheduleEvent },
    column: { id: string },
    updateData: (id: string, field: string, value: any) => void,
    isEditing: boolean,
}) => {
    const initialValue = getValue();
    const [value, setValue] = React.useState(initialValue);
    const isDateColumn = ['date', 'checkIn', 'checkOut'].includes(column.id);

    const onBlur = () => {
         if (['time', 'checkInTime', 'checkOutTime'].includes(column.id)) {
             if (!/^\d{1,2}:\d{2}\s(AM|PM)$/i.test(value) && value.toLowerCase() !== 'tbd' && value.toLowerCase() !== 'tba') {
                 setValue(initialValue);
                 return;
             }
             updateData(row.original.id, column.id, value);
         } else if (column.id === 'distance') {
             updateData(row.original.id, column.id, Number(value));
         } else if (!isDateColumn) {
             updateData(row.original.id, column.id, value);
         }
    };

    const handleDateSelect = (selectedDate?: Date) => {
        if (selectedDate) {
            setValue(selectedDate);
            updateData(row.original.id, column.id, selectedDate);
        }
    }


    React.useEffect(() => {
        setValue(initialValue);
    }, [initialValue]);

    if (!isEditing) {
        if (isDateColumn) {
            return isValid(new Date(value)) ? format(new Date(value), "MM/dd/yy") : "TBD";
        }
        if (column.id === 'distance') {
            return value > 0 ? `${value} mi` : "Home";
        }
         if (column.id === 'needsTransportation') {
            const status = getValue() as ScheduleEvent['needsTransportation'];
            return (
                <Badge
                    variant={
                        status === 'Required' ? 'default' :
                        status === 'Charted' ? 'success' :
                        'secondary'
                    }
                     className={cn(
                        "text-xs",
                        status === 'Required' ? "bg-blue-500 hover:bg-blue-600" : "",
                        status === 'Charted' ? "bg-green-500 hover:bg-green-600" : ""
                    )}
                >
                    {status}
                </Badge>
            );
        }
        return <div className="px-1 py-2">{String(value || 'TBD')}</div>;
    }
    
    if (isDateColumn) {
        return (
             <Popover>
                <PopoverTrigger asChild>
                    <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !value && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {value ? format(new Date(value), "MM/dd/yy") : <span>Pick a date</span>}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                    <Calendar
                        mode="single"
                        selected={new Date(value)}
                        onSelect={handleDateSelect}
                        initialFocus
                    />
                </PopoverContent>
            </Popover>
        )
    }

    if (column.id === 'needsTransportation') {
        return (
            <Select onValueChange={(val) => updateData(row.original.id, column.id, val)} value={value}>
                <SelectTrigger>
                    <SelectValue placeholder="Select Status" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="Not Required">Not Required</SelectItem>
                    <SelectItem value="Required">Required</SelectItem>
                    <SelectItem value="Charted">Charted</SelectItem>
                </SelectContent>
            </Select>
        );
    }

    return (
        <Input
            value={String(value || '')}
            onChange={(e) => setValue(e.target.value)}
            onBlur={onBlur}
            className="h-8 w-full"
        />
    );
};


const AddEventForm = ({ onSave, onCancel }: { onSave: (event: Partial<ScheduleEvent>) => void, onCancel: () => void }) => {
    const [newEvent, setNewEvent] = React.useState<Partial<ScheduleEvent>>({
        team: '',
        date: new Date(),
        time: '12:00 PM',
        opponent: '',
        location: '',
        distance: 0,
        checkIn: new Date(),
        checkInTime: '12:00 PM',
        checkOut: new Date(),
        checkOutTime: '12:00 PM',
        needsTransportation: 'Not Required',
    });
    const { teamConfig } = useSchedule();

    const handleChange = (field: keyof ScheduleEvent, value: any) => {
        setNewEvent(prev => ({ ...prev, [field]: value }));
    };
    
    const handleSave = () => {
        onSave(newEvent);
    }

    return (
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="team" className="text-right">Team</Label>
             <Select onValueChange={(value) => handleChange('team', value)} value={newEvent.team}>
                 <SelectTrigger className="col-span-3">
                     <SelectValue placeholder="Select a team" />
                 </SelectTrigger>
                 <SelectContent>
                    {teamConfig.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                 </SelectContent>
             </Select>
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="opponent" className="text-right">Opponent</Label>
            <Input id="opponent" value={newEvent.opponent} onChange={e => handleChange('opponent', e.target.value)} className="col-span-3" />
          </div>
           <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="location" className="text-right">Location</Label>
            <Input id="location" value={newEvent.location} onChange={e => handleChange('location', e.target.value)} className="col-span-3" />
          </div>
           <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="distance" className="text-right">Distance</Label>
            <Input id="distance" type="number" value={newEvent.distance} onChange={e => handleChange('distance', e.target.value)} className="col-span-3" />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
             <Label htmlFor="date" className="text-right">Date</Label>
             <Input id="date" type="date" value={newEvent.date ? format(newEvent.date, 'yyyy-MM-dd') : ''} onChange={e => handleChange('date', new Date(e.target.value))} className="col-span-3" />
          </div>
           <div className="grid grid-cols-4 items-center gap-4">
             <Label htmlFor="time" className="text-right">Time</Label>
             <Input id="time" type="time" value={newEvent.time} onChange={e => handleChange('time', e.target.value)} className="col-span-3" />
          </div>
            <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="needsTransportation" className="text-right">Transportation</Label>
                <Select onValueChange={(value) => handleChange('needsTransportation', value as any)} value={newEvent.needsTransportation}>
                    <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Select Status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Not Required">Not Required</SelectItem>
                        <SelectItem value="Required">Required</SelectItem>
                        <SelectItem value="Charted">Charted</SelectItem>
                    </SelectContent>
                </Select>
            </div>
          <DialogFooter>
              <Button variant="outline" onClick={onCancel}>Cancel</Button>
              <Button onClick={handleSave}>Save Event</Button>
          </DialogFooter>
        </div>
    );
}

const dateBetweenFilterFn: FilterFn<any> = (row, columnId, value) => {
    const eventCheckIn = startOfDay(row.original.fullCheckIn);
    const eventCheckOut = startOfDay(row.original.fullCheckOut);
    const filterValue = value as DateRange | undefined;

    if (!filterValue || !filterValue.from) {
        return true; // No filter applied if no date is selected
    }

    const from = startOfDay(filterValue.from);
    
    if (!filterValue.to) {
        return isWithinInterval(from, {start: eventCheckIn, end: eventCheckOut});
    }
    
    const to = startOfDay(filterValue.to);

    const eventIsInRange = isWithinInterval(from, { start: eventCheckIn, end: eventCheckOut }) ||
                           isWithinInterval(to, { start: eventCheckIn, end: eventCheckOut }) ||
                           isWithinInterval(eventCheckIn, { start: from, end: to }) ||
                           isWithinInterval(eventCheckOut, { start: from, end: to });
                           
    return eventIsInRange;
};


const teamFilterFn: FilterFn<any> = (row, columnId, value) => {
    if (!value || value.length === 0) {
        return true;
    }
    const team = row.getValue(columnId) as string;
    return value.includes(team);
};

export function ScheduleTable() {
  const { scheduleData, setScheduleData, addScheduleEvent, isLoading, isConnected } = useSchedule();
  const [data, setData] = React.useState(scheduleData || []);
  const [isEditing, setIsEditing] = React.useState(false);
  const [sorting, setSorting] = React.useState<SortingState>([{ id: 'date', desc: false }]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState({});
  const [showPastEvents, setShowPastEvents] = React.useState(false);
  const [isAddEventOpen, setIsAddEventOpen] = React.useState(false);
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>();
  
  // Team colors mapping
  const teamColors: { [key: string]: string } = {
    'VB': '#3B82F6',     // Blue
    'WSOC': '#10B981',   // Green
    'R-WSOC': '#F59E0B', // Amber
    'MSOC': '#EF4444',   // Red
    'R-MSOC': '#8B5CF6', // Purple
    'D-MSOC': '#06B6D4', // Cyan
    'XC-T&F': '#84CC16', // Lime
    'MBB': '#F97316',    // Orange
    'JV-MBB': '#EC4899', // Pink
    'WBB': '#6366F1',    // Indigo
    'R-WBB': '#FFA500',  // Orange
  };

  const safeScheduleData = scheduleData || [];
  
  const tableData = React.useMemo(() => {
    try {
      let filteredSchedule = isEditing ? data : safeScheduleData;
      if (!showPastEvents) {
          const today = startOfToday();
          filteredSchedule = filteredSchedule.filter(event => {
            if (!event.date) return true;
            const eventDate = new Date(event.date);
            return eventDate >= today;
          });
      }
      return filteredSchedule;
    } catch (error) {
      console.error('Error filtering table data:', error);
      return safeScheduleData;
    }
  }, [safeScheduleData, data, isEditing, showPastEvents]);


  React.useEffect(() => {
    setData(safeScheduleData);
  }, [safeScheduleData]);

  const updateData = (eventId: string, field: string, value: any) => {
    setData(prev =>
      prev.map(event =>
        event.id === eventId ? { ...event, [field]: value } : event
      )
    );
  };

  const handleSave = async () => {
    if (!isConnected) {
      toast({
        title: "Connection Error",
        description: "Not connected to Google Sheets. Cannot save changes.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    const updatedDataWithRecalculatedDates = data.map(event => {
        const fullCheckIn = combineDateAndTime(new Date(event.checkIn), event.checkInTime);
        const fullCheckOut = combineDateAndTime(new Date(event.checkOut), event.checkOutTime);
        return { ...event, fullCheckIn, fullCheckOut };
    });

    try {
        await setScheduleData(updatedDataWithRecalculatedDates);
        setIsEditing(false);
        toast({
            title: "Changes Saved",
            description: "Your schedule has been successfully updated in Google Sheets.",
            variant: "default",
        });
    } catch (error) {
        toast({
            title: "Save Error",
            description: "Could not save schedule to Google Sheets.",
            variant: "destructive",
        });
    } finally {
        setIsSaving(false);
    }
  };
  
  const handleAddNewEvent = async (event: Partial<ScheduleEvent>) => {
      if (!isConnected) {
        toast({
          title: "Connection Error", 
          description: "Not connected to Google Sheets. Cannot add events.",
          variant: "destructive",
        });
        return;
      }
      
      try {
        await addScheduleEvent(event);
        setIsAddEventOpen(false);
        toast({
            title: "Event Added",
            description: "The new event has been added to your schedule.",
            variant: "default",
        });
      } catch (error) {
        toast({
          title: "Add Event Error",
          description: "Could not add event to Google Sheets.",
          variant: "destructive",
        });
      }
  }

  const handleEditToggle = () => {
    if (isEditing) {
      setData(scheduleData);
    }
    setIsEditing(!isEditing);
  };

  const columns = React.useMemo<ColumnDef<ScheduleEvent>[]>(() => [
        {
          accessorKey: "team",
          header: "Team",
          cell: ({ row }) => {
            const teamName = row.getValue("team") as string;
            return <TeamCell team={teamName} color={teamColors[teamName] || '#A1A1AA'} />
          },
          filterFn: teamFilterFn,
          size: 150,
        },
        {
          accessorKey: "date",
          header: "Date",
          cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
          filterFn: dateBetweenFilterFn,
          sortingFn: 'datetime',
          size: 110,
        },
        {
          accessorKey: "time",
          header: "Time",
          cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
          size: 100,
        },
        {
          accessorKey: "opponent",
          header: "Opponent/Meet",
          cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
          size: 180,
        },
        {
          accessorKey: "location",
          header: "Location",
          cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
          size: 180,
        },
        {
          accessorKey: "distance",
          header: "Distance",
          cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
          size: 90,
        },
        {
            accessorKey: "checkIn",
            header: "Checkout Date",
            cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
            size: 110,
        },
        {
            accessorKey: "checkInTime",
            header: "Checkout Time",
            cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
            size: 100,
        },
        {
            accessorKey: "checkOut",
            header: "Checkin Date",
            cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
            size: 110,
        },
        {
            accessorKey: "checkOutTime",
            header: "Checkin Time",
            cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
            size: 100,
        },
        {
          accessorKey: "needsTransportation",
          header: "Transportation",
          cell: (props) => <EditableCell {...props} updateData={updateData} isEditing={isEditing} />,
          size: 130,
        },
        {
          id: "actions",
          enableHiding: false,
          cell: ({ row }) => {
            const event = row.original;
            return (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0">
                    <span className="sr-only">Open menu</span>
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => navigator.clipboard.writeText(String(event.id))}
                  >
                    Copy event ID
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            );
          },
          size: 60,
        },
      ], [isEditing, teamColors]);

  const table = useReactTable({
    data: tableData,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
    initialState: {
      pagination: {
        pageSize: 100,
      },
      columnVisibility: {
          // You can hide columns by default here
      }
    },
    meta: {
        updateData,
    }
  });
  
  const uniqueTeams = React.useMemo(() => {
    const teams = new Set(scheduleData.map(event => event.team));
    return Array.from(teams).sort();
  }, [scheduleData]);

  const selectedTeams = (table.getColumn("team")?.getFilterValue() as string[]) ?? [];

  const { teamEventModifiers, teamModifierStyles } = React.useMemo(() => {
    const modifiers: { [key: string]: Date[] } = {};
    const styles: { [key: string]: React.CSSProperties } = {};
  
    scheduleData.forEach(event => {
      const teamKey = event.team; 
      const color = teamColors[teamKey];
  
      if (color && event.fullCheckIn && event.fullCheckOut && isValid(event.fullCheckIn) && isValid(event.fullCheckOut)) {
        if (!modifiers[teamKey]) {
          modifiers[teamKey] = [];
          styles[teamKey] = { '--team-dot-color': color } as React.CSSProperties;
        }
        
        const tripDays = eachDayOfInterval({ start: event.fullCheckIn, end: event.fullCheckOut });
        tripDays.forEach(day => {
            const dayStart = startOfDay(day);
            if (!modifiers[teamKey].find(d => isSameDay(d, dayStart))) {
                modifiers[teamKey].push(dayStart);
            }
        })
      }
    });
  
    return { teamEventModifiers: modifiers, teamModifierStyles: styles };
  }, [scheduleData, teamColors]);

  React.useEffect(() => {
    table.getColumn('date')?.setFilterValue(dateRange)
  }, [dateRange, table]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading schedule data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex items-center py-4 gap-2 flex-wrap">
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-[280px] justify-start text-left font-normal">
                    <span>{selectedTeams.length === 0 ? "Filter by team..." : selectedTeams.length > 2 ? `${selectedTeams.length} teams selected` : selectedTeams.join(', ')}</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-[280px]" align="start">
                <DropdownMenuLabel>Filter by Team</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {uniqueTeams.map(team => (
                     <DropdownMenuCheckboxItem
                        key={team}
                        checked={selectedTeams.includes(team)}
                        onCheckedChange={(checked) => {
                            const currentTeams = selectedTeams;
                            const newTeams = checked
                                ? [...currentTeams, team]
                                : currentTeams.filter(t => t !== team);
                            table.getColumn("team")?.setFilterValue(newTeams.length > 0 ? newTeams : undefined);
                        }}
                    >
                        <div className="whitespace-nowrap">{team}</div>
                    </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
            <PopoverTrigger asChild>
                <Button variant={"outline"} className={cn("w-[280px] justify-start text-left font-normal", !dateRange && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                     {dateRange?.from ? (
                        dateRange.to ? (
                            <>
                            {format(dateRange.from, "LLL dd, y")} -{" "}
                            {format(dateRange.to, "LLL dd, y")}
                            </>
                        ) : (
                            format(dateRange.from, "LLL dd, y")
                        )
                        ) : (
                        <span>Pick a date range</span>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                    mode="range"
                    selected={dateRange}
                    onSelect={setDateRange}
                    initialFocus
                    className="rounded-lg border shadow-sm"
                    modifiers={teamEventModifiers}
                    modifiersStyles={teamModifierStyles}
                />
            </PopoverContent>
        </Popover>
        {dateRange && <Button variant="ghost" onClick={() => setDateRange(undefined)}><ClearIcon className="mr-2 h-4 w-4"/>Clear</Button>}

        <div className="flex items-center space-x-2 ml-auto">
            <Label htmlFor="show-past">Show Past Events</Label>
            <Switch id="show-past" checked={showPastEvents} onCheckedChange={setShowPastEvents} />
        </div>

         <div className="flex gap-2">
            <Dialog open={isAddEventOpen} onOpenChange={setIsAddEventOpen}>
                <DialogTrigger asChild>
                    <Button variant="outline"><PlusCircle className="mr-2 h-4 w-4" /> Add Event</Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add New Schedule Event</DialogTitle>
                    </DialogHeader>
                    <AddEventForm onSave={handleAddNewEvent} onCancel={() => setIsAddEventOpen(false)} />
                </DialogContent>
            </Dialog>
            {isEditing && (
                 <Button variant="outline" onClick={handleEditToggle} disabled={isSaving}>
                    Cancel
                </Button>
            )}
            {isEditing ? (
                 <Button onClick={handleSave} disabled={isSaving}>
                    <Save className="mr-2 h-4 w-4" />
                    {isSaving ? "Saving..." : "Save Changes"}
                </Button>
            ) : (
                <Button onClick={handleEditToggle}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit Schedule
                </Button>
            )}
        </div>
      </div>
      <ScrollArea className="w-full whitespace-nowrap rounded-md border">
        <div className="min-w-max">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    return (
                      <TableHead 
                        key={header.id} 
                        style={{
                          width: header.getSize() !== 150 ? `${header.getSize()}px` : undefined,
                          minWidth: header.getSize() !== 150 ? `${header.getSize()}px` : undefined
                        }}
                        className="whitespace-nowrap bg-muted/50"
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && "selected"}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell 
                        key={cell.id} 
                        className="whitespace-nowrap"
                        style={{
                          width: cell.column.getSize() !== 150 ? `${cell.column.getSize()}px` : undefined,
                          minWidth: cell.column.getSize() !== 150 ? `${cell.column.getSize()}px` : undefined
                        }}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={table.getAllColumns().length}
                    className="h-24 text-center"
                  >
                    {!isConnected 
                      ? "No Google Sheets connection. Using sample data or connect to see your actual schedule."
                      : "No results. Check your Google Sheet for data or clear filters."
                    }
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <ScrollBar orientation="horizontal" />
       </ScrollArea>
       <div className="flex items-center justify-end space-x-2 py-4">
        {table.getPageCount() > 1 && table.getState().pagination.pageSize < table.getRowCount() && (
            <>
                <Button
                variant="outline"
                size="sm"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                >
                Previous
                </Button>
                <Button
                variant="outline"
                size="sm"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                >
                Next
                </Button>
            </>
        )}
      </div>
    </div>
  );
}