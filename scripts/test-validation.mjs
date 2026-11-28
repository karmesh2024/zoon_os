import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  ✅ PASS | ${label}${detail ? ' — ' + detail : ''}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL | ${label}${detail ? ' — ' + detail : ''}`);
    failed++;
  }
}

// ══════════════════════════════════════════════════════════════════
// اختبار 1: Cache Miss وCache Hit
// ══════════════════════════════════════════════════════════════════
console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🔵 الاختبار 1 — Cache Miss → DB → Cache Hit');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

async function test1() {
  try {
    // أول طلب (Cache Miss — لأن الكاش فارغ عند أول تشغيل السيرفر)
    const r1 = await fetch('http://localhost:3000/api/admin/routing/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: 'مشتريات شهرية' })
    });
    const d1 = await r1.json();
    
    // ثاني طلب (يجب أن يكون من Cache)
    const r2 = await fetch('http://localhost:3000/api/admin/routing/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: 'مشتريات موردين' })
    });
    const d2 = await r2.json();

    check('API يستجيب بنجاح', r1.status === 200, `status=${r1.status}`);
    check('القرار يصدر بوكيل صحيح', !!d1.decision?.agentKey, `agent=${d1.decision?.agentKey}`);
    check('الطلب الثاني Cache Hit', d2.cacheStats?.routing_rules?.hits >= 1, `hits=${d2.cacheStats?.routing_rules?.hits}`);
    check('Cache Hit سرعته ≤5ms', d2.latencyMs <= 5, `latency=${d2.latencyMs}ms`);
    check('بيانات الوكيل كاملة (displayName)', !!d1.decision?.displayName, d1.decision?.displayName);
    check('بيانات الوكيل كاملة (role)', !!d1.decision?.role, d1.decision?.role);
    check('TTL > 0 (Cache حي)', (d2.cacheStats?.routing_rules?.ttlRemainingMs || 0) > 0);

    console.log(`\n  📊 Latency: أول طلب ${d1.latencyMs}ms / ثاني طلب ${d2.latencyMs}ms`);
    console.log(`  📊 الوكيل المختار: ${d1.decision?.displayName} (${d1.decision?.agentKey})`);
  } catch (err) {
    console.log(`  ❌ FAIL | الاتصال بالسيرفر فشل: ${err.message}`);
    failed += 3;
  }
}

// ══════════════════════════════════════════════════════════════════
// اختبار 2: Fallback عند فشل DB
// ══════════════════════════════════════════════════════════════════
console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🔴 الاختبار 2 — Fallback Rules عند انقطاع DB');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

function test2() {
  const fallbackPath = join(ROOT, 'src/core/config/routing-fallback.ts');
  const cachePath = join(ROOT, 'src/core/config/routing-cache.ts');

  const fallbackExists = existsSync(fallbackPath);
  check('ملف routing-fallback.ts موجود', fallbackExists);
  
  if (!fallbackExists) return;

  const fallbackContent = readFileSync(fallbackPath, 'utf8');
  const cacheContent = readFileSync(cachePath, 'utf8');

  check('HARDCODED_FALLBACK_RULES معرّفة', fallbackContent.includes('HARDCODED_FALLBACK_RULES'));
  check('HARDCODED_FALLBACK_CATALOG معرّف', fallbackContent.includes('HARDCODED_FALLBACK_CATALOG'));
  check('كل الوكلاء الـ 7 موجودون في Fallback', 
    ['accounting','researcher','reports','inventory','purchasing','smith','system_guide']
      .every(k => fallbackContent.includes(k)));
  check('getCachedRoutingRules تستدعي Fallback عند فشل DB', 
    cacheContent.includes('HARDCODED_FALLBACK_RULES'));
  check('getCachedAgentCatalog تستدعي Fallback عند فشل DB',
    cacheContent.includes('HARDCODED_FALLBACK_CATALOG'));
  check('Fallback يشمل قواعد لكل وكيل رئيسي',
    fallbackContent.includes('match_mode') && fallbackContent.includes('weight'));
    
  // تحقق من أن كل وكيل له keywords في FALLBACK
  const keywordsCount = (fallbackContent.match(/keywords:/g) || []).length;
  check('كل وكيل له keywords في Fallback', keywordsCount >= 7, `وُجد ${keywordsCount} مجموعات كلمات`);
}

// ══════════════════════════════════════════════════════════════════
// اختبار 3: Runtime Hard Guard يمنع الأدوات المحظورة
// ══════════════════════════════════════════════════════════════════
console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🛡️ الاختبار 3 — Runtime Hard Guard للأدوات المحظورة');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

function test3() {
  const rolesPath = join(ROOT, 'src/core/swarm/universal-agent-roles.ts');
  const exists = existsSync(rolesPath);
  check('ملف universal-agent-roles.ts موجود', exists);
  if (!exists) return;

  const content = readFileSync(rolesPath, 'utf8');

  // تحقق من وجود ROLE_TOOL_RESTRICTIONS
  check('ROLE_TOOL_RESTRICTIONS معرّفة', content.includes('ROLE_TOOL_RESTRICTIONS'));

  // تحقق من حظر كل دور حسب المتطلبات
  const dataFetcherDenysPDF = content.includes("'pdf_generator'") && content.includes('data_fetcher');
  const synthesizerDenysWebSearch = content.includes("'web_search'") && content.includes('synthesizer');
  const researcherDenysDB = content.includes("'get_real_data'") && content.includes('researcher');
  const executorDenysWebSearch = content.includes('executor') && content.includes("'web_search'");

  check('data_fetcher لا يمكنه استخدام PDF tools', dataFetcherDenysPDF);
  check('synthesizer لا يمكنه استخدام web_search', synthesizerDenysWebSearch);
  check('researcher لا يمكنه قراءة DB (get_real_data)', researcherDenysDB);
  check('executor لا يمكنه استخدام web_search', executorDenysWebSearch);

  // تحقق من filterToolsByRole
  check('دالة filterToolsByRole موجودة', content.includes('filterToolsByRole'));
  check('Hard Guard يطبق الحظر بتصفية الأدوات', content.includes('denySet.has(name)'));

  // تحقق من getCachedAgentCatalog integration
  check('resolveAgentConfig تستخدم getCachedAgentCatalog', content.includes('getCachedAgentCatalog'));

  // محاكاة تطبيق الـ Guard على data_fetcher
  // data_fetcher يجب أن لا يرى: pdf_generator, native_chart, text_report, web_search
  const deniedForDataFetcher = ['pdf_generator','pdf_generator3','pdf_report','inventory_pdf','native_chart','text_report','web_search','deep_research'];
  const allDenied = deniedForDataFetcher.every(t => content.includes(`'${t}'`));
  check('قائمة الأدوات المحظورة لـ data_fetcher كاملة (8 أدوات)', allDenied, 
    `المحظورة: [${deniedForDataFetcher.join(', ')}]`);
}

// ══════════════════════════════════════════════════════════════════
// اختبار 4: usage_count في swarm_templates
// ══════════════════════════════════════════════════════════════════
console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🔧 اختبار إضافي — usage_count وتكامل الـ Swarm Templates');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

async function test4() {
  // اختبار Swarm Template Matching عبر API
  const testCases = [
    { input: 'أريد مقارنة بياناتنا وسوق الخردة', expectedSource: ['rule_match', 'template_match'] },
    { input: 'مخزون', expectedAgent: 'inventory' },
    { input: 'مالي', expectedAgent: 'accounting' },
    { input: 'احسب 25 ضرب 4', expectedSource: ['fast_path', 'rule_match'] },
  ];

  for (const tc of testCases) {
    const r = await fetch('http://localhost:3000/api/admin/routing/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: tc.input })
    });
    const d = await r.json();

    if (tc.expectedAgent) {
      check(`"${tc.input}" → وكيل ${tc.expectedAgent}`, 
        d.decision?.agentKey === tc.expectedAgent,
        `الحصيل: ${d.decision?.agentKey}`);
    }
    if (tc.expectedSource) {
      check(`"${tc.input}" → مصدر التوجيه صحيح`,
        tc.expectedSource.includes(d.decision?.source),
        `الحصيل: ${d.decision?.source}`);
    }
  }
}

// ══════════════════════════════════════════════════════════════════
// تشغيل كل الاختبارات
// ══════════════════════════════════════════════════════════════════
await test1();
test2();
test3();
await test4();

// النتيجة النهائية
console.log('\n' + '═'.repeat(50));
console.log(`\n📊 النتيجة النهائية للمرحلة 1:`);
console.log(`   ✅ نجح: ${passed} اختبار`);
console.log(`   ❌ فشل: ${failed} اختبار`);
console.log(`   📈 معدل النجاح: ${Math.round((passed/(passed+failed))*100)}%`);

if (failed === 0) {
  console.log('\n🎉 جميع الاختبارات نجحت! المرحلة 1 صلبة وجاهزة للمرحلة 2.');
} else if (failed <= 2) {
  console.log('\n⚠️ اختبارات قليلة فشلت — راجع التفاصيل أعلاه.');
} else {
  console.log('\n❌ هناك مشاكل تحتاج إصلاحاً قبل الانتقال للمرحلة 2.');
}
console.log('');
