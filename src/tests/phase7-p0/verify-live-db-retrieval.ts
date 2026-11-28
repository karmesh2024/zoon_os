/**
 * Zoon Enterprise AI OS v3.1.4 — Verify Live Supabase Postgres DB RLS Retrieval
 * Location: src/tests/phase7-p0/verify-live-db-retrieval.ts
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { CapabilityHandlersDispatcher } from '../../core/execution/capability-handlers';

const CUSTOMER_EMAIL = 'despitalia1@gmail.com';
const CUSTOMER_PASSWORD = '123456';

async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║   ZOON OS v3.1.4 — VERIFY REAL SUPABASE POSTGRES DB RLS RETRIEVAL   ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.ZOON_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    console.error('❌ Supabase credentials missing.');
    process.exit(1);
  }

  // Login as despitalia1@gmail.com
  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: loginData, error: loginErr } = await authClient.auth.signInWithPassword({
    email: CUSTOMER_EMAIL,
    password: CUSTOMER_PASSWORD,
  });

  if (loginErr || !loginData.session) {
    console.error('❌ Login failed:', loginErr?.message);
    process.exit(1);
  }

  const jwtToken = loginData.session.access_token;
  console.log('✅ Authenticated User JWT Acquired!');

  const dispatcher = new CapabilityHandlersDispatcher();

  const capabilitiesToTest = [
    { key: 'procurement.supplier_delay_analysis', name: 'تحليل تأخر الموردين' },
    { key: 'procurement.purchase_order_status', name: 'متابعة أوامر الشراء' },
    { key: 'procurement.approval_escalation_check', name: 'فحص تجاوزات حدود الصلاحية' },
    { key: 'procurement.inventory_reorder_trigger', name: 'حدود إعادة طلب المخزون' },
  ];

  let allQueriesPassedDB = true;

  for (const cap of capabilitiesToTest) {
    const response = await dispatcher.executeCapability({
      capabilityKey: cap.key,
      tenantId: 'tenant-despitalia-01',
      userRole: 'business_admin',
      bindingId: `bind-test-${Date.now()}`,
      serviceName: cap.name,
      userJwt: jwtToken,
    });

    const isLiveDB = response.executionSource === 'SUPABASE_CUSTOMER_DB_RLS';
    const icon = isLiveDB ? '✅' : '⚠️';
    console.log(`[${icon}] ${cap.key.padEnd(42)} | Source: ${response.executionSource.padEnd(25)} | Rows: ${JSON.stringify(response.data).length} chars`);

    if (!isLiveDB) {
      allQueriesPassedDB = false;
    }
  }

  console.log('\n══════════════════════════════════════════════════════════════════════');
  if (allQueriesPassedDB) {
    console.log('🎯 REAL POSTGRES DB VERIFICATION COMPLETE: ALL DATA RETRIEVED FROM SUPABASE DB VIA RLS!');
  } else {
    console.log('⚠️ SOME CAPABILITIES FELL BACK TO MOCK PAYLOAD');
  }
  console.log('══════════════════════════════════════════════════════════════════════\n');
}

main().catch(err => {
  console.error('❌ Error during live DB retrieval test:', err);
  process.exit(1);
});
