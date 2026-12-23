import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const RESUME_BUCKET = 'resumes'
export const RESUME_TABLE = 'resume_analysis'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabasePublicKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  ''

const usesSecretKey = supabasePublicKey.startsWith('sb_secret_')

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublicKey && !usesSecretKey)

let cachedClient: SupabaseClient | null = null

export function getSupabaseConfigError(): string | null {
  if (usesSecretKey) {
    return 'A secret Supabase key was detected in a VITE_ environment variable. Replace it with your publishable or anon key and restart the dev server.'
  }

  const missing: string[] = []
  if (!supabaseUrl) missing.push('VITE_SUPABASE_URL')
  if (!supabasePublicKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY)')

  if (missing.length > 0) {
    return `Supabase is not configured. Set ${missing.join(' and ')} in .env.local and restart the dev server.`
  }

  return null
}

export function getSupabaseClient(): SupabaseClient {
  const configError = getSupabaseConfigError()
  if (configError) {
    throw new Error(configError)
  }

  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabasePublicKey)
  }

  return cachedClient
}

export const supabase: SupabaseClient | null = isSupabaseConfigured ? getSupabaseClient() : null
