import { useState, useCallback, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import type { TeamConfig, RentalRate, FleetConfig } from '@/lib/types';

interface ConfigurationState {
  teamRules: TeamConfig[];
  fleetConfig: FleetConfig[];
  rentalCosts: RentalRate[];
}

interface ConfigurationChanges {
  teamRules: boolean;
  fleetConfig: boolean;
  rentalCosts: boolean;
}

interface UseConfigurationStateReturn {
  // Current state
  currentState: ConfigurationState;
  originalState: ConfigurationState;
  hasChanges: ConfigurationChanges;
  hasAnyChanges: boolean;
  
  // State setters
  setTeamRules: (rules: TeamConfig[]) => void;
  setFleetConfig: (config: FleetConfig[]) => void;
  setRentalCosts: (costs: RentalRate[]) => void;
  
  // Individual item operations
  updateTeamRule: (id: string, updates: Partial<TeamConfig>) => void;
  addTeamRule: (rule: Omit<TeamConfig, 'id'>) => void;
  removeTeamRule: (id: string) => void;
  
  updateFleetConfig: (id: string, updates: Partial<FleetConfig>) => void;
  updateRentalCost: (id: string, updates: Partial<RentalRate>) => void;
  
  // Save operations
  saveAllChanges: () => Promise<void>;
  resetChanges: () => void;
  initializeState: (initialState: ConfigurationState) => void;
  
  // Loading state
  isSaving: boolean;
}

export function useConfigurationState(): UseConfigurationStateReturn {
  const { toast } = useToast();
  
  // State management
  const [originalState, setOriginalState] = useState<ConfigurationState>({
    teamRules: [],
    fleetConfig: [],
    rentalCosts: [],
  });
  
  const [currentState, setCurrentState] = useState<ConfigurationState>({
    teamRules: [],
    fleetConfig: [],
    rentalCosts: [],
  });
  
  const [isSaving, setIsSaving] = useState(false);

  // Helper function to deep compare arrays
  const arraysEqual = useCallback((a: any[], b: any[]): boolean => {
    if (a.length !== b.length) return false;
    return JSON.stringify(a) === JSON.stringify(b);
  }, []);

  // Calculate changes
  const hasChanges: ConfigurationChanges = {
    teamRules: !arraysEqual(currentState.teamRules, originalState.teamRules),
    fleetConfig: !arraysEqual(currentState.fleetConfig, originalState.fleetConfig),
    rentalCosts: !arraysEqual(currentState.rentalCosts, originalState.rentalCosts),
  };

  const hasAnyChanges = hasChanges.teamRules || hasChanges.fleetConfig || hasChanges.rentalCosts;

  // Initialize state from external source
  const initializeState = useCallback((initialState: ConfigurationState) => {
    setOriginalState(initialState);
    setCurrentState(initialState);
  }, []);

  // State setters
  const setTeamRules = useCallback((rules: TeamConfig[]) => {
    setCurrentState(prev => ({ ...prev, teamRules: rules }));
  }, []);

  const setFleetConfig = useCallback((config: FleetConfig[]) => {
    setCurrentState(prev => ({ ...prev, fleetConfig: config }));
  }, []);

  const setRentalCosts = useCallback((costs: RentalRate[]) => {
    setCurrentState(prev => ({ ...prev, rentalCosts: costs }));
  }, []);

  // Individual item operations
  const updateTeamRule = useCallback((id: string, updates: Partial<TeamConfig>) => {
    setCurrentState(prev => ({
      ...prev,
      teamRules: prev.teamRules.map(rule => 
        rule.id === id ? { ...rule, ...updates } : rule
      )
    }));
  }, []);

  const addTeamRule = useCallback((rule: Omit<TeamConfig, 'id'>) => {
    const newRule: TeamConfig = {
      ...rule,
      id: `team-${Date.now()}`,
    };
    setCurrentState(prev => ({
      ...prev,
      teamRules: [...prev.teamRules, newRule]
    }));
  }, []);

  const removeTeamRule = useCallback((id: string) => {
    setCurrentState(prev => ({
      ...prev,
      teamRules: prev.teamRules.filter(rule => rule.id !== id)
    }));
  }, []);

  const updateFleetConfig = useCallback((id: string, updates: Partial<FleetConfig>) => {
    setCurrentState(prev => ({
      ...prev,
      fleetConfig: prev.fleetConfig.map(config => 
        config.id === id ? { ...config, ...updates } : config
      )
    }));
  }, []);

  const updateRentalCost = useCallback((id: string, updates: Partial<RentalRate>) => {
    setCurrentState(prev => ({
      ...prev,
      rentalCosts: prev.rentalCosts.map(cost => 
        cost.id === id ? { ...cost, ...updates } : cost
      )
    }));
  }, []);

  // Save all changes
  const saveAllChanges = useCallback(async () => {
    if (!hasAnyChanges) {
      toast({
        title: "No Changes",
        description: "No changes to save.",
        variant: "default",
      });
      return;
    }

    setIsSaving(true);
    
    try {
      // Prepare payload with only changed sections
      const payload: any = {};
      
      if (hasChanges.teamRules) {
        payload.teamRules = currentState.teamRules.map(rule => ({
          name: rule.name,
          vansRequired: rule.vansRequired,
          busEligibilityStatus: rule.busEligibilityStatus,
          priority: rule.priority,
        }));
      }
      
      if (hasChanges.fleetConfig) {
        payload.fleetConfig = currentState.fleetConfig.map(config => ({
          type: config.vehicleType,
          count: config.numberOfVehicles,
        }));
      }
      
      if (hasChanges.rentalCosts) {
        payload.rentalCosts = currentState.rentalCosts.map(cost => ({
          name: cost.serviceName,
          rate: cost.serviceCharge,
        }));
      }

      console.log('Saving configuration payload:', payload);

      const response = await fetch('/api/configuration/save-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to save configuration');
      }

      const result = await response.json();
      
      // Update original state to match current state (mark as saved)
      setOriginalState({ ...currentState });

      toast({
        title: "Configuration Saved",
        description: `Successfully saved ${Object.keys(payload).length} section(s) to Google Sheets. Updated ${result.totalUpdatedCells} cells.`,
        variant: "default",
      });

    } catch (error: any) {
      console.error('Save configuration error:', error);
      toast({
        title: "Save Failed",
        description: error.message || "Failed to save configuration to Google Sheets.",
        variant: "destructive",
      });
      throw error;
    } finally {
      setIsSaving(false);
    }
  }, [currentState, hasAnyChanges, hasChanges, toast]);

  // Reset changes
  const resetChanges = useCallback(() => {
    setCurrentState({ ...originalState });
    toast({
      title: "Changes Reset",
      description: "All unsaved changes have been discarded.",
      variant: "default",
    });
  }, [originalState, toast]);

  return {
    currentState,
    originalState,
    hasChanges,
    hasAnyChanges,
    setTeamRules,
    setFleetConfig,
    setRentalCosts,
    updateTeamRule,
    addTeamRule,
    removeTeamRule,
    updateFleetConfig,
    updateRentalCost,
    saveAllChanges,
    resetChanges,
    initializeState,
    isSaving,
  };
}
