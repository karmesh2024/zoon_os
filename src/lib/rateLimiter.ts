// @ts-nocheck
// ðŸš¦ Ù†Ø¸Ø§Ù… Rate Limiting Ù…ØªØ·ÙˆØ± Ù„Ù…Ø´Ø±ÙˆØ¹ Ø¨ÙŠÙƒØ¨

export interface RateLimitConfig {
  windowMs: number; // Ø§Ù„Ù†Ø§ÙØ°Ø© Ø§Ù„Ø²Ù…Ù†ÙŠØ© Ø¨Ø§Ù„Ù…ÙŠÙ„ÙŠ Ø«Ø§Ù†ÙŠØ©
  maxRequests: number; // Ø§Ù„Ø­Ø¯ Ø§Ù„Ø£Ù‚ØµÙ‰ Ù„Ù„Ø·Ù„Ø¨Ø§Øª
  message?: string; // Ø±Ø³Ø§Ù„Ø© Ø§Ù„Ø®Ø·Ø£
  keyGenerator?: (req: Request) => string; // Ù…ÙˆÙ„Ø¯ Ø§Ù„Ù…ÙØ§ØªÙŠØ­
  skipSuccessfulRequests?: boolean; // ØªØ¬Ø§Ù‡Ù„ Ø§Ù„Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ù†Ø§Ø¬Ø­Ø©
  skipFailedRequests?: boolean; // ØªØ¬Ø§Ù‡Ù„ Ø§Ù„Ø·Ù„Ø¨Ø§Øª Ø§Ù„ÙØ§Ø´Ù„Ø©
  headers?: boolean; // Ø¥Ø¶Ø§ÙØ© headers Ù„Ù„Ø§Ø³ØªØ¬Ø§Ø¨Ø©
  limit?: number; // Ù„Ù„Ø­Ø¯ Ù…Ù† Ø§Ù„Ø·Ù„Ø¨Ø§Øª Ø­Ø³Ø¨ user
  skip?: (req: Request) => boolean; // Ø¯Ø§Ù„Ø© Ù„ØªØ®Ø·ÙŠ Ø§Ù„ØªØ­Ù‚Ù‚
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
  totalHits: number;
}

class RateLimiter {
  private store: Map<string, { count: number; resetTime: number; totalHits: number }> = new Map();
  private config: RateLimitConfig;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(config: RateLimitConfig) {
    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµØ­Ø© Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª
    if (!config || typeof config !== 'object') {
      throw new Error('RateLimiter config must be a valid object');
    }

    // Ø®Ù„Ø· Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ø§Ù„Ø§ÙØªØ±Ø§Ø¶ÙŠØ© Ù…Ø¹ Ø§Ù„Ù…Ø®ØµØµØ© - Ø§Ù„Ù…Ø®ØµØµØ© ØªØªØ¬Ø§ÙˆØ² Ø§Ù„Ø§ÙØªØ±Ø§Ø¶ÙŠØ©
    this.config = {
      ...{
        windowMs: 60000, // Ø¯Ù‚ÙŠÙ‚Ø© ÙˆØ§Ø­Ø¯Ø© Ø§ÙØªØ±Ø§Ø¶ÙŠØ§Ù‹
        maxRequests: 60,
        message: 'ØªÙ… ØªØ¬Ø§ÙˆØ² Ø§Ù„Ø­Ø¯ Ø§Ù„Ù…Ø³Ù…ÙˆØ­ Ù…Ù† Ø§Ù„Ø·Ù„Ø¨Ø§Øª. ÙŠØ±Ø¬Ù‰ Ø§Ù„Ù…Ø­Ø§ÙˆÙ„Ø© Ù„Ø§Ø­Ù‚Ø§Ù‹.',
        skipSuccessfulRequests: false,
        skipFailedRequests: false,
        headers: true,
      },
      ...config,
    };

    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµØ­Ø© Ø§Ù„Ù‚ÙŠÙ…
    if (this.config.windowMs <= 0 || this.config.maxRequests <= 0) {
      throw new Error('windowMs and maxRequests must be positive numbers');
    }

    // ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ø³Ø¬Ù„Ø§Øª Ø§Ù„Ù…Ù†ØªÙ‡ÙŠØ© Ø§Ù„ØµÙ„Ø§Ø­ÙŠØ© ÙƒÙ„ 5 Ø¯Ù‚Ø§Ø¦Ù‚
    this.cleanupInterval = setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  // ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ù…ÙˆØ§Ø±Ø¯ Ø¹Ù†Ø¯ ØªØ¯Ù…ÙŠØ± Ø§Ù„ÙƒØ§Ø¦Ù†
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.store.clear();
  }

