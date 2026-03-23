import { generateClinicalReasoning } from "../services/aiClient";
import { DataQualityRequest, DataQualityScore } from "../types";

function scoreCompleteness(payload: DataQualityRequest, issues: DataQualityScore["issues_detected"]) {
  let score = 100;
  if (!payload.demographics?.name || !payload.demographics?.dob) {
    score -= 20;
    issues.push({ field: "demographics", issue: "Missing name or date of birth", severity: "medium" });
  }
  if (!payload.medications?.length) {
    score -= 20;
    issues.push({ field: "medications", issue: "No medications documented", severity: "medium" });
  }
  if (!payload.allergies || payload.allergies.length === 0) {
    score -= 10;
    issues.push({ field: "allergies", issue: "No allergies documented - likely incomplete", severity: "medium" });
  }
  return Math.max(0, Math.min(100, score));
}

function scoreTimeliness(payload: DataQualityRequest, issues: DataQualityScore["issues_detected"]) {
  if (!payload.last_updated) {
    issues.push({ field: "last_updated", issue: "Missing last_updated date", severity: "medium" });
    return 50;
  }
  const timestamp = Date.parse(payload.last_updated);
  if (Number.isNaN(timestamp)) {
    issues.push({ field: "last_updated", issue: "Invalid date format", severity: "medium" });
    return 40;
  }
  const daysOld = (Date.now() - timestamp) / (1000 * 60 * 60 * 24);
  if (daysOld <= 30) return 90;
  if (daysOld <= 90) return 75;
  if (daysOld <= 180) return 65;
  issues.push({ field: "last_updated", issue: "Data older than 6 months", severity: "medium" });
  return 55;
}

function scoreClinicalPlausibility(payload: DataQualityRequest, issues: DataQualityScore["issues_detected"]) {
  let score = 100;
  const bp = payload.vital_signs?.["blood_pressure"];
  if (typeof bp === "string") {
    const match = bp.match(/(\d+)[/](\d+)/);
    if (match) {
      const systolic = Number(match[1]);
      const diastolic = Number(match[2]);
      if (systolic > 250 || diastolic > 150) {
        score -= 40;
        issues.push({ field: "vital_signs.blood_pressure", issue: "Blood pressure value is physiologically implausible", severity: "high" });
      }
    }
  }
  return Math.max(0, Math.min(100, score));
}

function scoreAccuracy(payload: DataQualityRequest, issues: DataQualityScore["issues_detected"]) {
  let score = 90;
  if (payload.demographics?.dob) {
    const dobTs = Date.parse(payload.demographics.dob);
    if (Number.isNaN(dobTs) || dobTs > Date.now()) {
      score -= 30;
      issues.push({ field: "demographics.dob", issue: "DOB is invalid or in the future", severity: "medium" });
    }
  }
  return Math.max(0, Math.min(100, score));
}

export async function evaluateDataQuality(payload: DataQualityRequest): Promise<DataQualityScore> {
  const issues: DataQualityScore["issues_detected"] = [];
  const completeness = scoreCompleteness(payload, issues);
  const timeliness = scoreTimeliness(payload, issues);
  const clinical_plausibility = scoreClinicalPlausibility(payload, issues);
  const accuracy = scoreAccuracy(payload, issues);

  const overall = Math.round((completeness + timeliness + clinical_plausibility + accuracy) / 4);

  if (issues.length === 0) {
    issues.push({ field: "summary", issue: "No obvious issues detected", severity: "low" });
  }

  const prompt = `Data quality breakdown: completeness ${completeness}, accuracy ${accuracy}, timeliness ${timeliness}, clinical plausibility ${clinical_plausibility}.
Fields: ${JSON.stringify(payload).slice(0, 1800)}. Summarize the key quality concerns in <=100 words.`;
  const reasoning = await generateClinicalReasoning(prompt);

  issues.unshift({ field: "ai_summary", issue: reasoning, severity: "low" });

  return {
    overall_score: overall,
    breakdown: { completeness, accuracy, timeliness, clinical_plausibility },
    issues_detected: issues,
  };
}
