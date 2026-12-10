import { assertAdminAal2, isLocalAdminActive } from "../admin/adminAuthorization";
import { getSupabaseOrThrow, supabase } from "../lib/supabase";
import { broadcastPublishedUpdate, type PublishedSyncMessage } from "../utils/imageVersioning";

export interface CategoryPageCmsStoreOptions<T extends { hasDraft?: boolean; updatedAt?: string }> {
  label: string;
  supabaseKey: string;
  supabaseDraftKey: string;
  storageKey: string;
  storageDraftKey: string;
  storageLocalPubKey: string;
  broadcastType: PublishedSyncMessage["type"];
  defaultConfig: T;
  mergeWithDefaults: (incoming?: Partial<T> | null) => T;
  notifyListeners: () => void;
}

const readLocalJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const writeLocalJson = <T,>(key: string, data: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage quota failures
  }
};

const assertNoTransientMediaUrls = (payload: unknown, label: string): void => {
  try {
    const serialized = JSON.stringify(payload);
    if (serialized.includes('"blob:') || serialized.includes('"local-media://')) {
      throw new Error(
        `Publish blocked for ${label}: temporary browser blob or unstaged local-media URLs were detected. Re-upload the image before publishing.`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Publish blocked")) {
      throw err;
    }
  }
};

export function createCategoryPageCmsStore<T extends { hasDraft?: boolean; updatedAt?: string }>(
  opts: CategoryPageCmsStoreOptions<T>
) {
  const getInitial = (): T => {
    try {
      if (typeof window !== "undefined" && isLocalAdminActive()) {
        const localPubRaw = localStorage.getItem(opts.storageLocalPubKey);
        if (localPubRaw && localPubRaw.startsWith("{")) {
          return opts.mergeWithDefaults(JSON.parse(localPubRaw) as Partial<T>);
        }
      }
    } catch {
      // ignore
    }
    return opts.mergeWithDefaults(readLocalJson<T>(opts.storageKey, opts.defaultConfig));
  };

  const getInitialDraft = (): T | null => {
    try {
      const raw = localStorage.getItem(opts.storageDraftKey);
      if (!raw) return null;
      return opts.mergeWithDefaults(JSON.parse(raw) as Partial<T>);
    } catch {
      return null;
    }
  };

  const applyRemoteConfig = (rawConfig?: Partial<T> | null): T => {
    const merged = opts.mergeWithDefaults(rawConfig ?? undefined);
    writeLocalJson(opts.storageKey, merged);
    return merged;
  };

  const fetchContent = async (): Promise<T> => {
    const mergedLocal = getInitial();
    try {
      if (
        typeof window !== "undefined" &&
        Boolean(localStorage.getItem(opts.storageLocalPubKey)) &&
        isLocalAdminActive()
      ) {
        return mergedLocal;
      }
    } catch {
      // ignore
    }
    if (!supabase) return mergedLocal;

    try {
      const { data, error } = await supabase
        .from("storefront_content")
        .select("config")
        .eq("key", opts.supabaseKey)
        .maybeSingle();

      if (!error && data?.config) {
        return applyRemoteConfig(data.config as Partial<T>);
      }
    } catch {
      // Non-blocking fallback
    }
    return mergedLocal;
  };

  const fetchDraft = async (): Promise<T | null> => {
    const localDraft = getInitialDraft();
    if (isLocalAdminActive() || !supabase) return localDraft;

    try {
      const { data, error } = await supabase
        .from("storefront_content")
        .select("config")
        .eq("key", opts.supabaseDraftKey)
        .maybeSingle();

      if (!error && data?.config) {
        const merged = opts.mergeWithDefaults({
          ...(data.config as Partial<T>),
          hasDraft: true,
        });
        writeLocalJson(opts.storageDraftKey, merged);
        return merged;
      }
      if (!error && !data?.config) {
        // Supabase confirmed no remote draft exists (published or discarded elsewhere); clear stale local cache
        try {
          localStorage.removeItem(opts.storageDraftKey);
        } catch {
          // ignore
        }
        return null;
      }
    } catch {
      // Non-blocking fallback on transient network error
    }
    return localDraft;
  };

  const saveDraft = async (config: T): Promise<T> => {
    await assertAdminAal2();
    const normalized = opts.mergeWithDefaults({
      ...config,
      hasDraft: true,
      updatedAt: new Date().toISOString(),
    });

    if (isLocalAdminActive()) {
      writeLocalJson(opts.storageDraftKey, normalized);
      opts.notifyListeners();
      return normalized;
    }

    const client = getSupabaseOrThrow();
    const { error } = await client.from("storefront_content").upsert({
      key: opts.supabaseDraftKey,
      config: normalized,
      updated_at: normalized.updatedAt,
    });

    if (error) {
      throw new Error(
        `Failed to save ${opts.label} draft to Supabase (${error.message}, code: ${error.code || "ERR"}).`
      );
    }

    writeLocalJson(opts.storageDraftKey, normalized);
    opts.notifyListeners();
    return normalized;
  };

  const discardDraft = async (): Promise<void> => {
    await assertAdminAal2();
    try {
      localStorage.removeItem(opts.storageDraftKey);
    } catch {
      // ignore
    }
    if (!isLocalAdminActive() && supabase) {
      try {
        await supabase.from("storefront_content").delete().eq("key", opts.supabaseDraftKey);
      } catch {
        // ignore
      }
    }
    opts.notifyListeners();
  };

  const saveContent = async (config: T): Promise<T> => {
    await assertAdminAal2();
    const normalized = opts.mergeWithDefaults({
      ...config,
      hasDraft: false,
      updatedAt: new Date().toISOString(),
    });
    assertNoTransientMediaUrls(normalized, opts.label);

    if (isLocalAdminActive()) {
      writeLocalJson(opts.storageKey, normalized);
      writeLocalJson(opts.storageLocalPubKey, normalized);
      try {
        localStorage.removeItem(opts.storageDraftKey);
      } catch {
        // ignore
      }
      broadcastPublishedUpdate(opts.broadcastType);
      opts.notifyListeners();
      return normalized;
    }

    const client = getSupabaseOrThrow();
    const { error } = await client.from("storefront_content").upsert({
      key: opts.supabaseKey,
      config: normalized,
      updated_at: normalized.updatedAt,
    });

    if (error) {
      throw new Error(
        `Failed to publish ${opts.label} configuration to Supabase (${error.message}, code: ${error.code || "ERR"}). Your draft was preserved.`
      );
    }

    // Verify published row can be read back from Supabase and reflects this write before clearing draft state
    const { data: verifyRow, error: verifyErr } = await client
      .from("storefront_content")
      .select("key, updated_at")
      .eq("key", opts.supabaseKey)
      .maybeSingle();

    const expectedTs = normalized.updatedAt ? Date.parse(normalized.updatedAt) : NaN;
    const actualTs = verifyRow?.updated_at ? Date.parse(String(verifyRow.updated_at)) : NaN;
    const timestampMismatch =
      Number.isFinite(expectedTs) &&
      Number.isFinite(actualTs) &&
      Math.abs(actualTs - expectedTs) > 5000;

    if (verifyErr || !verifyRow || timestampMismatch) {
      throw new Error(
        `Publish write completed, but live verification read failed for ${opts.label} (${
          verifyErr?.message || (timestampMismatch ? "stale timestamp readback" : "empty row")
        }). Your draft was preserved.`
      );
    }

    try {
      await client.from("storefront_content").delete().eq("key", opts.supabaseDraftKey);
    } catch {
      // ignore
    }

    writeLocalJson(opts.storageKey, normalized);
    try {
      localStorage.removeItem(opts.storageDraftKey);
    } catch {
      // ignore
    }
    broadcastPublishedUpdate(opts.broadcastType);
    opts.notifyListeners();
    return normalized;
  };

  return {
    getInitial,
    getInitialDraft,
    applyRemoteConfig,
    fetchContent,
    fetchDraft,
    saveDraft,
    discardDraft,
    saveContent,
  };
}
