## Clinical Data Reconciliation (Full Stack)

### How to run locally
- Backend
  1) `cd backend`
  2) Create `.env` (see template below), set `API_KEY` and your `OPENAI_API_KEY` (OpenRouter key) if you want live LLM reasoning.
  3) `npm install`
  4) `npm run dev` (defaults to `http://localhost:4000`)
- Frontend
  1) `cd frontend`
  2) `npm install`
  3) `npm run dev -- --host`
  4) In the UI, set API Base to `http://localhost:4000` and `x-api-key` to the value in your backend `.env`.

### Env (.env in `backend/`)
```
API_KEY=dev-api-key           # required for API auth
OPENAI_API_KEY=sk-...         # OpenRouter (or OpenAI) key; optional but enables LLM reasoning
OPENAI_BASE_URL=https://openrouter.ai/api/v1
LLM_MODEL=openai/gpt-4o-mini
PORT=4000
CACHE_TTL_MS=300000
```

### Which LLM API and why
- Using OpenRouter with `openai/gpt-4o-mini` via the OpenAI SDK. Chosen for good cost/quality balance and easy model switching (can point to Claude or other hosted models by changing `LLM_MODEL` and `OPENAI_BASE_URL`). Falls back to deterministic reasoning if no key or on API failure.

### Key design decisions & trade-offs
- **API key auth** on all routes (`x-api-key`) instead of full OAuth to keep scope small.
- **Zod validation** for both endpoints; returns structured 400s, avoids undefined shapes.
- **LLM prompts include clinical context**; responses cached with lightweight LRU to reduce cost; hard fallback to deterministic reasoning to avoid outages.
- **Scoring logic** balances reliability/recency; biases to safer metformin dosing when eGFR is low; flags large dose deltas.
- **Data quality checks** cover completeness, timeliness, plausibility (e.g., impossible BP), and accuracy (DOB sanity).
- **Frontend** kept minimal but clinician-friendly: sample payload buttons, badges for confidence/quality, error banners, configurable API base/key.
- **CommonJS backend** for simplicity with Express; small custom LRU to avoid ESM friction.

### What I'd improve with more time
- Add Dockerfiles / Compose and a simple deployment recipe.
- Add rate limiting and request logging middleware.
- Publish OpenAPI/Swagger docs and typed client.
- Add persistence/audit trail and webhook callbacks.
- Frontend component tests and accessibility pass.

### Estimated time spent
- ~4–5 hours total (backend logic + frontend + tests + docs).

### Tests
- Backend: `cd backend && npm test` (Vitest + Supertest; 5 tests).
- Frontend: `cd frontend && npm run build` for a compile check.

### Optional: Using PyHealth test data
- A helper script `backend/tools/pyhealth_ingest.py` can turn a simple event file into API-ready payloads.
- Expected input: JSON or NDJSON events with fields like `{ "patient_id": "123", "event_type": "medication", "timestamp": "...", ... }`.
- Install Python deps: `cd backend && pip install -r requirements.txt`.
- Run: `python tools/pyhealth_ingest.py --input path/to/events.json --outdir backend/sample-data/pyhealth`.
- Outputs: `medication_payload.json` and `data_quality_payload.json` that you can send to `/api/reconcile/medication` and `/api/validate/data-quality`.
