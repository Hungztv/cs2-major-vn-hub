import { createClient } from "@supabase/supabase-js";

function createPublicSupabaseInstance(url: string, anonKey: string) {
  const schema = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA?.trim() || "cs2_major";
  return createClient(url, anonKey, {
    db: { schema },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

type PublicSupabaseClient = ReturnType<typeof createPublicSupabaseInstance>;

let publicClient: PublicSupabaseClient | null = null;

/**
 * Returns true when public Supabase environment variables are present.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

/**
 * Singleton Supabase client using the public ANON key targeting the cs2_major schema.
 * Safe for public read operations protected by RLS policies.
 * Returns null if Supabase env vars are not configured (enabling graceful fallback).
 */
export function getSupabasePublicClient(): PublicSupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  if (!publicClient) {
    publicClient = createPublicSupabaseInstance(url, anonKey);
  }

  return publicClient;
}
