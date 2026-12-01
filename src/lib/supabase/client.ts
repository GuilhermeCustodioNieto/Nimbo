import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "@/types/database";

export type NimboClient = SupabaseClient<Database>;

let client: NimboClient | undefined;

/** Cliente do navegador (singleton). As permissões vêm do JWT do usuário + RLS. */
export function getSupabaseBrowserClient(): NimboClient {
  client ??= createBrowserClient<Database>(env.supabaseUrl, env.supabaseKey);
  return client;
}
