import { generateClinicalReasoning } from "../services/aiClient";
import {
  MedicationReconciliationRequest,
  MedicationReconciliationResult,
  MedicationSource,
} from "../types";

type ScoredSource = MedicationSource & { score: number; parsedDose?: number };

function reliabilityScore(rel?: string): number {
  if (rel === "high") return 1;
  if (rel === "medium") return 0.75;
  if (rel === "low") return 0.5;
  return 0.6;
}

function recencyScore(last?: string): number {
  if (!last) return 0.4;
  const timestamp = Date.parse(last);
  if (Number.isNaN(timestamp)) return 0.5;
  const daysOld = (Date.now() - timestamp) / (1000 * 60 * 60 * 24);
  if (daysOld <= 7) return 1;
  if (daysOld <= 30) return 0.9;
  if (daysOld <= 90) return 0.75;
  if (daysOld <= 180) return 0.6;
  return 0.4;
}

function parseDoseMg(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const match = text.toLowerCase().match(/(\d+)\s*mg/);
  return match ? Number(match[1]) : undefined;
}

function computeScore(source: MedicationSource): ScoredSource {
  const base = reliabilityScore(source.source_reliability);
  const recency = recencyScore(source.last_updated || source.last_filled);
  const parsedDose = parseDoseMg(source.medication);
  const combined = Number((0.6 * base + 0.4 * recency).toFixed(2));
  return { ...source, score: combined, parsedDose };
}

function chooseBestSource(
  sources: MedicationSource[],
  patientEgfR?: number,
): ScoredSource {
  const scored = sources.map(computeScore);
  scored.sort((a, b) => b.score - a.score);

  if (patientEgfR !== undefined && patientEgfR < 45) {
    const metformin = scored.filter((s) =>
      s.medication.toLowerCase().includes("metformin"),
    );
    if (metformin.length > 1) {
      metformin.sort((a, b) => (a.parsedDose ?? Infinity) - (b.parsedDose ?? Infinity));
      const candidate = metformin[0];
      if (candidate) return candidate;
    }
  }
  return scored[0]!;
}

function detectSafetyFlags(
  sources: MedicationSource[],
  winner: MedicationSource,
): { status: "PASSED" | "FLAGGED"; issues: string[] } {
  const winnerDose = parseDoseMg(winner.medication);
  const issues: string[] = [];
  for (const src of sources) {
    const dose = parseDoseMg(src.medication);
    if (winnerDose && dose && Math.abs(winnerDose - dose) >= winnerDose) {
      issues.push(
        `Dose from ${src.system} differs significantly (${src.medication}) vs chosen ${winner.medication}`,
      );
    }
  }
  return { status: issues.length ? "FLAGGED" : "PASSED", issues };
}

export async function reconcileMedication(
  payload: MedicationReconciliationRequest,
): Promise<MedicationReconciliationResult> {
  const sources = payload.sources;
  if (!sources || sources.length === 0) {
    throw new Error("At least one source is required");
  }

  const egfr =
    payload.patient_context?.recent_labs &&
    (payload.patient_context.recent_labs["eGFR"] as number | undefined);

  const winner = chooseBestSource(sources, egfr);
  const safety = detectSafetyFlags(sources, winner);

  const prompt = `Context: ${JSON.stringify(payload.patient_context)}
Sources: ${sources
    .map(
      (s) =>
        `${s.system}: ${s.medication} (reliability=${s.source_reliability || "unknown"}, last=${s.last_updated || s.last_filled || "n/a"})`,
    )
    .join(" | ")}
Chosen: ${winner.system} -> ${winner.medication}
Explain briefly why this is the best option and call out any safety considerations.`;

  const reasoning = await generateClinicalReasoning(prompt);
  const recommended_actions = sources
    .filter((s) => s.system !== winner.system)
    .map((s) => `Confirm with ${s.system} and align to ${winner.medication}`);

  const confidence_score = Number(Math.min(1, Math.max(0.4, winner.score)).toFixed(2));

  if (safety.issues.length && safety.status === "FLAGGED") {
    recommended_actions.push(...safety.issues);
  }

  return {
    reconciled_medication: winner.medication,
    confidence_score,
    reasoning,
    recommended_actions,
    clinical_safety_check: safety.status,
  };
}
