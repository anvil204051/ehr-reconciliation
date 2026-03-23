"""
Optional helper to turn a simple event file into sample payloads for our Node API using PyHealth.

Expected input
--------------
- A JSON or NDJSON file of events with fields:
  {
    "patient_id": "123",
    "event_type": "medication" | "diagnosis" | ...,
    "timestamp": "2024-01-10T00:00:00Z",
    ... any other attributes ...
  }

What it produces
----------------
- backend/sample-data/pyhealth/medication_payload.json
- backend/sample-data/pyhealth/data_quality_payload.json

These can be used directly with:
- POST /api/reconcile/medication
- POST /api/validate/data-quality
"""

import argparse
import json
from datetime import datetime
from pathlib import Path
from typing import Dict, List

import polars as pl
from pyhealth.data import Event, Patient


def load_events(path: Path) -> pl.DataFrame:
    text = path.read_text()
    try:
        data = json.loads(text)
        if isinstance(data, dict):
            data = [data]
    except json.JSONDecodeError:
        # try ndjson
        data = [json.loads(line) for line in text.splitlines() if line.strip()]
    if not isinstance(data, list):
        raise ValueError("Input must be a list or NDJSON of events")
    # normalize timestamp
    for row in data:
        if "timestamp" in row:
            row["timestamp"] = datetime.fromisoformat(str(row["timestamp"]).replace("Z", "+00:00"))
    return pl.DataFrame(data)


def to_patients(df: pl.DataFrame) -> Dict[str, Patient]:
    patients: Dict[str, Patient] = {}
    for pid, pdf in df.partition_by("patient_id", maintain_order=True):
        patients[str(pid)] = Patient(str(pid), pdf)
    return patients


def build_medication_payload(patient: Patient) -> Dict:
    meds_df = patient.get_events(event_type="medication", return_df=True)
    if meds_df.height == 0:
        return {}
    # pick up to 3 sources
    sources = []
    for row in meds_df.to_dicts()[:3]:
        med = row.get("medication") or row.get("name") or row.get("code") or "Unknown med"
        source = row.get("source") or row.get("system") or "EHR"
        ts = row.get("timestamp")
        last_updated = None
        if isinstance(ts, datetime):
            last_updated = ts.date().isoformat()
        sources.append(
            {
                "system": source,
                "medication": med,
                "last_updated": last_updated,
                "source_reliability": "medium",
            }
        )
    return {
        "patient_context": {
          "age": row.get("age") if (row := meds_df.to_dicts()[0]) else None,
        },
        "sources": sources,
    }


def build_data_quality_payload(patient: Patient) -> Dict:
    df = patient.data_source
    demo = {}
    if "dob" in df.columns:
        demo["dob"] = str(df["dob"][0])
    if "gender" in df.columns:
        demo["gender"] = str(df["gender"][0])
    if "name" in df.columns:
        demo["name"] = str(df["name"][0])

    vitals = {}
    if "blood_pressure" in df.columns:
        vitals["blood_pressure"] = df["blood_pressure"][0]
    if "heart_rate" in df.columns:
        vitals["heart_rate"] = df["heart_rate"][0]

    meds = [str(m.get("medication") or m.get("name") or m.get("code")) for m in df.to_dicts() if m.get("event_type") == "medication"]
    conds = [str(c.get("code") or c.get("diagnosis") or c.get("name")) for c in df.to_dicts() if c.get("event_type") == "diagnosis"]

    last_updated = None
    if "timestamp" in df.columns and df.height > 0:
        ts = df["timestamp"][-1]
        if isinstance(ts, datetime):
            last_updated = ts.date().isoformat()

    return {
        "demographics": demo or None,
        "medications": meds or None,
        "allergies": [],
        "conditions": conds or None,
        "vital_signs": vitals or None,
        "last_updated": last_updated,
    }


def main():
    parser = argparse.ArgumentParser(description="Convert simple event file into API payloads using PyHealth.")
    parser.add_argument("--input", required=True, help="Path to JSON or NDJSON events file")
    parser.add_argument("--outdir", default="backend/sample-data/pyhealth", help="Output directory for payloads")
    args = parser.parse_args()

    in_path = Path(args.input)
    out_dir = Path(args.outdir)
    out_dir.mkdir(parents=True, exist_ok=True)

    df = load_events(in_path)
    patients = to_patients(df)

    if not patients:
        raise SystemExit("No patients found in input.")

    # use first patient for examples
    patient = next(iter(patients.values()))

    med_payload = build_medication_payload(patient)
    dq_payload = build_data_quality_payload(patient)

    if med_payload:
        (out_dir / "medication_payload.json").write_text(json.dumps(med_payload, default=str, indent=2))
        print(f"Wrote {out_dir / 'medication_payload.json'}")
    else:
        print("No medication events found; skipping medication payload.")

    if dq_payload:
        (out_dir / "data_quality_payload.json").write_text(json.dumps(dq_payload, default=str, indent=2))
        print(f"Wrote {out_dir / 'data_quality_payload.json'}")
    else:
        print("No data quality payload generated.")


if __name__ == "__main__":
    main()
