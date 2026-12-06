import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = () => Boolean(supabaseUrl && supabaseAnonKey);

export const productImagesBucket = (import.meta.env.VITE_SUPABASE_PRODUCT_IMAGES_BUCKET as string | undefined) || "product-images";

const authStorage = (() => {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
})();

const noStoreRestFetch: typeof fetch = (input, init) => {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;

  // Never serve stale HTTP-cached PostgREST CMS/catalog reads across Admin -> Storefront publishes
  if (url.includes("/rest/v1/")) {
    return fetch(input, { ...init, cache: "no-store" });
  }
  return fetch(input, init);
};

export const supabase: SupabaseClient | null = isSupabaseConfigured() && supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        fetch: noStoreRestFetch,
      },
      auth: {
        storage: authStorage,
        persistSession: Boolean(authStorage),
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    })
  : null;

export const getSupabaseOrThrow = () => {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
};
