"use client";

import { useEffect } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useSchedule } from "@/contexts/schedule-context";
import { useConfigurationState } from "@/hooks/use-configuration-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PlusCircle, Trash2, Save, RotateCcw, AlertCircle } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";

const teamConfigSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Team name is required."),
  vansRequired: z.coerce.number().min(0, "Vans must be 0 or more."),
  busEligibilityStatus: z.enum(['Bus Eligible', 'Bus ONLY', 'Bus + Vans'], {
    errorMap: () => ({ message: "Please select a valid bus eligibility status" })
  }),
  priority: z.coerce.number().min(1, "Priority must be at least 1").max(15, "Priority must be 15 or less"),
});

const fleetVehicleSchema = z.object({
  type: z.string().min(1, "Vehicle type is required"),
  count: z.coerce.number().min(0, "Count must be 0 or more."),
});

const rentalRateSchema = z.object({
    name: z.string().min(1, "Service name is required"),
    rate: z.coerce.number().min(0, "Rate must be 0 or more")
});

const configurationSchema = z.object({
  teams: z.array(teamConfigSchema),
  fleet: z.array(fleetVehicleSchema),
  rates: z.array(rentalRateSchema),
});

export default function ConfigurationPage() {
  const { teamConfig, rentalRates, fleetConfig, isLoading } = useSchedule();
  const { toast } = useToast();
  
  // Use centralized configuration state
  const {
    currentState,
    hasChanges,
    hasAnyChanges,
    updateTeamRule,
    addTeamRule,
    removeTeamRule,
    updateFleetConfig,
    updateRentalCost,
    saveAllChanges,
    resetChanges,
    initializeState,
    isSaving,
  } = useConfigurationState();

  const mapTeamConfigToFormData = (config: any[]) => {
    if (!config) return [];
    return config.map(t => ({
        id: t.id,
        name: t.name,
        vansRequired: t.vansRequired,
        priority: t.priority,
        busEligibilityStatus: t.busEligibilityStatus || 'Bus Eligible'
    }));
  }

  const mapFleetToFormData = (fleet: any[]) => {
    if (!fleet) return [];
    return fleet.map(f => ({
      type: f.vehicleType,
      count: f.numberOfVehicles
    }));
  }
  
  const mapRatesToFormData = (rates: any[]) => {
    if (!rates) return [];
    return rates.map(r => ({
      name: r.serviceName,
      rate: r.serviceCharge
    }));
  }

  const form = useForm<z.infer<typeof configurationSchema>>({
    resolver: zodResolver(configurationSchema),
    defaultValues: {
      teams: [],
      fleet: [],
      rates: [],
    },
    mode: "onChange",
  });

  // Initialize configuration state when data loads
  useEffect(() => {
    if (!isLoading && teamConfig && rentalRates && fleetConfig) {
      initializeState({
        teamRules: teamConfig,
        fleetConfig: fleetConfig,
        rentalCosts: rentalRates,
      });
      
      form.reset({
        teams: mapTeamConfigToFormData(teamConfig),
        fleet: mapFleetToFormData(fleetConfig),
        rates: mapRatesToFormData(rentalRates),
      });
    }
  }, [isLoading, teamConfig, rentalRates, fleetConfig, form, initializeState]);

  const { fields: teamFields, append: appendTeam, remove: removeTeam } = useFieldArray({
    control: form.control,
    name: "teams",
  });
  
  const { fields: fleetFields } = useFieldArray({
    control: form.control,
    name: "fleet",
  });
  
  const { fields: rateFields } = useFieldArray({
    control: form.control,
    name: "rates",
  });

  // Handle team rule changes
  const handleTeamRuleChange = (index: number, field: string, value: any) => {
    const currentTeams = form.getValues('teams');
    const team = currentTeams[index];
    
    if (team) {
      // Update form immediately
      form.setValue(`teams.${index}.${field}`, value);
      
      // Update centralized state
      updateTeamRule(team.id, { [field]: value });
    }
  };

  // Handle fleet config changes
  const handleFleetConfigChange = (index: number, field: string, value: any) => {
    const currentFleet = form.getValues('fleet');
    const fleetItem = currentFleet[index];
    const fleetConfigItem = currentState.fleetConfig[index];
    
    if (fleetConfigItem) {
      // Update form immediately
      form.setValue(`fleet.${index}.${field}`, value);
      
      // Update centralized state
      const updates = field === 'type' ? { vehicleType: value } : { numberOfVehicles: value };
      updateFleetConfig(fleetConfigItem.id, updates);
    }
  };

  // Handle rental cost changes
  const handleRentalCostChange = (index: number, field: string, value: any) => {
    const currentRates = form.getValues('rates');
    const rateItem = currentRates[index];
    const rentalCostItem = currentState.rentalCosts[index];
    
    if (rentalCostItem) {
      // Update form immediately
      form.setValue(`rates.${index}.${field}`, value);
      
      // Update centralized state
      const updates = field === 'name' ? { serviceName: value } : { serviceCharge: value };
      updateRentalCost(rentalCostItem.id, updates);
    }
  };

  // Handle adding new team
  const handleAddTeam = () => {
    const newTeam = {
      name: '',
      vansRequired: 0,
      busEligibilityStatus: 'Bus Eligible' as const,
      priority: 1,
    };
    
    addTeamRule(newTeam);
    appendTeam({
      id: `team-${Date.now()}`,
      ...newTeam,
    });
  };

  // Handle removing team
  const handleRemoveTeam = (index: number) => {
    const currentTeams = form.getValues('teams');
    const team = currentTeams[index];
    
    if (team) {
      removeTeamRule(team.id);
    }
    removeTeam(index);
  };

  if (isLoading) {
    return <div>Loading configuration...</div>
  }

  return (
    <div className="space-y-8">
      {/* Changes Alert */}
      {hasAnyChanges && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            You have unsaved changes in: {' '}
            {Object.entries(hasChanges)
              .filter(([_, changed]) => changed)
              .map(([section, _]) => {
                switch (section) {
                  case 'teamRules': return 'Team Transportation Rules';
                  case 'fleetConfig': return 'Fleet Configuration';
                  case 'rentalCosts': return 'Rental & Vehicle Costs';
                  default: return section;
                }
              })
              .join(', ')}
          </AlertDescription>
        </Alert>
      )}

      <Form {...form}>
        <form className="space-y-8">
          <Card>
            <CardHeader>
              <CardTitle>Team Transportation Rules</CardTitle>
              <CardDescription>Define transportation rules for each team. Changes are tracked automatically.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {teamFields.map((field, index) => (
                <div key={field.id} className="p-4 border rounded-lg space-y-4 relative bg-card">
                   <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <FormField
                      control={form.control}
                      name={`teams.${index}.name`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Team Name</FormLabel>
                          <FormControl>
                            <Input 
                              {...field} 
                              onChange={(e) => {
                                field.onChange(e);
                                handleTeamRuleChange(index, 'name', e.target.value);
                              }}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`teams.${index}.vansRequired`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Vans Required</FormLabel>
                          <FormControl>
                            <Input 
                              type="number" 
                              min="0"
                              {...field} 
                              onChange={(e) => {
                                field.onChange(e);
                                handleTeamRuleChange(index, 'vansRequired', parseInt(e.target.value) || 0);
                              }}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`teams.${index}.busEligibilityStatus`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bus Eligibility Status</FormLabel>
                          <Select 
                            onValueChange={(value) => {
                              field.onChange(value);
                              handleTeamRuleChange(index, 'busEligibilityStatus', value);
                            }} 
                            defaultValue={field.value}
                          >
                              <FormControl>
                                  <SelectTrigger>
                                      <SelectValue placeholder="Select Eligibility" />
                                  </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                  <SelectItem value="Bus Eligible">Bus Eligible</SelectItem>
                                  <SelectItem value="Bus ONLY">Bus ONLY</SelectItem>
                                  <SelectItem value="Bus + Vans">Bus + Vans</SelectItem>
                              </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                     <FormField
                      control={form.control}
                      name={`teams.${index}.priority`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Priority (1-15)</FormLabel>
                          <Select 
                            onValueChange={(value) => {
                              field.onChange(parseInt(value));
                              handleTeamRuleChange(index, 'priority', parseInt(value));
                            }} 
                            defaultValue={field.value?.toString()}
                          >
                              <FormControl>
                                  <SelectTrigger>
                                      <SelectValue placeholder="Select Priority" />
                                  </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                  {Array.from({ length: 15 }, (_, i) => i + 1).map((num) => (
                                    <SelectItem key={num} value={num.toString()}>{num}</SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <Button variant="ghost" size="icon" className="absolute top-2 right-2 text-muted-foreground hover:text-destructive" onClick={() => handleRemoveTeam(index)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={handleAddTeam}
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add New Team
              </Button>
            </CardContent>
          </Card>

           <Card>
              <CardHeader>
                  <CardTitle>Fleet Configuration</CardTitle>
                  <CardDescription>Set the total number of vehicles in the MACU fleet.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                   {fleetFields.map((field, index) => (
                       <div key={field.id} className="grid grid-cols-2 gap-4">
                          <FormField control={form.control} name={`fleet.${index}.type`} render={({ field }) => (
                              <FormItem><FormLabel>Vehicle Type</FormLabel><FormControl><Input {...field} disabled /></FormControl><FormMessage /></FormItem>
                          )}/>
                          <FormField control={form.control} name={`fleet.${index}.count`} render={({ field }) => (
                              <FormItem>
                                <FormLabel>Number of Vehicles Owned</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number" 
                                    {...field} 
                                    onChange={(e) => {
                                      field.onChange(e);
                                      handleFleetConfigChange(index, 'count', parseInt(e.target.value) || 0);
                                    }}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                          )}/>
                      </div>
                  ))}
              </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rental & Vehicle Costs</CardTitle>
              <CardDescription>Set the pricing for rental vehicles and services.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
               {rateFields.map((field, index) => (
                   <div key={field.id} className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name={`rates.${index}.name`} render={({ field }) => (
                          <FormItem><FormLabel>Service Name</FormLabel><FormControl><Input {...field} disabled/></FormControl><FormMessage /></FormItem>
                      )}/>
                      <FormField control={form.control} name={`rates.${index}.rate`} render={({ field }) => (
                          <FormItem>
                            <FormLabel>Service Charge</FormLabel>
                            <FormControl>
                              <Input 
                                type="number" 
                                step="0.01" 
                                {...field} 
                                onChange={(e) => {
                                  field.onChange(e);
                                  handleRentalCostChange(index, 'rate', parseFloat(e.target.value) || 0);
                                }}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                      )}/>
                   </div>
               ))}
            </CardContent>
          </Card>
          
          {/* Save/Reset Actions */}
          <div className="flex justify-between items-center">
            <div className="flex gap-2">
              {hasAnyChanges && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetChanges}
                  disabled={isSaving}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Reset Changes
                </Button>
              )}
            </div>
            
            <Button
              type="button"
              onClick={saveAllChanges}
              disabled={!hasAnyChanges || isSaving}
              className="min-w-[200px]"
            >
              <Save className="mr-2 h-4 w-4" />
              {isSaving ? "Saving..." : "Save Configuration"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
