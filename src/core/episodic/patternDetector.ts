// @ts-nocheck
import { createClient } from '@supabase/supabase-js';

/**
 * Pattern Detector v2.0 — كاشف الأنماط الزمنية
 * 
 * يحلل zoon_action_log + zoon_agent_experiences لاكتشاف:
 * - أسئلة متكررة (≥ 3 مرات)
 * - أنماط يومية (كل خميس يسأل عن X)
 * - أنماط ساعية (كل صباح يسأل عن Y)
 * 
 * يُشغَّل أسبوعياً عبر Cron أو عند تراكم 20+ تفاعل جديد
 */

const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

export interface QueryPattern {
  query: string;
  repeatCount: number;
  category: string;
  agentKey?: string;
  commonDayOfWeek?: number;
  commonHour?: number;
  confidence: number;
  suggestion?: string;
}

export interface AnalysisResult {
  patternsFound: number;
  patternsUpdated: number;
  newPatterns: number;
}

// =============================
// 🔍 قراءة الأنماط المحفوظة
// =============================

export async function detectUserPatterns(userId: string): Promise<QueryPattern[]> {
  const { data: patterns, error } = await supabase
    .from('zoon_query_patterns')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true)
    .gte('repeat_count', 3)
    .order('repeat_count', { ascending: false })
    .limit(10);

  if (error) {
    console.error('❌ [PatternDetector] Error fetching patterns:', error.message);
    return [];
  }

  return (patterns ?? []).map(p => ({
    query: p.query_template,
    repeatCount: p.repeat_count,
    category: p.category,
    agentKey: p.agent_key,
    commonDayOfWeek: p.common_day_of_week,
    commonHour: p.common_hour,
    confidence: p.confidence,
    suggestion: buildSuggestion(p)
  }));
}

// =============================
// 🧠 تحليل الأنماط من السجلات الخام
// =============================

