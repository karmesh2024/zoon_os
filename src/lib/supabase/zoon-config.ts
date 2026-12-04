/**
 * Zoon Supabase public configuration.
 *
 * Zoon deliberately uses a dedicated public URL and anon key. Generic
 * Supabase variables are not accepted here because they may belong to
 * another product/project (including Remony).
 */
export interface ZoonPublicSupabaseConfig {
  url: string;
  anonKey: string;
}

export function getZoonPublicSupabaseConfig(): ZoonPublicSupabaseConfig {
  const url = process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Zoon Supabase public configuration is missing. Set NEXT_PUBLIC_ZOON_SUPABASE_URL and NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY."
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("NEXT_PUBLIC_ZOON_SUPABASE_URL must be a valid URL.");
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.hostname !== "localhost") {
    throw new Error("Zoon Supabase URL must use HTTPS outside localhost.");
  }

  if (!anonKey.trim()) {
    throw new Error("NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY must not be empty.");
  }

  return { url: parsedUrl.origin, anonKey };
}
