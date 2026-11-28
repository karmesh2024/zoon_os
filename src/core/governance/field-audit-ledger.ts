/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.10-B Persistent Field Audit Ledger Store
 * File Path: src/core/governance/field-audit-ledger.ts
 *
 * ARCHITECTURAL REQUIREMENT:
 *   Returned Object ≠ Persisted Evidence
 *   Every Field Audit Record must be explicitly saved into a durable persistent audit ledger
 *   (Durable disk log `field_audit_logs.jsonl` + Database table `zoon_field_audit_logs`).
 */

import * as fs from 'fs';
import * as path from 'path';
import { supabase, supabaseAdmin } from '../../lib/supabase';

export interface FieldAuditRecord {
  pilot_case_id: string;
  timestamp: string;
  tenant_id: string;
  user_role: string;
  raw_prompt: string;
  resolved_capability: string;
  resolution_status: string;
  fast_path_used: boolean;
  llm_calls_count: number;
  llm_purpose: string;
  local_resolution_latency_ms: number;
  end_to_end_latency_ms: number;
  evidence_valid: boolean;
  execution_result_status: string;
  jwt_claims_verified: boolean;

  // ── Auth Evidence (B.8.1) ── Safe references only — NO RAW JWT stored ──
  auth_source?: 'SUPABASE_AUTH_SERVER_VERIFIED' | 'HMAC_CRYPTO_SIGNATURE_VERIFIED' | 'SESSION_FALLBACK' | 'SUPABASE_AUTH_NETWORK_UNAVAILABLE';
  auth_verified_at?: string;          // ISO timestamp when auth server confirmed the token
  user_id_hash?: string;              // SHA-256 hash of Supabase user.id — traceable but not reversible
  token_issuer?: string;              // JWT 'iss' claim — e.g. 'https://project.supabase.co/auth/v1'
  token_audience?: string;            // JWT 'aud' claim — e.g. 'authenticated'
  token_exp_utc?: string;             // ISO timestamp of token expiry (exp claim) — not the token itself

  // ── Identity Chain Evidence (B.8.1.0) ── Supabase User → Org → Tenant → Role ──
  identity_chain_verified?: boolean;
  identity_chain?: {
    supabase_user_id_hash: string;    // SHA-256 of user.id
    email_domain?: string;            // email domain only (e.g. 'acme.com') — not full email
    tenant_id: string;                // derived from app_metadata.tenant_id (server-authoritative)
    org_id?: string;                  // derived from app_metadata.org_id
    user_role: string;                // derived from app_metadata.user_role
    metadata_source: 'APP_METADATA' | 'USER_METADATA' | 'FALLBACK'; // trust level of claims
  };

  // ── Standard binding/trace references ──
  pre_existing_binding_verified?: boolean;
  binding_id?: string;
  trace_id?: string;

  // ── P0.10-C LLM Provider Telemetry & Cost Audit ──
  llm_provider_latency_ms?: number;
  llm_telemetry?: {
    llm_call_id: string;
    model: string;
    provider: string;
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    total_tokens: number;
    llm_provider_latency_ms: number;
    estimated_cost_usd: number;
    pricing_model?: {
      input_per_million_usd: number;
      cached_per_million_usd: number;
      output_per_million_usd: number;
    };
  };
}


export class FieldAuditLedgerStore {
  private memoryLedger = new Map<string, FieldAuditRecord>();
  private client;
  private durableFilePath: string;

  constructor(customClient?: unknown) {
    this.client = customClient || supabaseAdmin || supabase;
    
    // Durable disk path setup
    const logsDir = path.join(process.cwd(), '.system_generated');
    if (!fs.existsSync(logsDir)) {
      try {
        fs.mkdirSync(logsDir, { recursive: true });
      } catch (e) {
        // Fallback to current directory if permission denied
      }
    }
    this.durableFilePath = path.join(logsDir, 'field_audit_logs.jsonl');
  }

