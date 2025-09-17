"use client";

import React, { useState } from 'react';
import ScheduleTable from '@/components/schedule/ScheduleTable';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

const TEAM_OPTIONS = [
  'VB', 'WSOC', 'R-WSOC', 'MSOC', 'R-MSOC', 'D-MSOC', 
  'XC-T&F', 'MBB', 'JV-MBB', 'WBB', 'R-WBB'
];

export default function ScheduleTestPage() {
  const [selectedTeam, setSelectedTeam] = useState<string>('R-WBB');

  return (
    <div className="container mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            🎯 Perfect Data Fidelity Schedule System
            <Badge variant="secondary">Test Mode</Badge>
          </CardTitle>
          <CardDescription>
            This system ensures perfect 1:1 data synchronization between Google Sheets and the UI.
            All date/time values are preserved exactly as they appear in the sheets.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Select Team to View:</label>
              <Select value={selectedTeam} onValueChange={setSelectedTeam}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Choose a team..." />
                </SelectTrigger>
                <SelectContent>
                  {TEAM_OPTIONS.map(team => (
                    <SelectItem key={team} value={team}>{team}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="p-3 bg-green-50 border border-green-200 rounded">
                <div className="font-medium text-green-800">✅ Fixed Issues</div>
                <ul className="text-green-700 mt-1 space-y-1">
                  <li>• No more 01/01/00 dates</li>
                  <li>• Preserves actual times</li>
                  <li>• String value fidelity</li>
                  <li>• Real-time editing</li>
                </ul>
              </div>
              
              <div className="p-3 bg-blue-50 border border-blue-200 rounded">
                <div className="font-medium text-blue-800">🔧 Key Features</div>
                <ul className="text-blue-700 mt-1 space-y-1">
                  <li>• Direct Google Sheets sync</li>
                  <li>• In-line editing</li>
                  <li>• Format preservation</li>
                  <li>• Error handling</li>
                </ul>
              </div>
              
              <div className="p-3 bg-purple-50 border border-purple-200 rounded">
                <div className="font-medium text-purple-800">📊 Data Schema</div>
                <ul className="text-purple-700 mt-1 space-y-1">
                  <li>• MM/DD/YYYY dates</li>
                  <li>• HH:MM AM/PM times</li>
                  <li>• "TBD" handling</li>
                  <li>• Enum validation</li>
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedTeam && (
        <ScheduleTable teamName={selectedTeam} />
      )}
    </div>
  );
}
