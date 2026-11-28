// @ts-nocheck
import { supabase } from "@/lib/supabase";
import { createClient } from "@supabase/supabase-js";

// عميل سيادي لتجاوز قيود RLS في التقارير الإدارية
const admin_supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * سجل المعالجات المركزي لـ Zoon OS
 * يربط بين "اسم المهارة" في قاعدة البيانات وبين "الدالة البرمجية" في الكود
 */
export const GLOBAL_HANDLERS: Record<string, (args: any) => Promise<any>> = {
  // --- مهارات المحاسبة ---
  'financial_health': async (args) => {
    return await handleFinancialStats(args);
  },
  'financialManager': async (args) => {
    return await handleFinancialStats(args);
  },

  // --- مهارات المخازن ---
  'inventory_audit': async (args) => {
    const { data, error } = await admin_supabase
      .from('warehouse_inventory')
      .select('quantity, catalog_waste_id, catalog_product_id');
    
    if (error) throw error;

    let totalWasteWeight = 0;
    let totalProductCount = 0;

    data?.forEach((item: any) => {
      const qty = Number(item.quantity) || 0;
      if (item.catalog_waste_id) totalWasteWeight += qty;
      else if (item.catalog_product_id) totalProductCount += qty;
    });

    return { totalWasteWeight, totalProductCount };
  },

  // --- مهارات التفويض (Delegation) ---
  'delegate_to_agent': async (args) => {
    console.log(`🔄 [Delegation] Agent requested help from: ${args.targetAgent}`);
    return {
      delegation: true,
      targetAgent: args.targetAgent,
      reason: args.reason,
      context: args.context
    };
  }
};

// وظيفة مشتركة لمعالجة البيانات المالية
async function handleFinancialStats(args: any) {
    console.log("[Handler] Fetching real waste profit data with Admin Privileges...");
    const { data, error } = await admin_supabase
      .from('waste_collection_items')
      .select('name, actual_weight, item_profit, created_at')
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;
    
    console.log(`[Handler] Found ${data?.length || 0} items.`);
    const totalProfit = data?.reduce((sum, item) => sum + (Number(item.item_profit) || 0), 0);
    return {
      items: data,
      total_profit: totalProfit,
      report_date: new Date().toISOString()
    };
}
