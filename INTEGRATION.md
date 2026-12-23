# CareerLens AI — integration handoff

This release is frontend-only. The form keeps its draft and selected PDF in tab memory. It makes no application API requests, uploads nothing, and does not send email. `#/results` is editorial sample content with no invented score. `#/report` is reserved for authorized structured results and shows an empty state until that data exists.

## Required integration details

- Existing Supabase project URL, submission table and column mapping, private resume/report bucket names, and ownership model (authenticated user or a verified access flow for guests).
- Production n8n webhook URL, server-side authentication method, expected field names, and the binary property expected by **Extract From File**.
- How n8n will publish state: status fields or an authenticated callback contract, retry behavior, and which nodes can confirm progress, PDF generation, and email dispatch.
- A redacted structured result, if the workflow exposes one. A PDF-only workflow can leave the structured dashboard empty. A Gmail send result confirms dispatch, not inbox delivery.
- Operator-approved privacy policy and support contact for the live deployment.

## Proposed API contract (not deployed)

`src/workflow.ts` defines `AnalysisGateway`, `SubmissionStatus`, and `AnalysisReport`. A deployment-specific server adapter can implement the following same-origin routes; the preview intentionally does not call them.

| Route | Responsibilities |
| --- | --- |
| `POST /api/submissions` | Accept multipart details and PDF; validate again server-side, enforce authorization and limits, and scope an idempotency key to the caller. Store the PDF privately and record the job in the existing Supabase schema. Trigger the authenticated n8n webhook server-to-server and return the persisted reference and confirmed state. Transport upload progress is not a workflow progress signal. |
| `GET /api/submissions/:reference` | Return an authorized `SubmissionStatus`. A reference identifies a submission but is not authorization. Populate `confirmedStages` only from verified workflow events; omit `progress` when n8n cannot report it. |
| `POST /api/submissions/:reference/retry` | Authorize the request, check retry eligibility, retain the reference, and deduplicate execution and email side effects. Return useful, sanitized errors for failed operations. |
| `GET /api/submissions/:reference/report` | Authorize access and issue a short-lived signed PDF URL only when a persisted report exists. Don’t make Storage buckets public. |

Keep privileged credentials and the n8n URL in server environment variables (for example, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` if required, `N8N_WEBHOOK_URL`, and a webhook auth secret). Never put secrets in `VITE_*` variables or the frontend bundle. Configure ownership checks, Row Level Security, and private Storage policies against the existing schema; service-role operations must enforce access independently because that role bypasses RLS.

Replace only **On Form Submission** with the authenticated webhook entry point. Adapt incoming fields and the PDF binary property to what the existing nodes expect. Preserve extraction, Groq prompts/settings, HTML construction, PDFShift, download, and Gmail. Add status reporting at verified stage boundaries if needed, correlating each execution with the persisted submission reference. Treat upload, webhook, PDF generation, and email errors independently; never infer success from a timer or webhook acceptance.

No Supabase project, tables, buckets, workflow nodes, or credentials were created or modified.