export async function analyzeAndSavePatterns(userId: string): Promise<AnalysisResult> {
  const result: AnalysisResult = { patternsFound: 0, patternsUpdated: 0, newPatterns: 0 };

  try {
    // 1. جلب آخر 200 تفاعل من action_log
    const { data: logs, error: logErr } = await supabase
      .from('zoon_action_log')
      .select('input, tool_name, created_at')
      .eq('user_id', userId)
      .eq('action_type', 'tool_call')
      .order('created_at', { ascending: false })
      .limit(200);

    // 2. جلب التجارب أيضاً
    const { data: experiences } = await supabase
      .from('zoon_agent_experiences')
      .select('query_summary, agent_name, domain, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (logErr || (!logs?.length && !experiences?.length)) {
      return result;
    }

    // 3. تجميع الأسئلة المتشابهة
    const queryMap = new Map<string, {
      count: number;
      days: number[];
      hours: number[];
      agentKey?: string;
      category: string;
      firstSeen: Date;
      lastSeen: Date;
    }>();

    // معالجة action_log
    for (const log of (logs ?? [])) {
      const query = extractQueryFromLog(log);
      if (!query) continue;
      
      const normalized = normalizeQuery(query);
      const date = new Date(log.created_at);
      
      if (!queryMap.has(normalized)) {
        queryMap.set(normalized, {
          count: 0, days: [], hours: [],
          category: categorizeQuery(query),
          firstSeen: date, lastSeen: date
        });
      }
      
      const entry = queryMap.get(normalized)!;
      entry.count++;
      entry.days.push(date.getDay());
      entry.hours.push(date.getHours());
      entry.lastSeen = date > entry.lastSeen ? date : entry.lastSeen;
    }

    // معالجة experiences
    for (const exp of (experiences ?? [])) {
      if (!exp.query_summary) continue;
      
      const normalized = normalizeQuery(exp.query_summary);
      const date = new Date(exp.created_at);
      
      if (!queryMap.has(normalized)) {
        queryMap.set(normalized, {
          count: 0, days: [], hours: [],
          agentKey: exp.agent_name,
          category: exp.domain || 'general',
          firstSeen: date, lastSeen: date
        });
      }
      
      const entry = queryMap.get(normalized)!;
      entry.count++;
      entry.days.push(date.getDay());
      entry.hours.push(date.getHours());
      entry.agentKey = entry.agentKey || exp.agent_name;
    }

    // 4. تحليل الأنماط الزمنية وحفظها
    for (const [queryTemplate, data] of queryMap) {
      if (data.count < 2) continue; // على الأقل مرتين
      result.patternsFound++;

      const dayDist = buildDistribution(data.days);
      const hourDist = buildDistribution(data.hours);
      const commonDay = findMostCommon(data.days);
      const commonHour = findMostCommon(data.hours);
      
      // حساب الثقة بناءً على التكرار والانتظام
      const confidence = calculateConfidence(data.count, dayDist, hourDist);

      // Upsert: تحديث إن وُجد، إنشاء إن لم يوجد
      const { data: existing } = await supabase
        .from('zoon_query_patterns')
        .select('id')
        .eq('user_id', userId)
        .eq('query_template', queryTemplate)
        .limit(1);

      if (existing && existing.length > 0) {
        await supabase
          .from('zoon_query_patterns')
          .update({
            repeat_count: data.count,
            last_seen_at: data.lastSeen.toISOString(),
            common_day_of_week: commonDay,
            common_hour: commonHour,
            day_distribution: dayDist,
            hour_distribution: hourDist,
            confidence,
            agent_key: data.agentKey,
            proactive_enabled: data.count >= 5 && confidence >= 0.6,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing[0].id);
        
        result.patternsUpdated++;
      } else {
        await supabase
          .from('zoon_query_patterns')
          .insert({
            user_id: userId,
            query_template: queryTemplate,
            category: data.category,
            agent_key: data.agentKey,
            repeat_count: data.count,
            first_seen_at: data.firstSeen.toISOString(),
            last_seen_at: data.lastSeen.toISOString(),
            common_day_of_week: commonDay,
            common_hour: commonHour,
            day_distribution: dayDist,
            hour_distribution: hourDist,
            confidence,
            proactive_enabled: data.count >= 5 && confidence >= 0.6
          });
        
        result.newPatterns++;
      }
    }

    console.log(`[PatternDetector] 📊 Analysis complete: ${result.patternsFound} found, ${result.newPatterns} new, ${result.patternsUpdated} updated`);

  } catch (err: any) {
    console.error('[PatternDetector] Analysis failed:', err.message);
  }

  return result;
}

// =============================
// 🔧 أدوات مساعدة
// =============================

function extractQueryFromLog(log: any): string | null {
  if (!log.input) return null;
  if (typeof log.input === 'string') return log.input;
  if (log.input.query) return log.input.query;
  if (log.input.userQuery) return log.input.userQuery;
  return null;
}

/** تطبيع السؤال: إزالة الأرقام والتواريخ والزوائد */
function normalizeQuery(query: string): string {
  return query
    .replace(/\d{4}/g, '')          // إزالة السنوات
    .replace(/\d+/g, '#')           // استبدال الأرقام برمز
    .replace(/اليوم|الآن|حالياً/g, '') // إزالة الكلمات الزمنية
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function categorizeQuery(query: string): string {
  const categories: [RegExp, string][] = [
    [/سعر|ذهب|عمل|بورصة|دولار/, 'research'],
    [/مخزن|جرد|مستودع|منتج/, 'inventory'],
    [/مبيعات|فاتورة|إيرادات|أرباح/, 'financial'],
    [/تقرير|إحصائ|تحليل/, 'analytics'],
    [/عميل|زبون|شكوى/, 'customers'],
  ];
  
  for (const [regex, cat] of categories) {
    if (regex.test(query)) return cat;
  }
  return 'general';
}

function buildDistribution(values: number[]): Record<string, number> {
  const dist: Record<string, number> = {};
  for (const v of values) {
    dist[String(v)] = (dist[String(v)] || 0) + 1;
  }
  return dist;
}

function findMostCommon(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const freq: Record<number, number> = {};
  for (const v of values) freq[v] = (freq[v] || 0) + 1;
  return Number(Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0]);
}

/** حساب الثقة: أعلى إذا كان التكرار منتظم (نفس اليوم/الساعة) */
function calculateConfidence(count: number, dayDist: Record<string, number>, hourDist: Record<string, number>): number {
  let base = Math.min(1, count / 10); // 10 تكرارات = 1.0
  
  // مكافأة الانتظام اليومي
  const dayValues = Object.values(dayDist);
  if (dayValues.length > 0) {
    const maxDay = Math.max(...dayValues);
    const totalDays = dayValues.reduce((a, b) => a + b, 0);
    const dayRegularity = maxDay / totalDays; // 1.0 = كل المرات في نفس اليوم
    base = base * 0.7 + dayRegularity * 0.3;
  }
  
  return Math.round(base * 100) / 100;
}

function buildSuggestion(pattern: any): string {
  const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  
  if (pattern.common_day_of_week !== null && pattern.common_day_of_week !== undefined) {
    const day = days[pattern.common_day_of_week];
    const hourText = pattern.common_hour !== null ? ` الساعة ${pattern.common_hour}:00` : '';
    return `يسأل عن "${pattern.query_template}" عادة يوم ${day}${hourText} — يمكن تجهيز الرد مسبقاً.`;
  }
  
  return `سؤال متكرر ${pattern.repeat_count} مرات — يستحق تعيين اختصار أو مهارة له.`;
}
