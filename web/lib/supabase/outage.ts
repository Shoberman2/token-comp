import { isAuthRetryableFetchError } from "@supabase/supabase-js";

/** The sign-in service was busy or couldn't be reached, which says nothing about who is asking. */
export function isOutage(error: { status?: number } | null | undefined): boolean {
  return Boolean(error) && (isAuthRetryableFetchError(error) || error!.status === 429 || (error!.status ?? 0) >= 500);
}
