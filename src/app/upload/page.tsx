
"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Info } from 'lucide-react';

export default function UploadPage() {
  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle>Data Management</CardTitle>
          <CardDescription>Your application is now connected to a live Google Sheet.</CardDescription>
        </CardHeader>
        <CardContent>
           <Alert>
              <Info className="h-4 w-4" />
              <AlertTitle>Live Data Connection</AlertTitle>
              <AlertDescription>
                <p>This application is now directly integrated with your Google Sheet. The schedule and configuration data are read from and saved to it automatically.</p>
                <p className="mt-2">There is no longer a need to upload `.xlsx` files. To update the schedule or configuration, please make changes directly in the connected Google Sheet or use the editing features within this application.</p>
              </AlertDescription>
            </Alert>
        </CardContent>
      </Card>
    </div>
  );
}
