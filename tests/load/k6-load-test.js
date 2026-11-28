import http from 'k6/http';
import { check, sleep } from 'k6';

// ═══════════════════════════════════════════════════════════════
// Zoon OS 3.0 — Load Test Suite (k6)
// ═══════════════════════════════════════════════════════════════
// Thresholds المطلوبة بحسب خطة التنفيذ:
// 1. p95 < 15s (95% من الطلبات تُجيب في أقل من 15 ثانية)
// 2. error_rate < 1% (نسبة الأخطاء أقل من 1%)
// ═══════════════════════════════════════════════════════════════

export const options = {
  stages: [
    { duration: '30s', target: 5 },   // Ramp up لـ 5 مشاركين بالتوازي
    { duration: '1m',  target: 10 },  // محاكاة ضغط متوسط (10 مستخدمين متزامنين)
    { duration: '30s', target: 0 },   // Ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],    // error rate < 1%
    http_req_duration: ['p(95)<15000'], // p95 < 15s
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

const TEST_PROMPTS = [
  'أريد تقرير مشتريات شهري مفصل',
  'كم كمية بضاعة المخزون المتبقية في الفرع؟',
  'ابحث عن أحدث أسعار المواد العالمية',
  'تقرير مالي شامل لجميع المبيعات والأرباح',
];

export default function () {
  const prompt = TEST_PROMPTS[Math.floor(Math.random() * TEST_PROMPTS.length)];

  // 1. اختبر Routing Test Endpoint (أداء خفيف وحرج)
  const routeRes = http.post(
    `${BASE_URL}/api/admin/routing/test`,
    JSON.stringify({ input: prompt }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(routeRes, {
    'routing test status 200': (r) => r.status === 200,
    'routing latency < 2s': (r) => r.timings.duration < 2000,
  });

  sleep(1);

  // 2. اختبر AI Agent Builder Simulation Test
  const testAgentRes = http.post(
    `${BASE_URL}/api/admin/agents/debt_collector/test`,
    JSON.stringify({ testMessage: 'أعطني تقرير الموردين' }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(testAgentRes, {
    'agent test status 200': (r) => r.status === 200,
    'agent test completed': (r) => r.json() && r.json().success === true,
  });

  sleep(2);
}
