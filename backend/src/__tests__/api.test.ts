import request from "supertest";
import { describe, it, expect } from "vitest";
import app from "../index";
import { config } from "../config";

const apiPost = (path: string) => request(app).post(path).set("x-api-key", config.apiKey);

describe("Medication reconciliation", () => {
  it("selects the most reliable and recent source", async () => {
    const res = await apiPost("/api/reconcile/medication")
      .send({
        sources: [
          { system: "Older", medication: "Drug A 50mg", source_reliability: "medium", last_updated: "2024-01-01" },
          { system: "Recent", medication: "Drug A 25mg", source_reliability: "high", last_updated: new Date().toISOString().slice(0, 10) },
        ],
      })
      .expect(200);
    expect(res.body.reconciled_medication).toContain("25mg");
    expect(res.body.confidence_score).toBeGreaterThan(0.5);
  });

  it("prefers lower metformin dose when eGFR is reduced", async () => {
    const res = await apiPost("/api/reconcile/medication")
      .send({
        patient_context: { recent_labs: { eGFR: 40 } },
        sources: [
          { system: "Hosp", medication: "Metformin 1000mg twice daily", source_reliability: "high", last_updated: "2024-10-01" },
          { system: "Clinic", medication: "Metformin 500mg twice daily", source_reliability: "high", last_updated: "2024-11-01" },
        ],
      })
      .expect(200);
    expect(res.body.reconciled_medication).toContain("500mg");
  });
});

describe("Data quality", () => {
  it("flags implausible vital signs", async () => {
    const res = await apiPost("/api/validate/data-quality")
      .send({
        demographics: { name: "John Doe", dob: "1955-03-15" },
        medications: ["Metformin 500mg"],
        allergies: [],
        vital_signs: { blood_pressure: "340/180" },
        last_updated: "2024-06-15",
      })
      .expect(200);
    const issues = res.body.issues_detected.map((i: any) => i.field);
    expect(issues).toContain("vital_signs.blood_pressure");
    expect(res.body.overall_score).toBeLessThan(80);
  });

  it("computes completeness penalties", async () => {
    const res = await apiPost("/api/validate/data-quality")
      .send({
        medications: [],
        allergies: [],
      })
      .expect(200);
    expect(res.body.breakdown.completeness).toBeLessThan(100);
  });
});

describe("Auth guard", () => {
  it("rejects missing api key", async () => {
    await request(app).post("/api/reconcile/medication").send({ sources: [] }).expect(401);
  });
});