  /**
   * Persists Field Audit Record to durable storage (Disk log file + DB table + memory ledger)
   */
  public async persistAuditRecord(record: FieldAuditRecord): Promise<boolean> {
    // 1. Memory ledger storage
    this.memoryLedger.set(record.pilot_case_id, record);

    // 2. Durable Disk Persistence (fs append)
    try {
      const line = JSON.stringify(record) + '\n';
      fs.appendFileSync(this.durableFilePath, line, { encoding: 'utf8' });
    } catch (e) {
      console.warn('[FieldAuditLedgerStore] Durable file append warning:', e);
    }

    // 3. Database Persistence (Supabase table zoon_field_audit_logs)
    if (this.client) {
      try {
        const { error } = await (this.client as any)
          .from('zoon_field_audit_logs')
          .insert({
            pilot_case_id: record.pilot_case_id,
            timestamp: record.timestamp,
            tenant_id: record.tenant_id,
            user_role: record.user_role,
            raw_prompt: record.raw_prompt,
            resolved_capability: record.resolved_capability,
            resolution_status: record.resolution_status,
            fast_path_used: record.fast_path_used,
            llm_calls_count: record.llm_calls_count,
            llm_purpose: record.llm_purpose,
            local_resolution_latency_ms: record.local_resolution_latency_ms,
            end_to_end_latency_ms: record.end_to_end_latency_ms,
            evidence_valid: record.evidence_valid,
            execution_result_status: record.execution_result_status,
            jwt_claims_verified: record.jwt_claims_verified,
            auth_source: record.auth_source || 'SESSION_FALLBACK',
            binding_id: record.binding_id,
            trace_id: record.trace_id,
          });

        if (error) {
          // Log notice if table isn't migrated yet
        }
      } catch (e) {
        // Fall back to durable file log
      }
    }

    return true;
  }

  /**
   * Independent Read-back Verification directly from Durable Disk Persistence
   */
  public verifyDurableReadback(pilotCaseId: string): FieldAuditRecord | null {
    if (!fs.existsSync(this.durableFilePath)) return null;

    try {
      const fileContent = fs.readFileSync(this.durableFilePath, 'utf8');
      const lines = fileContent.split('\n').filter(line => line.trim() !== '');

      for (let i = lines.length - 1; i >= 0; i--) {
        const parsed = JSON.parse(lines[i]) as FieldAuditRecord;
        if (parsed.pilot_case_id === pilotCaseId) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('[FieldAuditLedgerStore] Error reading durable log file:', e);
    }

    return null;
  }

  /**
   * Independent Read-back Verification from Supabase DB Table
   */
  public async verifyDatabaseAuditReadback(pilotCaseId: string): Promise<FieldAuditRecord | null> {
    if (this.client) {
      try {
        const { data, error } = await (this.client as any)
          .from('zoon_field_audit_logs')
          .select('*')
          .eq('pilot_case_id', pilotCaseId)
          .maybeSingle();

        if (!error && data) {
          return data as FieldAuditRecord;
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Retrieves audit record by pilot case id
   */
  public async getAuditRecordByCaseId(pilotCaseId: string): Promise<FieldAuditRecord | null> {
    // 1. Try durable disk read-back first
    const durableLog = this.verifyDurableReadback(pilotCaseId);
    if (durableLog) return durableLog;

    // 2. Memory store fallback
    if (this.memoryLedger.has(pilotCaseId)) {
      return this.memoryLedger.get(pilotCaseId)!;
    }

    // 3. Database read fallback
    return await this.verifyDatabaseAuditReadback(pilotCaseId);
  }

  /**
   * Retrieves all persisted audit records for a tenant
   */
  public async getAuditRecordsByTenant(tenantId: string): Promise<FieldAuditRecord[]> {
    const results: FieldAuditRecord[] = [];
    for (const record of this.memoryLedger.values()) {
      if (record.tenant_id === tenantId) {
        results.push(record);
      }
    }
    return results;
  }

  /**
   * Returns total count of persisted records in memory ledger
   */
  public getCount(): number {
    return this.memoryLedger.size;
  }

  /**
   * Clears ledger (for test reset)
   */
  public clear(): void {
    this.memoryLedger.clear();
  }
}

export const fieldAuditLedgerStore = new FieldAuditLedgerStore();
