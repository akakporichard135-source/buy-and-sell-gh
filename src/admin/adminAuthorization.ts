import { isLocalAdminPreviewEnvironment } from "../config/adminHost";
import { supabase } from "../lib/supabase";

export type AdminRole = "owner" | "admin";

export const isPreviewMode = (): boolean => {
  if (!import.meta.env.DEV || typeof window === "undefined" || !isLocalAdminPreviewEnvironment()) return false;
  try {
    return (
      window.location.search.includes("admin_preview=1") ||
      sessionStorage.getItem("admin_preview_active") === "1" ||
      localStorage.getItem("admin_preview_active") === "1"
    );
  } catch {
    return false;
  }
};

export const isLocalAdminActive = (): boolean => {
  if (!import.meta.env.DEV || typeof window === "undefined" || !isLocalAdminPreviewEnvironment()) return false;
  const envVal = import.meta.env.VITE_ENABLE_LOCAL_ADMIN;
  if (envVal !== "true" && envVal !== true && envVal !== '"true"' && !isPreviewMode()) return false;
  try {
    const saved = localStorage.getItem("buyandsell-gh-temp-admin-session");
    if (!saved) return false;
    const session = JSON.parse(saved);
    return (session.mode === "local" || session.mode === "preview") && (session.role === "owner" || session.role === "admin");
  } catch {
    return false;
  }
};

export const fetchAdminRole = async (userId: string): Promise<AdminRole | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_profiles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["owner", "admin"])
    .maybeSingle();
  if (error) throw error;
  return (data?.role as AdminRole | undefined) ?? null;
};

export const assertAdminAal2 = async (requiredRole?: AdminRole) => {
  if (import.meta.env.DEV && isLocalAdminActive()) {
    try {
      const saved = localStorage.getItem("buyandsell-gh-temp-admin-session");
      if (saved) {
        const session = JSON.parse(saved);
        if ((session.mode === "local" || session.mode === "preview") && (session.role === "owner" || session.role === "admin")) {
          if (!requiredRole || session.role === requiredRole || session.role === "owner") {
            return session.role as AdminRole;
          }
        }
      }
    } catch {}
  }

  if (!supabase) throw new Error("Secure admin authentication is not configured.");
  const [{ data: userData, error: userError }, { data: assurance, error: assuranceError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (userError || assuranceError || !userData.user || assurance?.currentLevel !== "aal2") {
    throw new Error("Authenticator verification is required before this action.");
  }
  const role = await fetchAdminRole(userData.user.id);
  if (!role || (requiredRole && role !== requiredRole)) throw new Error("This account is not authorized for that action.");
  return role;
};
