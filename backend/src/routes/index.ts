import { Router } from "express";
import { z } from "zod";
import { reconcileMedication } from "../logic/reconcile";
import { evaluateDataQuality } from "../logic/dataQuality";

const router = Router();

const medicationSchema = z.object({
  patient_context: z
    .object({
      age: z.number().optional(),
      conditions: z.array(z.string()).optional(),
      recent_labs: z.record(z.union([z.string(), z.number()])).optional(),
    })
    .optional(),
  sources: z
    .array(
      z.object({
        system: z.string(),
        medication: z.string(),
        last_updated: z.string().optional(),
        last_filled: z.string().optional(),
        source_reliability: z.enum(["high", "medium", "low"]).optional(),
      }),
    )
    .min(1),
});

const dataQualitySchema = z.object({
  demographics: z
    .object({
      name: z.string().optional(),
      dob: z.string().optional(),
      gender: z.string().optional(),
    })
    .optional(),
  medications: z.array(z.string()).optional(),
  allergies: z.array(z.string()).optional(),
  conditions: z.array(z.string()).optional(),
  vital_signs: z.record(z.union([z.string(), z.number()])).optional(),
  last_updated: z.string().optional(),
});

router.post("/api/reconcile/medication", async (req, res, next) => {
  try {
    const payload = medicationSchema.parse(req.body);
    const result = await reconcileMedication(payload);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/api/validate/data-quality", async (req, res, next) => {
  try {
    const payload = dataQualitySchema.parse(req.body);
    const result = await evaluateDataQuality(payload);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get("/api/health", (_req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

export default router;