  // ðŸ§¹ ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ø³Ø¬Ù„Ø§Øª Ø§Ù„Ù…Ù†ØªÙ‡ÙŠØ© Ø§Ù„ØµÙ„Ø§Ø­ÙŠØ©
  private cleanup(): void {
    const now = Date.now();
    // Ø§Ø³ØªØ®Ø¯Ø§Ù… Ø·Ø±ÙŠÙ‚Ø© Ù…ØªÙˆØ§ÙÙ‚Ø© Ù…Ø¹ ES2017
    this.store.forEach((value, key) => {
      if (value.resetTime <= now) {
        this.store.delete(key);
      }
    });
  }

  // ðŸ”‘ Ø¥Ù†Ø´Ø§Ø¡ Ù…ÙØªØ§Ø­ ÙØ±ÙŠØ¯ Ù„Ù„Ø·Ù„Ø¨
  private generateKey(req: Request): string {
    try {
      if (this.config.keyGenerator) {
        return this.config.keyGenerator(req);
      }

      // Ø¥Ù†Ø´Ø§Ø¡ Ù…ÙØªØ§Ø­ Ø¨Ù†Ø§Ø¡Ù‹ Ø¹Ù„Ù‰ IP Ùˆ User-Agent
      const ip = req.headers.get('x-forwarded-for') ||
                  req.headers.get('x-real-ip') ||
                  '127.0.0.1';
      
      const userAgent = req.headers.get('user-agent') || 'unknown';
      const path = new URL(req.url).pathname;
      
      return `${ip}:${userAgent}:${path}`;
    } catch (error) {
      // ÙÙŠ Ø­Ø§Ù„Ø© Ø®Ø·Ø£ØŒ Ø§Ø³ØªØ®Ø¯Ù… Ù…ÙØªØ§Ø­ Ø§Ø­ØªÙŠØ§Ø·ÙŠ
      return `error:${Date.now()}:${Math.random()}`;
    }
  }

  // ðŸŽ¯ Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø§Ù„Ø­Ø¯ Ø§Ù„Ù…Ø³Ù…ÙˆØ­
  async checkLimit(req: Request): Promise<{ allowed: boolean; info?: RateLimitInfo; remainingTime?: number }> {
    try {
      // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµØ­Ø© Ø§Ù„Ø·Ù„Ø¨
      if (!req || typeof req !== 'object' || !req.url) {
        throw new Error('Invalid request object');
      }

      // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø§Ù„ØªØ®Ø·ÙŠ
      if (this.config.skip && this.config.skip(req)) {
        return { allowed: true };
      }

      const key = this.generateKey(req);
      const now = Date.now();
      
      // Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø­Ø§Ù„ÙŠØ©
      const current = this.store.get(key) || { count: 0, resetTime: now + this.config.windowMs, totalHits: 0 };
      
      // ØªØ­Ø¯ÙŠØ« Ø§Ù„Ù†Ø§ÙØ°Ø© Ø§Ù„Ø²Ù…Ù†ÙŠØ©
      if (now > current.resetTime) {
        current.count = 0;
        current.resetTime = now + this.config.windowMs;
      }

      // Ø²ÙŠØ§Ø¯Ø© Ø§Ù„Ø¹Ø¯Ø§Ø¯
      current.count++;
      current.totalHits++;
      
      // Ø­ÙØ¸ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª
      this.store.set(key, current);

      // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø§Ù„Ø­Ø¯ Ø§Ù„Ù…Ø³Ù…ÙˆØ­
      const allowed = current.count <= this.config.maxRequests;
      const remaining = Math.max(0, this.config.maxRequests - current.count);

      const info: RateLimitInfo = {
        limit: this.config.maxRequests,
        remaining,
        reset: current.resetTime,
        totalHits: current.totalHits,
      };

      const remainingTime = current.resetTime - now;

      return { allowed, info, remainingTime };
    } catch (error) {
      // ÙÙŠ Ø­Ø§Ù„Ø© Ø®Ø·Ø£ØŒ Ø§Ø¹Ø±Ø¶ Ø§Ù„Ø·Ù„Ø¨
      console.error('RateLimit check failed:', error);
      return { allowed: true };
    }
  }

