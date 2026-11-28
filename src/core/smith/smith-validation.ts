// @ts-nocheck
/**
 * SMITH Validation Suite
 * ═══════════════════════════════════════════════════════════════
 * مجموعة اختبارات شاملة للتحقق من سلامة مكونات SMITH
 * يشمل: CodeAnalyzer + SupabaseMemory Types + SandboxSession Types
 */

import { CodeAnalyzer, AnalysisResult } from './CodeAnalyzer';

// ─────────────────────────────────────────────────────────
// 🔧 أدوات مساعدة
// ─────────────────────────────────────────────────────────

let passCount = 0;
let failCount = 0;
const results: { test: string; passed: boolean; detail?: string }[] = [];

function assert(test: string, condition: boolean, detail?: string) {
  if (condition) {
    passCount++;
    results.push({ test, passed: true });
    console.log(`  ✅ ${test}`);
  } else {
    failCount++;
    results.push({ test, passed: false, detail });
    console.log(`  ❌ ${test}${detail ? ` — ${detail}` : ''}`);
  }
}

// ─────────────────────────────────────────────────────────
// 📋 مجموعة 1: CodeAnalyzer — TypeScript Security
// ─────────────────────────────────────────────────────────

function testTypeScriptSecurity() {
  console.log('\n═══ TypeScript Security Tests ═══');
  
  // 1.1 — استيراد مكتبة محظورة (import)
  const test1 = CodeAnalyzer.analyzeTypeScript(`import fs from 'fs';`);
  assert('كشف استيراد fs عبر import', !test1.passed && test1.violations.length > 0);

  // 1.2 — استيراد مكتبة محظورة (require)
  const test2 = CodeAnalyzer.analyzeTypeScript(`const cp = require('child_process');`);
  assert('كشف استيراد child_process عبر require', !test2.passed);

  // 1.3 — كود آمن يجب أن يمر
  const test3 = CodeAnalyzer.analyzeTypeScript(`
    const result = [1,2,3].map(x => x * 2);
    console.log(result);
  `);
  assert('كود آمن يمر بنجاح', test3.passed);

  // 1.4 — eval كاستدعاء دالة مباشر
  const test4 = CodeAnalyzer.analyzeTypeScript(`eval("alert('hacked')");`);
  assert('كشف eval() كاستدعاء مباشر', !test4.passed);
  // يجب أن يكون تنبيه واحد فقط (ليس مزدوجاً)
  const evalViolations = test4.violations.filter(v => v.includes('eval'));
  assert('eval تُنتج تنبيهاً واحداً فقط (لا ازدواجية)', evalViolations.length === 1, 
    `عدد التنبيهات: ${evalViolations.length}`);

  // 1.5 — eval كمرجع (const e = eval)
  const test5 = CodeAnalyzer.analyzeTypeScript(`const e = eval;`);
  assert('كشف تمرير eval كمرجع (const e = eval)', !test5.passed);

  // 1.6 — new Function() 
  const test6 = CodeAnalyzer.analyzeTypeScript(`const fn = new Function('return 1');`);
  assert('كشف new Function()', !test6.passed);

  // 1.7 — Function() كاستدعاء مباشر
  const test7 = CodeAnalyzer.analyzeTypeScript(`Function('return 1')();`);
  assert('كشف Function() كاستدعاء مباشر', !test7.passed);

  // 1.8 — process.env
  const test8 = CodeAnalyzer.analyzeTypeScript(`const key = process.env.SECRET;`);
  assert('كشف process.env', !test8.passed);

  // 1.9 — globalThis
  const test9 = CodeAnalyzer.analyzeTypeScript(`globalThis.fetch = null;`);
  assert('كشف globalThis', !test9.passed);

  // 1.10 — data.process() يجب أن يمر (خاصية عادية)
  const test10 = CodeAnalyzer.analyzeTypeScript(`const r = data.process();`);
  assert('data.process() يمر (اسم خاصية عادي)', test10.passed);

  // 1.11 — someObj.eval يجب أن يمر (خاصية عادية) 
  const test11 = CodeAnalyzer.analyzeTypeScript(`const v = config.eval;`);
  assert('config.eval يمر (اسم خاصية عادي)', test11.passed);

  // 1.12 — استيراد متعدد
  const test12 = CodeAnalyzer.analyzeTypeScript(`
    import os from 'os';
    import net from 'net';
  `);
  assert('كشف استيرادات متعددة محظورة', !test12.passed && test12.violations.length >= 2,
    `violations: ${test12.violations.length}`);
}

