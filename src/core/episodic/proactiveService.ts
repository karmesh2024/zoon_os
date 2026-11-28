// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { detectUserPatterns, analyzeAndSavePatterns, QueryPattern } from './patternDetector';

const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * Proactive Service v2.0 — الخدمة الاستباقية
 * 
 * تُستدعى عند بداية كل محادثة لتحقن سياقاً ذكياً:
 * - أنماط متكررة ليوم اليوم
 * - اقتراحات بناءً على عادات المستخدم
 * - تنبيهات زمنية (أسبوعية/يومية)
 */

export async function getProactiveContext(userId: string): Promise<string> {
  try {
    const todayDate = new Date();
    const currentDay = todayDate.getDay();
    const currentHour = todayDate.getHours();
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

    const patterns = await detectUserPatterns(userId);
    if (patterns.length === 0) return '';

    const contextParts: string[] = [];

    // 1. أنماط مرتبطة بيوم اليوم
    const todayPatterns = patterns.filter(p => p.commonDayOfWeek === currentDay);
    for (const p of todayPatterns) {
      contextParts.push(
        `💡 المستخدم يسأل عادة عن "${p.query}" يوم ${days[currentDay]}` +
        (p.agentKey ? ` (وكيل: ${p.agentKey})` : '') +
        ` — تكرر ${p.repeatCount} مرات بثقة ${(p.confidence * 100).toFixed(0)}%.`
      );
    }

    // 2. أنماط مرتبطة بالساعة الحالية (± ساعة)
    const hourPatterns = patterns.filter(p => 
      p.commonHour !== undefined && 
      Math.abs(p.commonHour - currentHour) <= 1 &&
      !todayPatterns.includes(p)
    );
    for (const p of hourPatterns) {
      contextParts.push(
        `⏰ المستخدم يسأل عادة عن "${p.query}" حوالي الساعة ${p.commonHour}:00.`
      );
    }

    // 3. أنماط عامة عالية الثقة (غير مرتبطة بيوم محدد)
    const highConfidence = patterns.filter(p => 
      p.confidence >= 0.7 && 
      p.repeatCount >= 5 &&
      !todayPatterns.includes(p) && 
      !hourPatterns.includes(p)
    ).slice(0, 2);
    for (const p of highConfidence) {
      contextParts.push(
        `📊 سؤال متكرر بكثرة: "${p.query}" (${p.repeatCount} مرة) — فكّر في تقديم إجابة مباشرة.`
      );
    }

    if (contextParts.length === 0) return '';

    return `\n--- سياق استباقي من الذاكرة العرضية ---\n${contextParts.join('\n')}\nإذا كانت هناك بيانات متاحة لهذه المواضيع، تطوع بطرحها فوراً دون انتظار سؤال المستخدم.`;

  } catch (err: any) {
    console.warn('[ProactiveService] Error (non-blocking):', err.message);
    return '';
  }
}

/**
 * تشغيل تحليل الأنماط لجميع المستخدمين النشطين
 * يُستدعى من Cron أسبوعياً
 */
export async function runPatternAnalysisForAllUsers(): Promise<{
  usersAnalyzed: number;
  totalPatterns: number;
}> {
  const stats = { usersAnalyzed: 0, totalPatterns: 0 };

  try {
    // جلب المستخدمين الذين لديهم تفاعلات حديثة (آخر 30 يوم)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: activeUsers } = await supabase
      .from('zoon_action_log')
      .select('user_id')
      .gte('created_at', thirtyDaysAgo.toISOString())
      .limit(100);

    if (!activeUsers?.length) return stats;

    // إزالة التكرار
    const uniqueUsers = [...new Set(activeUsers.map(u => u.user_id))];

    for (const userId of uniqueUsers) {
      const result = await analyzeAndSavePatterns(userId);
      stats.usersAnalyzed++;
      stats.totalPatterns += result.patternsFound;
    }

    console.log(`[ProactiveService] 🔄 Batch analysis: ${stats.usersAnalyzed} users, ${stats.totalPatterns} patterns`);

  } catch (err: any) {
    console.error('[ProactiveService] Batch analysis failed:', err.message);
  }

  return stats;
}
