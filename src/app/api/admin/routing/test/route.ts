// @ts-nocheck
// Routing Test API Route v1.1
import { NextResponse } from 'next/server';
import { zoonCache, getCachedRoutingRules, getCachedSwarmTemplates, getCachedAgentCatalog } from '../../../../../core/config/routing-cache';
import { extractCleanUserMessage } from '../../../../../core/config/routing-patterns';

export async function POST(req: Request) {
  const startTime = Date.now();
  try {
    const body = await req.json();
    const userInput = body.input || '';

    if (!userInput.trim()) {
      return NextResponse.json({ error: 'حقل المدخلات مطلوب' }, { status: 400 });
    }

    const cleanInput = extractCleanUserMessage(userInput);
    const wordCount = cleanInput.trim().split(/\s+/).length;

    // 1. فحص Caching Engine Stats
    const cacheStatsBefore = zoonCache.getStats();

    // 2. Fast Path Check
    const rules = await getCachedRoutingRules();
    const catalog = await getCachedAgentCatalog();
    const templates = await getCachedSwarmTemplates();

    let matchedRule = null;
    let highestScore = 0;

    for (const rule of rules) {
      if (!rule.keywords || rule.keywords.length === 0) continue;
      const kwMatches = rule.keywords.filter((kw) => kw && cleanInput.toLowerCase().includes(kw.toLowerCase()));

      let isMatch = false;
      if (rule.match_mode === 'exact' && cleanInput.trim().toLowerCase() === rule.keywords[0]?.toLowerCase()) {
        isMatch = true;
      } else if (rule.match_mode === 'min_2' && kwMatches.length >= 2) {
        isMatch = true;
      } else if (rule.match_mode === 'all' && kwMatches.length === rule.keywords.length) {
        isMatch = true;
      } else if (rule.match_mode === 'any' && kwMatches.length > 0) {
        isMatch = true;
      }

      if (isMatch) {
        const score = kwMatches.length * (rule.weight || 1.0);
        if (score > highestScore) {
          highestScore = score;
          matchedRule = rule;
        }
      }
    }

    let decisionSource = 'fallback';
    let selectedAgent = 'general';
    let matchedTemplate = null;
    let confidence = 0.5;
    let reasoning = 'توجيه افتراضي عام';

    // Fast Path Match للجمل القصيرة الحتمية
    if (wordCount <= 3 && matchedRule) {
      decisionSource = 'fast_path';
      selectedAgent = matchedRule.agent_key;
      confidence = Math.min(0.95, 0.70 + highestScore * 0.1);
      reasoning = `مطابقة سريعة لقاعدة الكلمات: [${matchedRule.keywords.slice(0, 3).join(', ')}] (match_mode: ${matchedRule.match_mode}, weight: ${matchedRule.weight})`;
    } else {
      // 3. Swarm Template Match
      for (const t of templates) {
        if (t.is_active === false) continue;
        const minWords = t.min_word_count || 3;
        if (wordCount < minWords) continue;

        let kwList: string[] = [];
        if (Array.isArray(t.trigger_keywords)) {
          kwList = t.trigger_keywords;
        } else if (typeof t.trigger_keywords === 'string') {
          try { kwList = JSON.parse(t.trigger_keywords); } catch (e) { kwList = [t.trigger_keywords]; }
        }

        const matched = kwList.some((kw) => kw && cleanInput.toLowerCase().includes(kw.toLowerCase()));

        if (matched) {
          matchedTemplate = t;
          decisionSource = 'template_match';

          let parsedAgents = [];
          if (Array.isArray(t.agents)) {
            parsedAgents = t.agents;
          } else if (typeof t.agents === 'string') {
            try { parsedAgents = JSON.parse(t.agents); } catch (e) {}
          }

          selectedAgent = parsedAgents[0]?.key || parsedAgents[0]?.agent_key || 'reports';
          confidence = 0.90;
          reasoning = `تطابق مع قالب السرب: "${t.name}" عبر الكلمات الدليلية`;
          break;
        }
      }

      // إذا لم يتطابق Template وكانت هناك قاعدة كلمات مطابقة
      if (!matchedTemplate && matchedRule) {
        decisionSource = 'rule_match';
        selectedAgent = matchedRule.agent_key;
        confidence = Math.min(0.90, 0.65 + highestScore * 0.1);
        reasoning = `مطابقة قواعد الكلمات المفتاحية: [${matchedRule.keywords.slice(0, 3).join(', ')}]`;
      }
    }

    const agentMeta = catalog.find((a) => a.agent_key === selectedAgent) || {
      agent_key: selectedAgent,
      display_name: selectedAgent,
      role: 'general',
    };

    const cacheStatsAfter = zoonCache.getStats();

    return NextResponse.json({
      success: true,
      input: userInput,
      cleanInput,
      wordCount,
      decision: {
        agentKey: selectedAgent,
        displayName: agentMeta.display_name,
        avatarEmoji: agentMeta.avatar_emoji || '🤖',
        role: agentMeta.role,
        confidence,
        source: decisionSource,
        reasoning,
        template: matchedTemplate ? { id: matchedTemplate.id, name: matchedTemplate.name, agents: matchedTemplate.agents } : null,
      },
      latencyMs: Date.now() - startTime,
      cacheStats: cacheStatsAfter,
    });
  } catch (err: any) {
    console.error('[RoutingTestAPI Error]', err);
    return NextResponse.json({ error: err?.message || String(err) || 'فشل اختبار التوجيه', stack: err?.stack }, { status: 500 });
  }
}