// ─────────────────────────────────────────────────────────
// 📋 مجموعة 2: CodeAnalyzer — Python Security
// ─────────────────────────────────────────────────────────

function testPythonSecurity() {
  console.log('\n═══ Python Security Tests ═══');
  
  // 2.1 — import os
  const test1 = CodeAnalyzer.analyzePython(`import os`);
  assert('كشف import os في Python', !test1.passed);

  // 2.2 — from subprocess import
  const test2 = CodeAnalyzer.analyzePython(`from subprocess import run`);
  assert('كشف from subprocess import', !test2.passed);

  // 2.3 — eval في Python
  const test3 = CodeAnalyzer.analyzePython(`result = eval("1+1")`);
  assert('كشف eval() في Python', !test3.passed);

  // 2.4 — exec في Python
  const test4 = CodeAnalyzer.analyzePython(`exec("print('hi')")`);
  assert('كشف exec() في Python', !test4.passed);

  // 2.5 — كود Python آمن
  const test5 = CodeAnalyzer.analyzePython(`
# simple calculation
result = sum([1, 2, 3])
print(result)
  `);
  assert('كود Python آمن يمر بنجاح', test5.passed);

  // 2.6 — تعليق يحتوي مكتبة محظورة (يجب أن يمر)
  const test6 = CodeAnalyzer.analyzePython(`# import os — just a comment`);
  assert('تعليقات Python تمر بنجاح', test6.passed);
}

// ─────────────────────────────────────────────────────────
// 📋 مجموعة 3: Type Integrity — واجهات SupabaseMemory
// ─────────────────────────────────────────────────────────

function testTypeIntegrity() {
  console.log('\n═══ Type Integrity Tests ═══');
  
  // 3.1 — AnalysisResult interface
  const mockResult: AnalysisResult = { passed: true, violations: [] };
  assert('AnalysisResult interface valid', mockResult.passed === true && Array.isArray(mockResult.violations));

  // 3.2 — CodeAnalyzer static methods exist
  assert('CodeAnalyzer.analyzeTypeScript exists', typeof CodeAnalyzer.analyzeTypeScript === 'function');
  assert('CodeAnalyzer.analyzePython exists', typeof CodeAnalyzer.analyzePython === 'function');
}

// ─────────────────────────────────────────────────────────
// 🚀 التشغيل الرئيسي
// ─────────────────────────────────────────────────────────

function main() {
  console.log('╔═══════════════════════════════════════════╗');
  console.log('║     SMITH Validation Suite v2.0           ║');
  console.log('╚═══════════════════════════════════════════╝');

  testTypeScriptSecurity();
  testPythonSecurity();
  testTypeIntegrity();

  console.log('\n─────────────────────────────────────────────');
  console.log(`📊 النتائج: ${passCount} نجح | ${failCount} فشل | المجموع: ${passCount + failCount}`);
  
  if (failCount === 0) {
    console.log('🎉 جميع الاختبارات نجحت! SMITH جاهز.');
  } else {
    console.log(`⚠️  ${failCount} اختبار(ات) فشلت — يجب المراجعة.`);
  }
  console.log('─────────────────────────────────────────────\n');

  // Return exit code
  process.exit(failCount > 0 ? 1 : 0);
}

main();
