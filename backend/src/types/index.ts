export type Reliability = "high" | "medium" | "low";

export type MedicationSource = {
  system: string;
  medication: string;
  last_updated?: string;
  last_filled?: string;
  source_reliability?: Reliability;
};

export type PatientContext = {
  age?: number;
  conditions?: string[];
  recent_labs?: Record<string, number | string>;
};

export type MedicationReconciliationRequest = {
  patient_context?: PatientContext;
  sources: MedicationSource[];
};

export type MedicationReconciliationResult = {
  reconciled_medication: string;
  confidence_score: number;
  reasoning: string;
  recommended_actions: string[];
  clinical_safety_check: "PASSED" | "FLAGGED";
};

export type DataQualityRequest = {
  demographics?: {
    name?: string;
    dob?: string;
    gender?: string;
  };
  medications?: string[];
  allergies?: string[];
  conditions?: string[];
  vital_signs?: Record<string, string | number>;
  last_updated?: string;
};

export type DataQualityScore = {
  overall_score: number;
  breakdown: {
    completeness: number;
    accuracy: number;
    timeliness: number;
    clinical_plausibility: number;
  };
  issues_detected: Array<{
    field: string;
    issue: string;
    severity: "low" | "medium" | "high";
  }>;
};
