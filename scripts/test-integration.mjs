import { readFileSync, existsSync, statSync } from 'fs';
import { join } from 'path';
const ROOT = process.cwd();

let passed = 0; let failed = 0;
function check(label, condition, detail = '') {
  if (condition) { console.log(`  ✅ ${label}${detail ? ' — ' + detail : ''}`); passed++; }
  else           { console.log(`  ❌ ${label}${detail ? ' — ' + detail : ''}`); failed++; }
}

// ── 1. SSE Endpoint ──────────────────────────────────────────────────────────
console.log('\n━━━ 1. SSE Endpoint ━━━');
const sessionId = 'studio-test-' + Date.now();
const sseRes = await fetch(`http://localhost:3000/api/zoon/trace/stream?sessionId=${sessionId}`);
check('SSE يرد بـ 200', sseRes.status === 200, `status=${sseRes.status}`);
check('Content-Type هو text/event-stream', sseRes.headers.get('content-type')?.includes('text/event-stream') ?? false);
check('Access-Control-Allow-Origin مفتوح', sseRes.headers.get('access-control-allow-origin') === '*');
sseRes.body?.cancel();

// ── 2. Routing API ───────────────────────────────────────────────────────────
console.log('\n━━━ 2. Routing API ━━━');
const routeRes = await fetch('http://localhost:3000/api/admin/routing/test', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ input: 'مشتريات شهرية' })
});
const routeData = await routeRes.json();
check('Routing API يعمل', routeRes.status === 200);
check('Cache يعمل (hits > 0)', (routeData.cacheStats?.routing_rules?.hits ?? 0) > 0, 
  `hits=${routeData.cacheStats?.routing_rules?.hits}`);

// ── 3. الملفات الجديدة ───────────────────────────────────────────────────────
console.log('\n━━━ 3. الملفات المُنشأة ━━━');
const newFiles = [
  'src/app/api/zoon/trace/stream/route.ts',
  'src/components/zoon-os/LiveExecutionTrace.tsx',
];
for (const f of newFiles) {
  const full = join(ROOT, f);
  const ok = existsSync(full);
  check(f.split('/').pop(), ok, ok ? `${statSync(full).size} bytes` : 'مفقود');
}

// ── 4. ZoonArtifactStudio ────────────────────────────────────────────────────
console.log('\n━━━ 4. ربط LiveExecutionTrace بالاستوديو ━━━');
const studio = readFileSync(join(ROOT, 'src/components/zoon-os/ZoonArtifactStudio.tsx'), 'utf8');
check('import LiveExecutionTrace', studio.includes('import LiveExecutionTrace'));
check('<LiveExecutionTrace مُستخدم', studio.includes('<LiveExecutionTrace'));
check('sessionId={studioSessionId} صحيح', studio.includes('sessionId={studioSessionId}'));

// ── 5. universal-agent.ts ────────────────────────────────────────────────────
console.log('\n━━━ 5. SSE Events في universal-agent.ts ━━━');
const agent = readFileSync(join(ROOT, 'src/core/swarm/universal-agent.ts'), 'utf8');
check('emitTraceEvent موجودة', agent.includes('emitTraceEvent'));
check('agent_start يُرسل', agent.includes("'agent_start'"));
check('agent_end يُرسل (success)', agent.includes("'agent_end'"));
check('globalThis.__traceEventBus مُستخدم', agent.includes('__traceEventBus'));

// ── 6. task-decomposer.ts ────────────────────────────────────────────────────
console.log('\n━━━ 6. SSE Events في task-decomposer.ts ━━━');
const decomp = readFileSync(join(ROOT, 'src/core/swarm/nodes/task-decomposer.ts'), 'utf8');
check('swarm_start يُرسل', decomp.includes("'swarm_start'"));
check('swarm_end (success) يُرسل', decomp.includes("'swarm_completed'"));
check('swarm_end (failed) يُرسل', decomp.includes("'swarm_total_failure'"));

// ── 7. SSE route.ts يُصدّر traceEventBus ───────────────────────────────────
console.log('\n━━━ 7. TraceEventBus ━━━');
const sseRoute = readFileSync(join(ROOT, 'src/app/api/zoon/trace/stream/route.ts'), 'utf8');
check('TraceEventBus class موجود', sseRoute.includes('class TraceEventBus'));
check('globalThis.__traceEventBus', sseRoute.includes('__traceEventBus'));
check('Heartbeat كل 15 ثانية', sseRoute.includes('15000'));

// ── النتيجة ──────────────────────────────────────────────────────────────────
console.log('\n' + '═'.repeat(50));
console.log(`\n📊 النتيجة:`);
console.log(`   ✅ نجح: ${passed} | ❌ فشل: ${failed} | 📈 ${Math.round(passed/(passed+failed)*100)}%`);
if (failed === 0) console.log('\n🎉 التكامل الكامل يعمل بنجاح!');
else console.log('\n⚠️ راجع الفروع الفاشلة أعلاه.');
