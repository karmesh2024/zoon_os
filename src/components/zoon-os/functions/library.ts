// @ts-nocheck
export interface SovereignHandlerInfo {
  id: string;
  label: string;
  description: string;
  defaultSchema: any;
}

export const SOVEREIGN_HANDLER_LIBRARY: Record<string, SovereignHandlerInfo> = {
  'pdf-generator': {
    id: 'pdf-generator',
    label: 'محرك تقارير PDF',
    description: 'توليد تقارير احترافية عربية بتنسيق PDF',
    defaultSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['title', 'content'],
    }
  },
  'whatsapp-notifier': {
    id: 'whatsapp-notifier',
    label: 'بوابة إشعارات واتساب',
    description: 'إرسال تنبيهات لحظية عبر WhatsApp',
    defaultSchema: {
      type: 'object',
      properties: {
        phone: { type: 'string' },
        message: { type: 'string' }
      },
      required: ['phone', 'message']
    }
  },
  'financial-fetcher': {
    id: 'financial-fetcher',
    label: 'جالب البيانات المالية الحقيقي',
    description: 'الاستعلام المباشر من قاعدة البيانات عن المبيعات، المستحقات',
    defaultSchema: {
      type: 'object',
      properties: {
        type: { enum: ['sales_summary', 'delivery_dues', 'warehouse_stats', 'market_prices', 'all'] },
        dateFrom: { type: 'string' },
        dateTo: { type: 'string' }
      },
      required: ['type']
    }
  },
  'web-search': {
    id: 'web-search',
    label: 'البحث السريع في الويب',
    description: 'البحث عن معلومات لحظية، أخبار، أو أسعار من الإنترنت.',
    defaultSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        maxResults: { type: 'number' }
      },
      required: ['query']
    }
  },
  'deep-research': {
    id: 'deep-research',
    label: 'البحث العميق والتحليل',
    description: 'إجراء بحث مفصل عبر عدة مواقع وتحليل محتوى المواقع.',
    defaultSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        maxPages: { type: 'number' }
      },
      required: ['query']
    }
  },
  'web-fetch': {
    id: 'web-fetch',
    label: 'جالب محتوى المواقع',
    description: 'قراءة المحتوى النصي الكامل من رابط محدد وتحويله إلى Markdown.',
    defaultSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' }
      },
      required: ['url']
    }
  },
  'delegate_to_agent': {
    id: 'delegate_to_agent',
    label: 'تفويض وكيل آخر',
    description: 'تفويض وتمرير المهمة لوكيل آخر ذو اختصاص أنسب',
    defaultSchema: {
      type: 'object',
      properties: {
        targetAgent: { type: 'string' },
        reason: { type: 'string' },
        context: { type: 'string' }
      },
      required: ['targetAgent', 'reason']
    }
  },
  'native-chart-handler': {
    id: 'native-chart-handler',
    label: 'محرك الرسم البياني البسيط',
    description: 'توليد رسم بياني داخلي',
    defaultSchema: {}
  },
  'native-report-handler': {
    id: 'native-report-handler',
    label: 'محرك التقارير النصية الفورية',
    description: 'توليد تقارير Markdown مباشرة',
    defaultSchema: {}
  },
  'native-query-handler': {
    id: 'native-query-handler',
    label: 'محرك الاستعلامات المباشرة',
    description: 'جلب وعرض البيانات كجدول HTML',
    defaultSchema: {}
  },
  'native-formula-handler': {
    id: 'native-formula-handler',
    label: 'محرك العمليات الحسابية',
    description: 'تنفيذ المعادلات الرياضية المباشرة',
    defaultSchema: {}
  }
};

export const getSovereignHandlersList = (): SovereignHandlerInfo[] => Object.values(SOVEREIGN_HANDLER_LIBRARY);
