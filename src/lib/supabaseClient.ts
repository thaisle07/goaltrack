import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

// Held strictly in JS memory (never written to localStorage/sessionStorage)
let inMemoryGoogleAccessToken: string | null = null;

export function setInMemoryGoogleDriveToken(token: string | null | undefined): void {
  inMemoryGoogleAccessToken = token && token.trim() ? token.trim() : null;
}

export function getInMemoryGoogleDriveToken(): string | null {
  return inMemoryGoogleAccessToken;
}

export function syncDriveTokenFromSession(session: Session | null): void {
  if (!session) {
    inMemoryGoogleAccessToken = null;
    return;
  }
  if (session.provider_token) {
    inMemoryGoogleAccessToken = session.provider_token;
  }
}

export async function signInWithGoogleOAuth(options?: {
  forceConsent?: boolean;
  loginHint?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supabase) {
    return {
      ok: false,
      error: 'Supabase chưa được cấu hình biến môi trường VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.',
    };
  }

  const queryParams: Record<string, string> = {
    access_type: 'offline',
    prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
  };
  if (options?.loginHint) {
    queryParams.login_hint = options.loginHint;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      scopes: GOOGLE_DRIVE_SCOPE,
      queryParams,
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function signOutSupabase(): Promise<void> {
  inMemoryGoogleAccessToken = null;
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out network interruptions
  }
}
