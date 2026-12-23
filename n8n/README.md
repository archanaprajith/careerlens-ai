# n8n Workflow Setup

This folder contains the sanitized export of the CareerLens AI resume-processing workflow.

## Files

- `careerlens-resume-processing.json` — Importable n8n workflow with project URLs, credential IDs, and the instance ID replaced with placeholders.

## Before Activating After Import

1. Import `n8n/careerlens-resume-processing.json` into your n8n instance (it is exported with `"active": false` so it will not run before credentials are configured).
2. Replace every occurrence of `YOUR_PROJECT_REF` in the HTTP Request / Gmail URLs with your Supabase project reference:
   - `Download Resume`
   - `Upload Report to Storage`
   - `Create Signed Download URL`
   - `Email Report to Candidate`
3. Bind each node credential to your own n8n credentials:

| Credential Type | Nodes | Notes |
| --- | --- | --- |
| **Header Auth** (`httpHeaderAuth`) | `Resume Submitted` | Header name: `x-careerlens-secret`; Header value: must match `N8N_WEBHOOK_SECRET` in Supabase Edge Function secrets |
| **Supabase API** (`supabaseApi`) | `Download Resume`, `Upload Report to Storage`, `Create Signed Download URL`, `Update Analysis Row`, `Mark Row Failed` | Server-side Supabase API credential with access to `public.resume_analysis`, private `resumes` bucket, and `careerlens-reports` bucket |
| **Groq API** (`groqApi`) | `Groq Chat Model` | Powers structured ATS evaluation (`openai/gpt-oss-20b`) |
| **PDF.co API** (`pdfcoApi`) | `Convert Report to PDF` | Converts the generated HTML report to A4 PDF (exported as managed Gateway credits or bind your own PDF.co API key) |
| **Gmail OAuth2** (`gmailOAuth2`) | `Email Report to Candidate` | Sends the evaluation summary and 7-day signed PDF report download link to `candidate_email` |

4. Copy the production webhook URL from the `Resume Submitted` node and store it in Supabase Edge Function secrets as `N8N_WEBHOOK_URL`.
5. Test with a sample `public.resume_analysis` insert before activating the workflow.
