import { validatePdf, type Draft, type SubmissionStatus } from '../workflow'
import { getSupabaseClient, RESUME_BUCKET, RESUME_TABLE } from './supabase'

export type ResumeAnalysisRow = {
  id: string | number
  candidate_name: string
  candidate_email: string
  target_role: string | null
  analysis_text: string | null
  // Planned additional columns
  resume_file_path?: string | null
  status?: string | null
  report_url?: string | null
  error_message?: string | null
}

export type ResumeAnalysisInsert = {
  candidate_name: string
  candidate_email: string
  target_role: string | null
  resume_file_path: string
}

export type ResumeAnalysisStatusRecord = {
  id: string | number
  status: string | null
  error_message: string | null
  report_url: string | null
  candidate_email: string
}

export type SubmissionPhase = 'uploading' | 'saving'

export class ResumeSubmissionError extends Error {
  readonly stage: 'config' | 'validation' | 'upload' | 'database'
  readonly code?: string
  readonly details?: string
  readonly rawMessage?: string

  constructor(
    stage: 'config' | 'validation' | 'upload' | 'database',
    message: string,
    details?: string,
    code?: string,
    rawMessage?: string,
  ) {
    super(message)
    this.name = 'ResumeSubmissionError'
    this.stage = stage
    this.code = code
    this.details = details
    this.rawMessage = rawMessage
  }
}

function createUniquePrefix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function buildResumeStoragePath(originalFileName: string): string {
  const baseName = originalFileName.replace(/^.*[\\/]/, '').replace(/\.pdf$/i, '')
  const safeBase =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'resume'

  return `uploads/${createUniquePrefix()}-${safeBase}.pdf`
}

function formatStorageError(error: { message?: string; statusCode?: string | number }): string {
  const rawMessage = error.message ?? 'Unknown storage error.'
  const lower = rawMessage.toLowerCase()
  const status = String(error.statusCode ?? '')

  if (lower.includes('bucket not found')) {
    return `Storage bucket "${RESUME_BUCKET}" was not found. Confirm the bucket exists in your Supabase project.`
  }
  if (lower.includes('row-level security') || status === '403' || lower.includes('unauthorized')) {
    return `Upload was rejected by Supabase Storage policies for the private "${RESUME_BUCKET}" bucket. Check your Storage INSERT policy.`
  }
  if (status === '413' || lower.includes('payload too large') || lower.includes('maximum allowed size')) {
    return 'This PDF exceeds the upload size limit configured in Supabase Storage.'
  }
  return `Could not upload your PDF to Supabase Storage: ${rawMessage}`
}

function formatDatabaseError(error: {
  code?: string | null
  message?: string | null
  details?: string | null
}): string {
  const code = error.code ?? 'none'
  const message = error.message ?? 'Unknown database error.'
  const details = error.details ?? 'none'
  return `Supabase error on public.${RESUME_TABLE}\ncode: ${code}\nmessage: ${message}\ndetails: ${details}`
}

export async function submitResumeToSupabase(
  input: Draft & { resume: File },
  onPhaseChange?: (phase: SubmissionPhase) => void,
): Promise<SubmissionStatus> {
  const trimmedName = input.name.trim()
  const trimmedEmail = input.email.trim()
  const trimmedRole = input.role.trim()

  if (!trimmedName) {
    throw new ResumeSubmissionError('validation', 'Enter your full name to continue.')
  }
  if (!trimmedEmail) {
    throw new ResumeSubmissionError('validation', 'Enter your email address to continue.')
  }

  const pdfError = await validatePdf(input.resume)
  if (pdfError) {
    throw new ResumeSubmissionError('validation', pdfError)
  }

  let client
  try {
    client = getSupabaseClient()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Supabase is not configured.'
    throw new ResumeSubmissionError('config', message)
  }

  const filePath = buildResumeStoragePath(input.resume.name)

  onPhaseChange?.('uploading')
  const { error: uploadError } = await client.storage.from(RESUME_BUCKET).upload(filePath, input.resume, {
    contentType: 'application/pdf',
    upsert: false,
  })

  if (uploadError) {
    throw new ResumeSubmissionError('upload', formatStorageError(uploadError), uploadError.message)
  }

  onPhaseChange?.('saving')
  const payload: ResumeAnalysisInsert = {
    candidate_name: trimmedName,
    candidate_email: trimmedEmail,
    target_role: trimmedRole || null,
    resume_file_path: filePath,
  }

  // Return the inserted row id so #/processing can track status across reloads.
  const { data: insertedRow, error: dbError } = await client
    .from(RESUME_TABLE)
    .insert(payload)
    .select('id')
    .single()

  if (dbError || !insertedRow || insertedRow.id === null || insertedRow.id === undefined) {
    // Best-effort cleanup so failed database inserts do not leave orphaned files when DELETE is permitted.
    try {
      await client.storage.from(RESUME_BUCKET).remove([filePath])
    } catch {
      // Ignore cleanup failure; surface the primary database error.
    }

    if (dbError) {
      console.error(`Supabase public.${RESUME_TABLE} insert failed:`, {
        code: dbError.code,
        message: dbError.message,
        details: dbError.details,
        hint: dbError.hint,
        payloadKeys: Object.keys(payload),
      })
      throw new ResumeSubmissionError(
        'database',
        formatDatabaseError(dbError),
        dbError.details ?? undefined,
        dbError.code,
        dbError.message,
      )
    }

    throw new ResumeSubmissionError(
      'database',
      `Your submission was sent, but Supabase did not return the row id from "public.${RESUME_TABLE}".`,
    )
  }

  return {
    reference: String(insertedRow.id),
    resumeFilePath: filePath,
    name: trimmedName,
    email: trimmedEmail,
    state: 'pending',
    confirmedStages: ['submitted'],
    reportStatus: 'pending',
    emailStatus: 'pending',
  }
}

export async function fetchResumeAnalysisStatus(id: string): Promise<ResumeAnalysisStatusRecord> {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from(RESUME_TABLE)
    .select('id, status, error_message, report_url, candidate_email')
    .eq('id', id)
    .single()

  if (error) {
    console.error(`Supabase public.${RESUME_TABLE} select failed:`, {
      id,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    })
    throw new ResumeSubmissionError(
      'database',
      formatDatabaseError(error),
      error.details ?? undefined,
      error.code,
      error.message,
    )
  }

  return data as ResumeAnalysisStatusRecord
}
