// @ts-nocheck
import ts from 'typescript';

export interface AnalysisResult {
  passed: boolean;
  violations: string[];
}

/**
 * CodeAnalyzer — محدد AST لفحص سلامة الكود ديناميكياً قبل التنفيذ
 * يمنع الكود المولد ذاتياً من استدعاء مكتبات النظام الحساسة أو الوصول للمفاتيح السرية
 */
export class CodeAnalyzer {
  
  /**
   * تحليل أكواد TypeScript/JavaScript نحوياً (AST Analysis)
   */
  static analyzeTypeScript(code: string): AnalysisResult {
    const violations: string[] = [];
    
    try {
      const sourceFile = ts.createSourceFile('dynamic.ts', code, ts.ScriptTarget.Latest, true);
      
      // قائمة سوداء للمكتبات المحظورة
      const forbiddenModules = [
        'child_process', 'fs', 'os', 'path', 'net', 'http', 'https', 
        'dns', 'tls', 'cluster', 'readline', 'process'
      ];
      
      // الكلمات المفتاحية العالمية المحظور استخدامها
      // ملاحظة: eval و Function يُعالجان في أقسام CallExpression و NewExpression
      // لذلك لا يُضافان هنا لتجنب التنبيه المزدوج
      const forbiddenGlobals = ['process', 'global', 'globalThis'];

      const visit = (node: ts.Node) => {
        // 1. التحقق من جمل الاستيراد: import ... from '...'
        if (ts.isImportDeclaration(node)) {
          const moduleSpecifier = node.moduleSpecifier;
          if (ts.isStringLiteral(moduleSpecifier)) {
            const mod = moduleSpecifier.text.toLowerCase();
            if (forbiddenModules.includes(mod)) {
              violations.push(`استيراد مكتبة محظورة: "${mod}"`);
            }
          }
        }

        // 2. التحقق من استدعاء الدوال: require('...') أو eval(...)
        if (ts.isCallExpression(node)) {
          const expression = node.expression;
          if (ts.isIdentifier(expression)) {
            const funcName = expression.text;
            
            if (funcName === 'require' && node.arguments.length > 0) {
              const firstArg = node.arguments[0];
              if (ts.isStringLiteral(firstArg)) {
                const mod = firstArg.text.toLowerCase();
                if (forbiddenModules.includes(mod)) {
                  violations.push(`استيراد مكتبة محظورة عبر require: "${mod}"`);
                }
              }
            }
            
            if (funcName === 'eval') {
              violations.push('محاولة استخدام دالة التقييم المحظورة: "eval()"');
            }
            
            if (funcName === 'Function') {
              violations.push('محاولة استخدام الباني المحظور كاستدعاء مباشر: "Function()"');
            }
          }
        }

        // 3. التحقق من إنشاء كائنات جديدة: new Function(...)
        if (ts.isNewExpression(node)) {
          const expression = node.expression;
          if (ts.isIdentifier(expression)) {
            const className = expression.text;
            if (className === 'Function') {
              violations.push('محاولة استخدام الباني المحظور: "new Function"');
            }
          }
        }

        // 4. التحقق من استخدام المعرفات العالمية الحساسة: process.env
        if (ts.isIdentifier(node)) {
          const name = node.text;
          const parent = node.parent;
          
          // 4.1 — فحص الكائنات العالمية المحظورة (process, global, globalThis)
          if (forbiddenGlobals.includes(name)) {
            if (parent) {
              if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
                // مسموح به إذا كان مجرد اسم خاصية داخل كائن آخر: e.g. data.process()
              } else {
                violations.push(`محاولة الوصول إلى الكائن العالمي المحظور: "${name}"`);
              }
            } else {
              violations.push(`محاولة الوصول إلى الكائن العالمي المحظور: "${name}"`);
            }
          }
          
          // 4.2 — كشف تمرير eval/Function كمرجع بدون استدعاء مباشر
          // مثال: const e = eval; e(code) — الكشف يقع على "eval" كمعرف مُسنَد
          if (name === 'eval' || name === 'Function') {
            if (parent && !ts.isCallExpression(parent) && !ts.isNewExpression(parent)) {
              // ليس استدعاء مباشر — قد يكون تمرير مرجعي
              if (parent && ts.isPropertyAccessExpression(parent) && parent.name === node) {
                // مسموح: someObj.eval (اسم خاصية عادي)
              } else if (parent && (ts.isVariableDeclaration(parent) || ts.isBinaryExpression(parent))) {
                violations.push(`محاولة تمرير "${name}" كمرجع — ممنوع أمنياً`);
              }
            }
          }
        }

        ts.forEachChild(node, visit);
      };

      visit(sourceFile);
      
    } catch (err: any) {
      violations.push(`فشل في بناء شجرة التحليل النحوي (AST Parse Error): ${err.message}`);
    }

    return {
      passed: violations.length === 0,
      violations
    };
  }

  /**
   * تحليل أكواد Python نصياً (Static Analysis)
   */
  static analyzePython(code: string): AnalysisResult {
    const violations: string[] = [];
    const forbiddenImports = [
      'os', 'sys', 'subprocess', 'shutil', 'socket', 'urllib', 
      'requests', 'pty', 'platform', 'builtins'
    ];
    
    const lines = code.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // تجنب قراءة التعليقات
      if (line.startsWith('#')) continue;

      // فحص استدعاء المكتبات المحظورة
      for (const mod of forbiddenImports) {
        const importRegex = new RegExp(`\\b(import\\s+${mod}|from\\s+${mod}\\s+import)\\b`, 'i');
        if (importRegex.test(line)) {
          violations.push(`السطر ${i + 1}: محاولة استيراد مكتبة محظورة: "${mod}"`);
        }
      }
      
      // فحص محاولات تشغيل الأكواد العشوائية
      if (/\b(eval|exec)\b\s*\(/.test(line)) {
        violations.push(`السطر ${i + 1}: محاولة استخدام دوال تشغيل عشوائية: eval/exec`);
      }
    }

    return {
      passed: violations.length === 0,
      violations
    };
  }
}
