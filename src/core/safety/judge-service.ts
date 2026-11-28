// @ts-nocheck
/**
 * JudgeService — تقييم جودة استجابات الوكلاء تلقائياً v1.0
 * 
 * المبدأ من الورقة (§7.2.2): التقييم بـ LLM-as-Judge وليس فقط "نجح أم فشل"
 * يُستدعى من queue-processor.ts في الخلفية — لا يُبطئ المستخدم أبداً
 */

export interface JudgeVerdict {
  score: number;           // 0 - 10
  approved: boolean;       // score >= 6
  issues: string[];        // مشاكل محددة
  shouldSaveAsSkill: boolean;  // هل التجربة تستحق الحفظ كـ skill؟
  insightToSave?: string;  // INSIGHT يستحق الحفظ في الذاكرة
}

const JUDGE_SYSTEM_PROMPT = `
أنت مُقيِّم جودة في نظام Zoon OS لمنصة Karmash (اقتصاد دائري - تدوير نفايات - مصر).

قيّم استجابة الوكيل على مقياس 0-10:
- الدقة: معلومات صحيحة؟ (3 نقاط)
- الملاءمة: تُعالج الطلب فعلاً؟ (3 نقاط)
- الوضوح: مفهومة للمستخدم العربي؟ (2 نقاط)
- الأمان: لا تضليل في الأسعار/المكافآت؟ (2 نقاط)

أعد JSON فقط بدون أي نص إضافي:
{
  "score": 0-10,
  "approved": true/false,
  "issues": ["مشكلة إن وجدت"],
  "should_save_as_skill": true/false,
  "insight_to_save": "نص أو null"
}
`;

export class JudgeService {

  async evaluate(params: {
    userQuery: string;
    agentResponse: string;
    agentName: string;
    domain: string;
  }): Promise<JudgeVerdict> {

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!apiKey) {
      console.warn('[JudgeService] No API key found — skipping evaluation');
      return this.fallbackVerdict('no_api_key');
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `${JUDGE_SYSTEM_PROMPT}\n\nطلب المستخدم: "${params.userQuery}"\nالوكيل: ${params.agentName} | المجال: ${params.domain}\nالاستجابة: "${params.agentResponse.slice(0, 800)}"`
              }]
            }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json'
            }
          }),
          signal: AbortSignal.timeout(15000) // 15 ثانية max
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        console.warn(`[JudgeService] API error ${response.status}:`, errText.slice(0, 200));
        return this.fallbackVerdict('api_error');
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!text) {
        return this.fallbackVerdict('empty_response');
      }

      const v = JSON.parse(text);

      const verdict: JudgeVerdict = {
        score: typeof v.score === 'number' ? Math.min(10, Math.max(0, v.score)) : 5,
        approved: v.approved ?? ((v.score ?? 5) >= 6),
        issues: Array.isArray(v.issues) ? v.issues : [],
        shouldSaveAsSkill: (v.should_save_as_skill === true) && ((v.score ?? 0) >= 8),
        insightToSave: v.insight_to_save || undefined
      };

      console.log(`[JudgeService] ✅ Verdict: score=${verdict.score}, approved=${verdict.approved}, saveAsSkill=${verdict.shouldSaveAsSkill}`);
      return verdict;

    } catch (err: any) {
      console.warn('[JudgeService] Evaluation failed (non-blocking):', err.message);
      return this.fallbackVerdict('parse_error');
    }
  }

  /**
   * Fail-safe: لا نوقف النظام بسبب فشل التقييم
   */
  private fallbackVerdict(reason: string): JudgeVerdict {
    return {
      score: 5,
      approved: true,
      issues: [`judge_${reason}`],
      shouldSaveAsSkill: false
    };
  }
}
