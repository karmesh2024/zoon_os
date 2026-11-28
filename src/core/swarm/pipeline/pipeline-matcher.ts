// ═══════════════════════════════════════════════════════════════════
// ZOON OS — Pipeline Matcher v2 (مُصلح للنص العربي)
// ═══════════════════════════════════════════════════════════════════

import { logger } from '../../utils/logger';

export interface MatchResult {
  matched: boolean;
  pipelineId?: string;
  matchedKeyword?: string;
  confidence: number;
}

export class PipelineMatcher {

  match(input: string, pipelines: any[]): MatchResult | null {
    const normalizedInput = this.normalize(input);

    if (!normalizedInput || normalizedInput.length === 0) {
      logger.warn('⚠️ Empty normalized input — cannot match');
      return null;
    }

    logger.info(`🔍 Matching against: "${normalizedInput.slice(0, 50)}..."`);

    for (const pipeline of pipelines) {
      const config = pipeline.trigger_config || {};

      // فحص الكلمات المستبعدة أولاً
      if (Array.isArray(config.exclude_keywords) && config.exclude_keywords.length > 0) {
        const excludedKeyword = config.exclude_keywords.find((kw: string) => 
          normalizedInput.includes(this.normalize(kw))
        );
        if (excludedKeyword) {
          logger.info(`❌ Excluded by keyword: "${excludedKeyword}" for pipeline "${pipeline.name}"`);
          continue; // تخطّي هذا المسار والانتقال للتالي
        }
      }

      // مطابقة حسب النوع
      let isMatch = false;
      let matchedKeyword = '';
      const keywords: string[] = config.keywords || [];
      const matchMode = config.match_mode || 'any';

      switch (config.type) {
        case 'exact':
          isMatch = keywords.some((kw: string) => 
            normalizedInput === this.normalize(kw)
          );
          break;

        case 'regex':
          isMatch = keywords.some((kw: string) => {
            try {
              const regex = new RegExp(kw, 'iu'); // 'u' flag للـ Unicode
              return regex.test(input);
            } catch {
              return false;
            }
          });
          break;

        case 'intent_match':
        default:
          if (matchMode === 'all') {
            isMatch = keywords.length > 0 && keywords.every((kw: string) => 
              normalizedInput.includes(this.normalize(kw))
            );
            matchedKeyword = keywords.join(' + ');
          } else {
            // any (افتراضي)
            const match = keywords.find((kw: string) => 
              normalizedInput.includes(this.normalize(kw))
            );
            isMatch = !!match;
            matchedKeyword = match || '';
          }
          break;
      }

      if (isMatch) {
        logger.info(`🎯 Pipeline matched: "${pipeline.name}" via "${matchedKeyword}" (confidence: ${config.confidence_threshold || 0.75})`);
        return {
          matched: true,
          pipelineId: pipeline.id,
          matchedKeyword,
          confidence: config.confidence_threshold || 0.75
        };
      }
    }

    logger.info('❌ No pipeline matched');
    return null;
  }

  // ★★★ الإصلاح الحاسم: دعم النص العربي في التطبيع ★★★
  private normalize(text: string): string {
    if (!text) return '';

    return text
      .toLowerCase()
      // إزالة التشكيل العربي
      .replace(/[ًٌٍَُِّْ]/g, '')
      // ✅ الاحتفاظ بالحروف العربية + الإنجليزية + الأرقام + المسافات
      // -ۿ = الحروف العربية الأساسية
      // ݐ-ݿ = الحروف العربية المكملة
      // ࢠ-ࣿ = الحروف العربية الممتدة
      .replace(/[^-ۿݐ-ݿࢠ-ࣿa-zA-Z0-9\s]/g, ' ')
      // إزالة المسافات المتعددة
      .replace(/\s+/g, ' ')
      .trim();
  }
}
