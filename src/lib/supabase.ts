// @ts-nocheck
export * from './supabase/base';
export * from './supabase/agents';
export * from './supabase/orders';
export * from './supabase/geographic';
export * from './supabase/deliveryZones';
export * from './supabase/documents';

import { supabase, supabaseServiceRole } from './supabase/base';

// Aliases for backend compatibility - NOW FIXED TO USE SERVICE ROLE
export const supabaseAdmin = supabaseServiceRole || supabase;
export const prisma = supabaseServiceRole || supabase;

// Compatibility export for legacy callers. ZOON code must use ZOON-specific adapters.
export { getLegacyTenantClient as getTenantClient } from './supabase/legacy-tenant-client';

export function generateDeliveryCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export function generateReferralCode(name: string): string {
  const namePart = name.substring(0, 3).toUpperCase();
  const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${namePart}${randomPart}`;
}

export function generateUUID(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

export async function getAgentWallets() {
  const { data, error } = await supabase
    .from("wallets")
    .select("*")
    .eq("wallet_type", "AGENT");
  
  if (error) return [];
  return data || [];
}

export async function getWalletTransactions(walletId: string) {
  const { data, error } = await supabase
    .from("wallet_transactions")
    .select("*")
    .eq("wallet_id", walletId)
    .order("created_at", { ascending: false });
  
  if (error) return [];
  return data || [];
}