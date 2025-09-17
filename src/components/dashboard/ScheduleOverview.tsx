"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Edit, Plus, Save, X, Filter, Calendar } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";

// Define the event interface based on the API response format
interface ScheduleEvent {
  id: string;
  rowId: number;
  team: string;
  'Date': string;
  'Time': string;
  'Opponent/Meet': string;
  'Location': string;
  'Distance': string;
  'DistanceNumeric'?: number;
  'Checkout Date': string;
  'Checkout Time': string;
  'Checkin Date': string;
  'Checkin Time': string;
  'Transportation': string;
}

interface ScheduleOverviewProps {
  className?: string;
}

export function ScheduleOverview({ className }: ScheduleOverviewProps) {
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<ScheduleEvent>>({});
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newEventData, setNewEventData] = useState<Partial<ScheduleEvent>>({});
  
  // Filter states
  const [selectedTeam, setSelectedTeam] = useState<string>('all');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [searchTerm, setSearchTerm] = useState('');
  
  const { toast } = useToast();

  // Fetch all schedule data on component mount
  useEffect(() => {
    fetchAllSchedules();
  }, []);

  const fetchAllSchedules = async () => {
    try {
      setLoading(true);
      console.log('🔄 Fetching all schedules...');
      
      const response = await fetch('/api/schedule');
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to fetch schedules');
      }
      
      if (result.success && result.data) {
        console.log(`✅ Loaded ${result.data.length} events from ${result.meta.teamsProcessed} teams`);
        setEvents(result.data);
      } else {
        console.warn('⚠️ No schedule data received');
        setEvents([]);
      }
    } catch (error: any) {
      console.error('❌ Error fetching schedules:', error);
      toast({
        title: "Fetch Failed",
        description: error.message || "Failed to load schedule data",
        variant: "destructive",
      });
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  // Get unique teams for filter dropdown
  const uniqueTeams = useMemo(() => {
    const teams = [...new Set(events.map(event => event.team))].sort();
    return teams;
  }, [events]);

  // Filter events based on selected criteria
  const filteredEvents = useMemo(() => {
    let filtered = [...events];

    // Filter by team
    if (selectedTeam !== 'all') {
      filtered = filtered.filter(event => event.team === selectedTeam);
    }

    // Filter by search term (opponent, location)
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(event => 
        event['Opponent/Meet'].toLowerCase().includes(term) ||
        event['Location'].toLowerCase().includes(term)
      );
    }

    // Filter by date range
    if (dateRange.start || dateRange.end) {
      filtered = filtered.filter(event => {
        const eventDate = event['Date'];
        if (!eventDate || eventDate.toLowerCase() === 'tbd') return false;
        
        try {
          const date = new Date(eventDate);
          if (isNaN(date.getTime())) return false;
          
          const dateStr = format(date, 'yyyy-MM-dd');
          
          if (dateRange.start && dateStr < dateRange.start) return false;
          if (dateRange.end && dateStr > dateRange.end) return false;
          
          return true;
        } catch {
          return false;
        }
      });
    }

    return filtered.sort((a, b) => {
      // Sort by date, then by team
      const dateA = new Date(a['Date']).getTime() || 0;
      const dateB = new Date(b['Date']).getTime() || 0;
      
      if (dateA !== dateB) return dateA - dateB;
      return a.team.localeCompare(b.team);
    });
  }, [events, selectedTeam, searchTerm, dateRange]);

  // Handle inline editing
  const startEdit = (event: ScheduleEvent) => {
    setEditingId(event.id);
    setEditData({ ...event });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditData({});
  };

  const saveEdit = async () => {
    if (!editingId || !editData.team || !editData.rowId) return;

    try {
      console.log('💾 Saving edit:', editData);
      
      const response = await fetch(`/api/schedule/${editData.team}/${editData.rowId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to update event');
      }

      if (result.success) {
        // Update the local state with the returned data
        setEvents(prev => prev.map(event => 
          event.id === editingId ? result.data : event
        ));
        
        setEditingId(null);
        setEditData({});
        
        toast({
          title: "Success",
          description: "Event updated successfully",
        });
      }
    } catch (error: any) {
      console.error('❌ Error saving edit:', error);
      toast({
        title: "Update Failed",
        description: error.message || "Failed to update event",
        variant: "destructive",
      });
    }
  };

  // Handle adding new event
  const addNewEvent = async () => {
    if (!newEventData.team) {
      toast({
        title: "Validation Error",
        description: "Team is required",
        variant: "destructive",
      });
      return;
    }

    try {
      console.log('➕ Adding new event:', newEventData);
      
      const response = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEventData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to add event');
      }

      if (result.success) {
        // Add the new event to local state
        setEvents(prev => [...prev, result.data]);
        
        // Reset form and close modal
        setNewEventData({});
        setIsAddModalOpen(false);
        
        toast({
          title: "Success",
          description: "Event added successfully",
        });
      }
    } catch (error: any) {
      console.error('❌ Error adding event:', error);
      toast({
        title: "Add Failed",
        description: error.message || "Failed to add event",
        variant: "destructive",
      });
    }
  };

  // Render editable cell
  const renderEditableCell = (event: ScheduleEvent, field: keyof ScheduleEvent, type: 'text' | 'select' = 'text') => {
    const isEditing = editingId === event.id;
    const value = isEditing ? (editData[field] as string) || '' : (event[field] as string) || '';

    if (!isEditing) {
      return <span className="px-2 py-1">{value || '-'}</span>;
    }

    if (type === 'select' && field === 'Transportation') {
      return (
        <Select 
          value={value} 
          onValueChange={(newValue) => setEditData(prev => ({ ...prev, [field]: newValue }))}
        >
          <SelectTrigger className="h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Required">Required</SelectItem>
            <SelectItem value="Not Required">Not Required</SelectItem>
            <SelectItem value="Charted">Charted</SelectItem>
          </SelectContent>
        </Select>
      );
    }

    return (
      <Input
        value={value}
        onChange={(e) => setEditData(prev => ({ ...prev, [field]: e.target.value }))}
        className="h-8"
        placeholder={field.toString()}
      />
    );
  };

  if (loading) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>Schedule Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <span className="ml-2">Loading schedule data...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Schedule Overview</CardTitle>
          <div className="flex gap-2">
            <Button onClick={fetchAllSchedules} variant="outline" size="sm">
              <Calendar className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Event
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Add New Event</DialogTitle>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-4 py-4">
                  <div>
                    <Label htmlFor="team">Team *</Label>
                    <Select 
                      value={newEventData.team || ''} 
                      onValueChange={(value) => setNewEventData(prev => ({ ...prev, team: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select team" />
                      </SelectTrigger>
                      <SelectContent>
                        {uniqueTeams.map(team => (
                          <SelectItem key={team} value={team}>{team}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="date">Date</Label>
                    <Input
                      id="date"
                      type="date"
                      value={newEventData['Date'] || ''}
                      onChange={(e) => {
                        const date = e.target.value ? format(new Date(e.target.value), 'MM/dd/yyyy') : '';
                        setNewEventData(prev => ({ ...prev, 'Date': date }));
                      }}
                    />
                  </div>
                  <div>
                    <Label htmlFor="time">Time</Label>
                    <Input
                      id="time"
                      placeholder="e.g., 6:00 PM"
                      value={newEventData['Time'] || ''}
                      onChange={(e) => setNewEventData(prev => ({ ...prev, 'Time': e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="opponent">Opponent/Meet</Label>
                    <Input
                      id="opponent"
                      placeholder="e.g., Tabor (Kan.)"
                      value={newEventData['Opponent/Meet'] || ''}
                      onChange={(e) => setNewEventData(prev => ({ ...prev, 'Opponent/Meet': e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="location">Location</Label>
                    <Input
                      id="location"
                      placeholder="e.g., Point Lookout, Mo."
                      value={newEventData['Location'] || ''}
                      onChange={(e) => setNewEventData(prev => ({ ...prev, 'Location': e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="distance">Distance</Label>
                    <Input
                      id="distance"
                      type="number"
                      placeholder="e.g., 455"
                      value={newEventData['Distance'] || ''}
                      onChange={(e) => setNewEventData(prev => ({ ...prev, 'Distance': e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="checkoutDate">Checkout Date</Label>
                    <Input
                      id="checkoutDate"
                      type="date"
                      value={newEventData['Checkout Date'] || ''}
                      onChange={(e) => {
                        const date = e.target.value ? format(new Date(e.target.value), 'MM/dd/yyyy') : '';
                        setNewEventData(prev => ({ ...prev, 'Checkout Date': date }));
                      }}
                    />
                  </div>
                  <div>
                    <Label htmlFor="checkoutTime">Checkout Time</Label>
                    <Input
                      id="checkoutTime"
                      placeholder="e.g., 4:00 PM"
                      value={newEventData['Checkout Time'] || ''}
                      onChange={(e) => setNewEventData(prev => ({ ...prev, 'Checkout Time': e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="checkinDate">Checkin Date</Label>
                    <Input
                      id="checkinDate"
                      type="date"
                      value={newEventData['Checkin Date'] || ''}
                      onChange={(e) => {
                        const date = e.target.value ? format(new Date(e.target.value), 'MM/dd/yyyy') : '';
                        setNewEventData(prev => ({ ...prev, 'Checkin Date': date }));
                      }}
                    />
                  </div>
                  <div>
                    <Label htmlFor="checkinTime">Checkin Time</Label>
                    <Input
                      id="checkinTime"
                      placeholder="e.g., 8:30 PM"
                      value={newEventData['Checkin Time'] || ''}
                      onChange={(e) => setNewEventData(prev => ({ ...prev, 'Checkin Time': e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="transportation">Transportation</Label>
                    <Select 
                      value={newEventData['Transportation'] || ''} 
                      onValueChange={(value) => setNewEventData(prev => ({ ...prev, 'Transportation': value }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select transportation" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Required">Required</SelectItem>
                        <SelectItem value="Not Required">Not Required</SelectItem>
                        <SelectItem value="Charted">Charted</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setIsAddModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={addNewEvent}>
                    Add Event
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Filters */}
        <div className="flex flex-wrap gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4" />
            <span className="text-sm font-medium">Filters:</span>
          </div>
          
          <div className="flex items-center gap-2">
            <Label htmlFor="teamFilter" className="text-sm">Team:</Label>
            <Select value={selectedTeam} onValueChange={setSelectedTeam}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Teams</SelectItem>
                {uniqueTeams.map(team => (
                  <SelectItem key={team} value={team}>{team}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="search" className="text-sm">Search:</Label>
            <Input
              id="search"
              placeholder="Opponent or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-48"
            />
          </div>

          <div className="flex items-center gap-2">
            <Label className="text-sm">Date Range:</Label>
            <Input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
              className="w-36"
            />
            <span className="text-sm">to</span>
            <Input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
              className="w-36"
            />
          </div>

          {(selectedTeam !== 'all' || searchTerm || dateRange.start || dateRange.end) && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => {
                setSelectedTeam('all');
                setSearchTerm('');
                setDateRange({ start: '', end: '' });
              }}
            >
              Clear Filters
            </Button>
          )}
        </div>

        {/* Results Summary */}
        <div className="mb-4">
          <p className="text-sm text-gray-600">
            Showing {filteredEvents.length} of {events.length} events
            {selectedTeam !== 'all' && ` for ${selectedTeam}`}
          </p>
        </div>

        {/* Schedule Table */}
        {filteredEvents.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            {events.length === 0 ? 'No schedule data available' : 'No events match the current filters'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-200">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Team</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Date</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Time</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Opponent/Meet</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Location</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Distance</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Checkout Date</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Checkout Time</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Checkin Date</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Checkin Time</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Transportation</th>
                  <th className="border border-gray-200 px-3 py-2 text-left text-sm font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((event) => (
                  <tr key={event.id} className="hover:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-2 text-sm font-medium">
                      {event.team}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Date')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Time')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Opponent/Meet')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Location')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Distance')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Checkout Date')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Checkout Time')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Checkin Date')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Checkin Time')}
                    </td>
                    <td className="border border-gray-200 px-1 py-2 text-sm">
                      {renderEditableCell(event, 'Transportation', 'select')}
                    </td>
                    <td className="border border-gray-200 px-3 py-2 text-sm">
                      {editingId === event.id ? (
                        <div className="flex gap-1">
                          <Button size="sm" variant="outline" onClick={saveEdit}>
                            <Save className="h-3 w-3" />
                          </Button>
                          <Button size="sm" variant="outline" onClick={cancelEdit}>
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => startEdit(event)}>
                          <Edit className="h-3 w-3" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
