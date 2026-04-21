
export enum StepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  ERROR = 'error',
}

export interface AnalysisStep {
  id: number;
  title: string;
  description: string;
  status: StepStatus;
  result?: string;
}

export interface ServiceCpc {
  service: string;
  cpc: number;
}

export interface ServiceTrend {
  service: string;
  trend: 'stable' | 'growing' | 'declining';
}

export interface Opportunity {
  service: string;
  city: string;
  cpc: number;
  competitionScore: number;
  motivation: string;
  estimatedMonthlyLeads: number;
  potentialRentValue: number;
}
