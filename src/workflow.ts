export type Draft = { name: string; email: string; role: string; description: string; resume: File | null }
export const blankDraft: Draft = { name: '', email: '', role: '', description: '', resume: null }
export const pdfLimit = 10 * 1024 * 1024

export async function validatePdf(file: File): Promise<string> {
  if (file.size > pdfLimit) return 'This PDF exceeds the 10 MB limit. Choose a smaller file.'
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Choose a .pdf file.'
  const header = await file.slice(0, 5).text().catch(() => '')
  return header === '%PDF-' ? '' : 'This file does not appear to be a readable PDF. Choose another file.'
}

export const stages = [
  { id: 'submitted', label: 'Resume Submitted', detail: 'Receive and record the uploaded PDF.' },
  { id: 'extracting', label: 'Extracting Resume Content', detail: 'Extract text and information from the PDF.' },
  { id: 'evaluating', label: 'AI Resume Evaluation', detail: 'Review the resume content with Groq AI.' },
  { id: 'building', label: 'Building Your Report', detail: 'Format the evaluation as a personalized report.' },
  { id: 'generating_pdf', label: 'PDF Generation', detail: 'Convert the report to PDF.' },
  { id: 'sending_email', label: 'Email Delivery', detail: 'Send the completed PDF to the registered email.' },
] as const
type StageId = (typeof stages)[number]['id']

export type AnalysisReport = {
  fileName: string
  role?: string
  analyzedAt?: string
  score?: { value: number; scale: number }
  skills: string[]
  evaluations: { title: string; body: string; score?: { value: number; scale: number } }[]
  strengths: string[]
  improvements: string[]
  recommendations: string[]
}

// This is a proposed browser ↔ first-party server contract, not a Supabase schema.
export type SubmissionStatus = {
  reference: string
  resumeFilePath?: string
  reportUrl?: string | null
  name: string
  email: string
  state: 'pending' | 'uploading' | 'processing' | 'generating_report' | 'sending_email' | 'completed' | 'failed'
  currentStage?: StageId
  confirmedStages: StageId[]
  progress?: number
  reportStatus: 'pending' | 'generated' | 'failed'
  emailStatus: 'pending' | 'sent' | 'failed'
  error?: { message: string; canRetry: boolean }
  report?: AnalysisReport
}

export type AnalysisGateway = {
  submit: (input: Draft & { resume: File }, idempotencyKey: string, onUploadProgress: (percent: number) => void) => Promise<SubmissionStatus>
  readStatus: (reference: string, signal?: AbortSignal) => Promise<SubmissionStatus>
  retry: (reference: string) => Promise<SubmissionStatus>
  getReportUrl: (reference: string) => Promise<string>
}

// Editorial examples only. No scores, dates, or statuses come from this fixture.
export const previewReport: AnalysisReport = {
  fileName: 'alex-morgan-resume.pdf',
  role: 'Product Designer',
  skills: ['Design systems', 'User research', 'Prototyping', 'Cross-functional collaboration'],
  evaluations: [
    { title: 'Experience analysis', body: 'The resume shows ownership of design systems and product work, but the scope of each project could be clearer.' },
    { title: 'Resume content quality', body: 'Clear headings and a visible portfolio link make the experience easy to scan.' },
  ],
  strengths: ['Design systems experience is easy to find.', 'The portfolio link and clear job titles help reviewers find relevant work.'],
  improvements: ['Several bullets describe responsibilities without saying what changed for users or the business.', 'Research experience is listed without naming the methods or explaining your contribution.'],
  recommendations: ['Lead two recent achievement bullets with outcomes. Use a metric only if you can verify it.', 'Name the research methods you used and give an example of a decision they shaped.'],
}
