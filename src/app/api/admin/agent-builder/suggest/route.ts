/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — AI Agent Builder Suggestion & Co-Pilot Endpoint
 * ═══════════════════════════════════════════════════════════════
 * 
 * المساعد الذكي التفاعلي المستند إلى النية المباشرة وأسلوب الرد والنموذج
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateSovereignText } from '@/core/ai/model-provider';
import { getAllowedToolsForRole, ROLE_TOOL_MATRIX } from '@/core/swarm/role-tool-matrix';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userIntent, displayName, agentKey, currentRole, responseStyle = 'analytical', defaultModel = 'gemini-2.5-flash', selectedTools, currentStep } = body;

    const intentText = userIntent || body.prompt || displayName || 'وكيل ذكي لمتابعة الأعمال';

    if (!intentText || typeof intentText !== 'string' || intentText.trim().length < 3) {
      return NextResponse.json(
        { success: false, error: 'يرجى كتابة لمحة بسيطة أو وصف لمهمة الوكيل في الخطوة الأولى' },
        { status: 400 }
      );
    }

    const rolesInfo = Object.entries(ROLE_TOOL_MATRIX).map(([r, b]) => ({
      role: r,
      label: b.label,
      allowedTools: b.toolAllowlist,
      requiresApproval: b.requiresApproval,
    }));

    const systemPrompt = `أنت مهندس صياغة الوكلاء الذكي في Zoon OS 3.0 (Intent-Driven Co-Pilot).
مهمتك قراءة نية وهدف المستخدم الحقيقية، وأسلوب الرد المختار (${responseStyle})، واقتراح تفاصيل البرسونا والدور والأدوات بدقة متناهية.

سياق المعطيات التراكمي المتاح حتى الآن (Cumulative Wizard State):
- النية والمهمة الأساسية المكتوبة: "${intentText}"
- الاسم الحالي: "${displayName || 'لم يحدد بعد'}"
- رمز الوكيل (Key): "${agentKey || 'لم يحدد بعد'}"
- أسلوب الرد المختار: "${responseStyle}" (analytical=تحليلي صارم, balanced=متوازن مهني, creative=إبداعي حواري)
- النموذج المستهدف: "${defaultModel}"
- الدور المحدد حالياً: "${currentRole || 'لم يحدد بعد'}"
- الأدوات المختارة حالياً: ${JSON.stringify(selectedTools || [])}

الأدوار المتاحة وقواعد الأدوات لكل دور:
${JSON.stringify(rolesInfo, null, 2)}

قواعد الاقتراح الإلزامية:
1. حلل نية المهمة "${intentText}" وأسلوب الرد "${responseStyle}" وحدد أفضل دور (suggestedRole) يناظرها (مثلاً: أسلوب تحليلي مع ديون ينطبق على data_fetcher أو executor).
2. اختر أدوات (suggestedTools) تقع حصرياً ضمن toolAllowlist للدور المقترح.
3. اكتب SOP دقيق يعكس أسلوب الرد المختار (${responseStyle}). لو تحليلي: التزم بالصرامة والأرقام والمصادر. لو إبداعي: التزم بالأسلوب الحواري المشوق.
4. ارجع كائن JSON فقط بدون أي نص خارجه بالشكل التالي:

{
  "suggestedRole": "data_fetcher",
  "suggestedDisplayName": "وكيل متابعة الديون والمستحقات",
  "suggestedAgentKey": "debt_monitoring_agent",
  "suggestedAvatarEmoji": "💰",
  "suggestedColor": "#f59e0b",
  "suggestedCategory": "finance",
  "suggestedTools": ["get_real_data", "financial-list-pending-settlements"],
  "suggestedKeywords": ["ديون", "مستحقات", "عملاء", "تنبيهات"],
  "suggestedSop": "أنت وكيل متخصص بأسلوب رد ${responseStyle}. تابع وتأكد من الديون الحقيقية بلا تأليف أرقام.",
  "clarifyingQuestions": [
    "هل ترغب في أن يستخرج الوكيل بيانات الديون فقط، أم يقوم أيضاً بإرسال إشعارات وتصدير تقارير PDF؟"
  ]
}`;

    const llmResponse = await generateSovereignText({
      tier: 'smart',
      system: systemPrompt,
      prompt: `تحليل النية والتعبئة الذكية التراكمية للمرحلة ${currentStep || 1}:`,
      tools: {},
      maxSteps: 1,
    });

    const rawText = llmResponse.text || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { success: false, error: 'فشل الـ AI في صياغة مقترح البرسونا التراكمي' },
        { status: 500 }
      );
    }

    const suggestions = JSON.parse(jsonMatch[0]);

    if (suggestions.suggestedRole && ROLE_TOOL_MATRIX[suggestions.suggestedRole as keyof typeof ROLE_TOOL_MATRIX]) {
      const allowlist = getAllowedToolsForRole(suggestions.suggestedRole as any);
      suggestions.suggestedTools = (suggestions.suggestedTools || []).filter((t: string) => allowlist.includes(t as any));
    }

    return NextResponse.json({
      success: true,
      suggestions,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ أثناء توليد الاقتراحات: ${err.message}` },
      { status: 500 }
    );
  }
}