  // ðŸ“Š Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ø§Ù„Ø­Ø§Ù„Ø©
  getStatus(key: string): RateLimitInfo | null {
    const data = this.store.get(key);
    if (!data) return null;

    return {
      limit: this.config.maxRequests,
      remaining: Math.max(0, this.config.maxRequests - data.count),
      reset: data.resetTime,
      totalHits: data.totalHits,
    };
  }

  // ðŸ—‘ï¸ Ù…Ø³Ø­ Ø¨ÙŠØ§Ù†Ø§Øª Ù…ÙØ§ØªÙŠØ­ Ù…Ø¹ÙŠÙ†Ø©
  clearKey(key: string): void {
    this.store.delete(key);
  }

  // ðŸ”„ Ø¥Ø¹Ø§Ø¯Ø© ØªØ¹ÙŠÙŠÙ† Ø¬Ù…ÙŠØ¹ Ø§Ù„Ø­Ø¯ÙˆØ¯
  reset(): void {
    this.store.clear();
  }
}

// ðŸŽ›ï¸ Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Rate Limiting Ø§Ù„Ù…Ø®ØªÙ„ÙØ©
export const rateLimitConfigs = {
  // Ø­Ø¯ Ø¹Ø§Ù… Ù„Ù„API
  general: {
    windowMs: 15 * 60 * 1000, // 15 Ø¯Ù‚ÙŠÙ‚Ø©
    maxRequests: 1000,
    message: 'ØªÙ… ØªØ¬Ø§ÙˆØ² Ø§Ù„Ø­Ø¯ Ø§Ù„Ù…Ø³Ù…ÙˆØ­ Ù…Ù† Ø§Ù„Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ø¹Ø§Ù…Ø©.',
  } as RateLimitConfig,

  // Ø­Ø¯ ØµØ§Ø±Ù… Ù„Ù„Ù…ØµØ§Ø¯Ù‚Ø©
  auth: {
    windowMs: 15 * 60 * 1000, // 15 Ø¯Ù‚ÙŠÙ‚Ø©
    maxRequests: 5,
    message: 'ØªÙ… ØªØ¬Ø§ÙˆØ² Ø­Ø¯ Ù…Ø­Ø§ÙˆÙ„Ø§Øª ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„.',
  } as RateLimitConfig,

  // Ø­Ø¯ Ù…ØªÙˆØ³Ø· Ù„Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
  sensitive: {
    windowMs: 10 * 60 * 1000, // 10 Ø¯Ù‚Ø§Ø¦Ù‚
    maxRequests: 10,
    message: 'ØªÙ… ØªØ¬Ø§ÙˆØ² Ø­Ø¯ Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©.',
  } as RateLimitConfig,

  // Ø­Ø¯ Ù„Ù„Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ø«Ù‚ÙŠÙ„Ø©
  heavy: {
    windowMs: 60 * 60 * 1000, // Ø³Ø§Ø¹Ø©
    maxRequests: 50,
    message: 'ØªÙ… ØªØ¬Ø§ÙˆØ² Ø­Ø¯ Ø§Ù„Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ø«Ù‚ÙŠÙ„Ø©.',
  } as RateLimitConfig,

  // Ø­Ø¯ ÙÙˆØ±ÙŠ Ù„Ù„Ø·Ù„Ø¨Ø§Øª Ø§Ù„ÙÙˆØ±ÙŠØ©
  immediate: {
    windowMs: 60 * 1000, // Ø¯Ù‚ÙŠÙ‚Ø© ÙˆØ§Ø­Ø¯Ø©
    maxRequests: 1,
    message: 'Ø§Ù„Ø·Ù„Ø¨ Ø§Ù„Ø³Ø§Ø¨Ù‚ Ù„Ù… ÙŠØªÙ… Ù…Ø¹Ø§Ù„Ø¬ØªÙ‡ Ø¨Ø¹Ø¯.',
  } as RateLimitConfig,
};

