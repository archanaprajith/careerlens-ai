# CareerLens AI

AI-powered resume analysis web application combining a React + Vite frontend, Supabase Storage/Database/Edge Functions, and an n8n processing workflow (Groq AI, PDF.co, and Gmail).

## Repository Structure

```text
CareerLens-AI/
├── src/                                      # React + TypeScript + Vite frontend
│   ├── App.tsx                               # Routes (#/, #/submit, #/processing, #/completion, #/results, #/report)
│   ├── workflow.ts                           # Shared types, PDF validation (10 MB), workflow stages, sample report
│   └── lib/
│       ├── supabase.ts                       # Reusable browser Supabase client (publishable/anon key only)
│       └── resumeAnalysis.ts                 # Upload to private `resumes` bucket, insert & status polling
├── supabase/
│   ├── README.md                             # Edge Function, database webhook, and secret setup
│   └── functions/
│       └── careerlens-resume/
│           └── index.ts                      # Edge Function forwarding DB INSERT webhooks to n8n
├── n8n/
│   ├── README.md                             # Workflow import and credential setup
│   └── careerlens-resume-processing.json     # Sanitized n8n workflow export
├── .env.example                              # Environment variable template (no real secrets)
├── index.html                                # Vite HTML entrypoint
├── package.json                              # Scripts and dependencies
└── vite.config.ts                            # Vite + Tailwind CSS v4 config
```

## End-to-End Flow

1. **Frontend (`#/submit`)** validates the PDF (`.pdf`, `%PDF-` header, max 10 MB), uploads it to the private `resumes` bucket (`uploads/<uuid>-<filename>.pdf`), inserts a row into `public.resume_analysis`, and navigates to `#/processing?id=<id>`.
2. **Supabase Database Webhook** fires on `INSERT` into `public.resume_analysis` and invokes the `careerlens-resume` Edge Function.
3. **Edge Function (`supabase/functions/careerlens-resume/index.ts`)** verifies the webhook payload and forwards `{ id, candidate_name, candidate_email, target_role, resume_file_path }` to `N8N_WEBHOOK_URL` with the `x-careerlens-secret` header set to `N8N_WEBHOOK_SECRET`.
4. **n8n Workflow (`n8n/careerlens-resume-processing.json`)** validates `x-careerlens-secret`, downloads the PDF from private storage, extracts text, runs Groq AI evaluation, renders HTML to PDF via PDF.co, uploads the report to `careerlens-reports`, generates a 7-day signed download URL, updates `public.resume_analysis` (`analysis_text`, `report_url`, `status = 'completed'` or `'failed'` + `error_message`), and emails the candidate via Gmail.
5. **Frontend (`#/processing?id=<id>`)** polls `public.resume_analysis` every 2.5 seconds for `id`, `status`, `error_message`, `report_url`, and `candidate_email`, smoothly advancing the stepper UI until `completed` (redirects to `#/completion?id=<id>`) or `failed` (displays `error_message`).

## Local Frontend Setup

```bash
npm install
cp .env.example .env.local
```

Set the public frontend variables in `.env.local`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

> Never put a Supabase `service_role` / `sb_secret_` key, `N8N_WEBHOOK_SECRET`, `DB_WEBHOOK_SECRET`, Groq, PDF.co, or Gmail credentials in `.env.local` or any `VITE_*` variable.

Start the dev server:

```bash
npm run dev
```

Build for production:

```bash
npx tsc --noEmit
npm run build
```

## Backend Setup Guides

- **Supabase Edge Function & secrets:** [supabase/README.md](supabase/README.md)
- **n8n workflow & credentials:** [n8n/README.md](n8n/README.md)
