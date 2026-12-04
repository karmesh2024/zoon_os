/**
 * Mother Core — Commercial Settlement Service
 * التسويات المالية التجارية بنسبة (80% للمطور / 20% لـ Zoon OS)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

export type SettlementStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'DISPUTED';

export interface CommercialSettlement {
  settlement_id: string;
  developer_id: string;
  company_name: string;
  billing_period: string;
  gross_amount_sar: number;
  developer_share_amount_sar: number;
  zoon_share_amount_sar: number;
  status: SettlementStatus;
  settled_at: string | null;
  created_at: string;
  mc_developer_companies?: {
    company_name: string;
  };
}

export const settlementService = {
  async listAll(): Promise<CommercialSettlement[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_settlements')
      .select(`
        *,
        mc_developer_companies (
          company_name
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[settlementService.listAll]', error.message);
      return [];
    }
    return (data ?? []) as CommercialSettlement[];
  },

  async createSettlement(params: {
    developerId: string;
    companyName: string;
    billingPeriod: string;
    grossAmountSar: number;
  }): Promise<CommercialSettlement> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const settlementId = `set_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const devShare = Number((params.grossAmountSar * 0.8).toFixed(2));
    const zoonShare = Number((params.grossAmountSar * 0.2).toFixed(2));

    const { data, error } = await client
      .from('mc_settlements')
      .insert({
        settlement_id: settlementId,
        developer_id: params.developerId,
        company_name: params.companyName,
        billing_period: params.billingPeriod,
        gross_amount_sar: params.grossAmountSar,
        developer_share_amount_sar: devShare,
        zoon_share_amount_sar: zoonShare,
        status: 'PENDING',
      })
      .select()
      .single();

    if (error) throw new Error(`[settlementService.createSettlement] Failed: ${error.message}`);

    await logMCEvent({
      event_type: 'SETTLEMENT_CREATED',
      entity_type: 'SETTLEMENT',
      entity_id: settlementId,
      summary: `تسوية جديدة للمطور ${params.companyName} للفترة ${params.billingPeriod} (80/20)`,
      payload: { settlement_id: settlementId, gross: params.grossAmountSar, dev_share: devShare },
    });

    return data as CommercialSettlement;
  },

  async updateStatus(settlementId: string, status: SettlementStatus): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const settledAt = status === 'COMPLETED' ? new Date().toISOString() : null;

    const { error } = await client
      .from('mc_settlements')
      .update({ status, settled_at: settledAt })
      .eq('settlement_id', settlementId);

    if (error) throw new Error(`[settlementService.updateStatus] Failed: ${error.message}`);

    await logMCEvent({
      event_type: `SETTLEMENT_${status}`,
      entity_type: 'SETTLEMENT',
      entity_id: settlementId,
      summary: `تحديث حالة التسوية المالية إلى ${status}`,
      payload: { settlement_id: settlementId, status },
    });
  }
};
