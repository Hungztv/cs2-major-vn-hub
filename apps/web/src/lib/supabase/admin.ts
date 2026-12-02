import { createClient } from "@supabase/supabase-js";

function createAdminSupabaseInstance(url: string, serviceRoleKey: string) {
  const schema = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA?.trim() || "cs2_major";
  return createClient(url, serviceRoleKey, {
    db: { schema },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

type AdminSupabaseClient = ReturnType<typeof createAdminSupabaseInstance>;

let adminClient: AdminSupabaseClient | null = null;

/**
 * Server-only Supabase Admin client using SUPABASE_SERVICE_ROLE_KEY targeting the cs2_major schema.
 * ONLY for Route Handlers / Cron Jobs on the server — NEVER import in Client Components.
 */
export function getSupabaseAdminClient(): AdminSupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error(
      "getSupabaseAdminClient() must only be called on the server.",
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  if (!adminClient) {
    adminClient = createAdminSupabaseInstance(url, serviceRoleKey);
  }

  return adminClient;
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    typeof window === "undefined" &&
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}
