# Supabase Setup

This folder contains the Edge Function that bridges `public.resume_analysis` inserts to the n8n processing workflow without exposing webhook secrets to the browser.

## Files

- `functions/careerlens-resume/index.ts` — Accepts `POST` Database Webhook payloads for `INSERT` events on `public.resume_analysis` (requiring `record.id` and `record.resume_file_path` starting with `uploads/`), then forwards the submission payload to `N8N_WEBHOOK_URL` with the `x-careerlens-secret` header.

## Required Edge Function Secrets

Configure these in **Supabase Dashboard → Edge Functions → Secrets** (or via CLI). Do **not** place them in `.env.local` or any `VITE_*` variable.

| Secret | Purpose |
| --- | --- |
| `N8N_WEBHOOK_URL` | Production webhook URL for the n8n `Resume Submitted` node |
| `N8N_WEBHOOK_SECRET` | Shared secret sent as the `x-careerlens-secret` HTTP header to n8n |
| `DB_WEBHOOK_SECRET` | Secret used to authenticate incoming Database Webhook requests (keep matching with your Database Webhook / Supabase Vault configuration; `index.ts` uses `withSupabase({ auth: "secret" })`) |

Example CLI commands:

```bash
supabase secrets set \
  N8N_WEBHOOK_URL="https://your-n8n-instance.example/webhook/careerlens-resume-processing" \
  N8N_WEBHOOK_SECRET="your-random-shared-secret" \
  DB_WEBHOOK_SECRET="your-database-webhook-secret"

supabase functions deploy careerlens-resume
```

## Required Tables & Buckets

- **Table:** `public.resume_analysis`
  - Core columns: `id`, `candidate_name`, `candidate_email`, `target_role`, `analysis_text`
  - Workflow columns: `resume_file_path`, `status`, `report_url`, `error_message`
- **Private Storage buckets:**
  - `resumes` — uploaded candidate PDFs (`uploads/<uuid>-<filename>.pdf`)
  - `careerlens-reports` — generated PDF reports (`reports/<id>.pdf`)

## Database Webhook

Create a Database Webhook on `public.resume_analysis` (`INSERT` events) targeting the deployed `careerlens-resume` Edge Function, authenticated using the secret configured for the function.