// ðŸŒ instances Ù…Ø®ØªÙ„ÙØ©
export const generalLimiter = new RateLimiter(rateLimitConfigs.general);
export const authLimiter = new RateLimiter(rateLimitConfigs.auth);
export const sensitiveLimiter = new RateLimiter(rateLimitConfigs.sensitive);
export const heavyLimiter = new RateLimiter(rateLimitConfigs.heavy);
export const immediateLimiter = new RateLimiter(rateLimitConfigs.immediate);

// ðŸ”§ Ø¯ÙˆØ§Ù„ Ù…Ø³Ø§Ø¹Ø¯Ø©
export const createCustomLimiter = (config: RateLimitConfig) => {
  return new RateLimiter(config);
};

// ðŸš€ Middleware Ù„Ù€ Next.js
export const createRateLimitMiddleware = (limiter: RateLimiter) => {
  return async (req: Request): Promise<Response | null> => {
    const { allowed, info, remainingTime } = await limiter.checkLimit(req);

    if (!allowed) {
      const response = new Response(
        JSON.stringify({ 
          error: 'Too Many Requests',
          message: 'ØªÙ… ØªØ¬Ø§ÙˆØ² Ø§Ù„Ø­Ø¯ Ø§Ù„Ù…Ø³Ù…ÙˆØ­ Ù…Ù† Ø§Ù„Ø·Ù„Ø¨Ø§Øª.',
          retryAfter: Math.ceil(remainingTime! / 1000),
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': Math.ceil(remainingTime! / 1000).toString(),
          },
        }
      );

      // Ø¥Ø¶Ø§ÙØ© headers Ù…Ø¹Ù„ÙˆÙ…Ø§ØªÙŠØ©
      if (info) {
        response.headers.set('X-RateLimit-Limit', info.limit.toString());
        response.headers.set('X-RateLimit-Remaining', info.remaining.toString());
        response.headers.set('X-RateLimit-Reset', Math.ceil(info.reset / 1000).toString());
      }

      return response;
    }

    return null; // Ù…ØªØ§Ø­
  };
};

// ðŸ” Rate Limiting Ù„Ù„Ø£Ù…Ø§Ù†
export const securityRateLimiter = new RateLimiter({
  windowMs: 5 * 60 * 1000, // 5 Ø¯Ù‚Ø§Ø¦Ù‚
  maxRequests: 3,
  keyGenerator: (req) => {
    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || 'unknown';
    return `security:${ip}:${userAgent}`;
  },
});

// ðŸ“± Rate Limiting Ù„Ù„Ù…Ø³ØªØ®Ø¯Ù…ÙŠÙ†
export const userRateLimiter = new RateLimiter({
  windowMs: 60 * 1000, // Ø¯Ù‚ÙŠÙ‚Ø© ÙˆØ§Ø­Ø¯Ø©
  maxRequests: 100,
  keyGenerator: (req) => {
    const userId = req.headers.get('x-user-id') || 'anonymous';
    return `user:${userId}`;
  },
});

// ðŸ” Rate Limiting Ù„Ù„Ø¨Ø­Ø«
export const searchRateLimiter = new RateLimiter({
  windowMs: 60 * 1000, // Ø¯Ù‚ÙŠÙ‚Ø© ÙˆØ§Ø­Ø¯Ø©
  maxRequests: 20,
  keyGenerator: (req) => {
    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    const query = new URL(req.url).searchParams.get('q') || '';
    return `search:${ip}:${query.substring(0, 50)}`;
  },
});

