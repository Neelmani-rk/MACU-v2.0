"use client";

import React, { useState, useEffect } from 'react';
import { RawScheduleEvent } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Edit, Save, X, RefreshCw } from 'lucide-react';

interface ScheduleTableProps {
  teamName: string;
}

interface EditingRow {
  rowIndex: number;
  data: Partial<RawScheduleEvent>;
}

export default function ScheduleTable({ teamName }: ScheduleTableProps) {
  const [scheduleData, setScheduleData] = useState<RawScheduleEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingRow, setEditingRow] = useState<EditingRow | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  // Fetch schedule data
  const fetchScheduleData = async () => {
    try {
      setIsLoading(true);
      console.log(`🔍 Fetching schedule for team: ${teamName}`);
      
      const response = await fetch(`/api/schedule/${encodeURIComponent(teamName)}`);
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to fetch schedule data');
      }
      
      console.log(`✅ Fetched ${result.data.length} rows for ${teamName}`);
      setScheduleData(result.data);
      
      toast({
        title: "Data Loaded",
        description: `Successfully loaded ${result.data.length} schedule entries for ${teamName}.`,
        variant: "default",
      });
      
    } catch (error: any) {
      console.error('Error fetching schedule:', error);
      toast({
        title: "Load Failed",
        description: error.message || "Failed to load schedule data.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Update a single row
  const updateRow = async (rowIndex: number, updateData: Partial<RawScheduleEvent>) => {
    try {
      setIsSaving(true);
      console.log(`🔄 Updating row ${rowIndex}:`, updateData);
      
      const response = await fetch(
        `/api/schedule/${encodeURIComponent(teamName)}/${rowIndex}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData)
        }
      );
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to update row');
      }
      
      // Update local state with the returned data
      setScheduleData(prev => 
        prev.map(row => 
          row.rowIndex === rowIndex ? result.data : row
        )
      );
      
      setEditingRow(null);
      
      toast({
        title: "Row Updated",
        description: `Successfully updated row ${rowIndex - 1} in ${teamName} schedule.`,
        variant: "default",
      });
      
    } catch (error: any) {
      console.error('Error updating row:', error);
      toast({
        title: "Update Failed",
        description: error.message || "Failed to update schedule row.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Start editing a row
  const startEditing = (row: RawScheduleEvent) => {
    setEditingRow({
      rowIndex: row.rowIndex,
      data: { ...row }
    });
  };

  // Cancel editing
  const cancelEditing = () => {
    setEditingRow(null);
  };

  // Save edited row
  const saveRow = () => {
    if (editingRow) {
      updateRow(editingRow.rowIndex, editingRow.data);
    }
  };

  // Update editing data
  const updateEditingData = (field: keyof RawScheduleEvent, value: string) => {
    if (editingRow) {
      setEditingRow({
        ...editingRow,
        data: {
          ...editingRow.data,
          [field]: value
        }
      });
    }
  };

  // Format display value (preserve original strings)
  const formatDisplayValue = (value: string | undefined): string => {
    if (!value || value.trim() === '') return '';
    return value.trim();
  };

  // Check if value indicates missing data
  const isMissingData = (value: string): boolean => {
    const trimmed = value.trim().toLowerCase();
    return trimmed === '' || trimmed === 'tbd' || trimmed === 'tba';
  };

  useEffect(() => {
    fetchScheduleData();
  }, [teamName]);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Loading {teamName} Schedule...</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <RefreshCw className="h-6 w-6 animate-spin mr-2" />
            Fetching schedule data...
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>{teamName} Schedule</CardTitle>
            <CardDescription>
              {scheduleData.length} events • Data synced with Google Sheets
            </CardDescription>
          </div>
          <Button onClick={fetchScheduleData} variant="outline" size="sm">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-gray-300">
            <thead>
              <tr className="bg-gray-50">
                <th className="border border-gray-300 px-3 py-2 text-left">Date</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Time</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Opponent</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Location</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Distance</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Checkout Date</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Checkout Time</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Checkin Date</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Checkin Time</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Transportation</th>
                <th className="border border-gray-300 px-3 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {scheduleData.map((row) => {
                const isEditing = editingRow?.rowIndex === row.rowIndex;
                const editData = editingRow?.data || row;
                
                return (
                  <tr key={row.id} className={isEditing ? 'bg-blue-50' : 'hover:bg-gray-50'}>
                    {/* Date */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.date || ''}
                          onChange={(e) => updateEditingData('date', e.target.value)}
                          placeholder="MM/DD/YYYY or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span className={isMissingData(row.date) ? 'text-gray-400 italic' : ''}>
                          {formatDisplayValue(row.date) || 'TBD'}
                        </span>
                      )}
                    </td>
                    
                    {/* Time */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.time || ''}
                          onChange={(e) => updateEditingData('time', e.target.value)}
                          placeholder="HH:MM AM/PM or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span className={isMissingData(row.time) ? 'text-gray-400 italic' : ''}>
                          {formatDisplayValue(row.time) || 'TBD'}
                        </span>
                      )}
                    </td>
                    
                    {/* Opponent */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.opponent || ''}
                          onChange={(e) => updateEditingData('opponent', e.target.value)}
                          placeholder="Opponent name"
                          className="w-full"
                        />
                      ) : (
                        <span>{formatDisplayValue(row.opponent)}</span>
                      )}
                    </td>
                    
                    {/* Location */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.location || ''}
                          onChange={(e) => updateEditingData('location', e.target.value)}
                          placeholder="City, State"
                          className="w-full"
                        />
                      ) : (
                        <span>{formatDisplayValue(row.location)}</span>
                      )}
                    </td>
                    
                    {/* Distance */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.distance || ''}
                          onChange={(e) => updateEditingData('distance', e.target.value)}
                          placeholder="Distance or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span>{formatDisplayValue(row.distance)}</span>
                      )}
                    </td>
                    
                    {/* Checkout Date */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.checkoutDate || ''}
                          onChange={(e) => updateEditingData('checkoutDate', e.target.value)}
                          placeholder="MM/DD/YYYY or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span className={isMissingData(row.checkoutDate) ? 'text-gray-400 italic' : ''}>
                          {formatDisplayValue(row.checkoutDate) || 'TBD'}
                        </span>
                      )}
                    </td>
                    
                    {/* Checkout Time */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.checkoutTime || ''}
                          onChange={(e) => updateEditingData('checkoutTime', e.target.value)}
                          placeholder="HH:MM AM/PM or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span className={isMissingData(row.checkoutTime) ? 'text-gray-400 italic' : ''}>
                          {formatDisplayValue(row.checkoutTime) || 'TBD'}
                        </span>
                      )}
                    </td>
                    
                    {/* Checkin Date */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.checkinDate || ''}
                          onChange={(e) => updateEditingData('checkinDate', e.target.value)}
                          placeholder="MM/DD/YYYY or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span className={isMissingData(row.checkinDate) ? 'text-gray-400 italic' : ''}>
                          {formatDisplayValue(row.checkinDate) || 'TBD'}
                        </span>
                      )}
                    </td>
                    
                    {/* Checkin Time */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editData.checkinTime || ''}
                          onChange={(e) => updateEditingData('checkinTime', e.target.value)}
                          placeholder="HH:MM AM/PM or TBD"
                          className="w-full"
                        />
                      ) : (
                        <span className={isMissingData(row.checkinTime) ? 'text-gray-400 italic' : ''}>
                          {formatDisplayValue(row.checkinTime) || 'TBD'}
                        </span>
                      )}
                    </td>
                    
                    {/* Transportation */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <Select
                          value={editData.transportation || ''}
                          onValueChange={(value) => updateEditingData('transportation', value)}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Required">Required</SelectItem>
                            <SelectItem value="Not Required">Not Required</SelectItem>
                            <SelectItem value="Charted">Charted</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className={
                          row.transportation === 'Required' ? 'text-red-600 font-medium' :
                          row.transportation === 'Charted' ? 'text-blue-600 font-medium' :
                          'text-gray-600'
                        }>
                          {formatDisplayValue(row.transportation) || 'Not Required'}
                        </span>
                      )}
                    </td>
                    
                    {/* Actions */}
                    <td className="border border-gray-300 px-3 py-2">
                      {isEditing ? (
                        <div className="flex gap-1">
                          <Button
                            onClick={saveRow}
                            disabled={isSaving}
                            size="sm"
                            variant="default"
                          >
                            <Save className="h-3 w-3" />
                          </Button>
                          <Button
                            onClick={cancelEditing}
                            disabled={isSaving}
                            size="sm"
                            variant="outline"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          onClick={() => startEditing(row)}
                          size="sm"
                          variant="ghost"
                        >
                          <Edit className="h-3 w-3" />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          
          {scheduleData.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              No schedule data found for {teamName}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
