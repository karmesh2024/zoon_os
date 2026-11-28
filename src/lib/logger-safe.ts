// @ts-nocheck
// ðŸ“‹ Ù†Ø¸Ø§Ù… Logging Ù…Ø±ÙƒØ²ÙŠ Ø¢Ù…Ù† ÙˆÙ…Ø·ÙˆØ± Ù„Ù…Ø´Ø±ÙˆØ¹ Ø¨ÙŠÙƒØ¨

export enum LogLevel {
  DEBUG = "debug",
  INFO = "info",
  WARN = "warn",
  ERROR = "error",
  AUDIT = "audit",
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  userId?: string;
  ip?: string;
  userAgent?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

export interface LoggerConfig {
  enableConsole: boolean;
  enableRemote: boolean;
  enableStorage: boolean;
  minLevel: LogLevel;
  remoteEndpoint?: string;
  apiKey?: string;
}

class SecureLogger {
  private config: LoggerConfig;
  private sessionId: string;

  constructor(config: LoggerConfig) {
    this.config = config;
    this.sessionId = this.generateSessionId();
  }

  // ðŸ” Ø¥Ù†Ø´Ø§Ø¡ Ù…Ø¹Ø±Ù Ø¬Ù„Ø³Ø© Ø¢Ù…Ù†
  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // ðŸ”’ Ø¥Ø®ÙØ§Ø¡ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
  private maskSensitiveData(data: unknown): unknown {
    if (typeof data !== "object" || data === null) {
      return data;
    }

    const masked = { ...data } as Record<string, unknown>;
    const sensitiveFields = [
      "password",
      "token",
      "secret",
      "key",
      "auth",
      "credential",
      "card",
      "credit",
      "ssn",
      "social",
      "phone",
      "email",
      "address",
    ];

    for (const key in masked) {
      if (sensitiveFields.some((field) => key.toLowerCase().includes(field))) {
        masked[key] = "[REDACTED]";
      } else if (typeof masked[key] === "object") {
        masked[key] = this.maskSensitiveData(masked[key]);
      }
    }

    return masked;
  }

  // ðŸ“ Ø¥Ù†Ø´Ø§Ø¡ entry Ø¢Ù…Ù†
  private createLogEntry(
    level: LogLevel,
    message: string,
    context?: Record<string, unknown>,
  ): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      sessionId: this.sessionId,
      userAgent: typeof window !== "undefined"
        ? window.navigator.userAgent
        : "server",
    };

    // Ø¥Ø¶Ø§ÙØ© Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ø§Ù„Ø³ÙŠØ§Ù‚ Ù…Ø¹ Ø¥Ø®ÙØ§Ø¡ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
    if (context) {
      entry.context = this.maskSensitiveData(context) as Record<
        string,
        unknown
      >;
    }

    return entry;
  }

  // ðŸš€ ØªØ³Ø¬ÙŠÙ„ Ø±Ø³Ø§Ù„Ø©
  private log(
    level: LogLevel,
    message: string,
    context?: Record<string, unknown>,
  ): void {
    const entry = this.createLogEntry(level, message, context);

    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ù…Ø³ØªÙˆÙ‰ Ø§Ù„ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ù…Ø·Ù„ÙˆØ¨
    if (!this.shouldLog(level)) {
      return;
    }

    // Ø·Ø¨Ø§Ø¹Ø© ÙÙŠ ÙˆØ­Ø¯Ø© Ø§Ù„ØªØ­ÙƒÙ…
    if (this.config.enableConsole) {
      this.consoleLog(entry);
    }

    // Ø­ÙØ¸ ÙÙŠ Ø§Ù„ØªØ®Ø²ÙŠÙ† Ø§Ù„Ù…Ø­Ù„ÙŠ
    if (this.config.enableStorage) {
      this.saveToStorage(entry);
    }

    // Ø¥Ø±Ø³Ø§Ù„ Ù„Ù„Ø®Ø§Ø¯Ù…
    if (this.config.enableRemote && this.config.remoteEndpoint) {
      this.sendToRemote(entry);
    }
  }

  // ðŸŽ¯ Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ù…Ø³ØªÙˆÙ‰ Ø§Ù„ØªØ³Ø¬ÙŠÙ„
  private shouldLog(level: LogLevel): boolean {
    const levels = Object.values(LogLevel);
    const configLevelIndex = levels.indexOf(this.config.minLevel);
    const messageLevelIndex = levels.indexOf(level);
    return messageLevelIndex >= configLevelIndex;
  }

  // ðŸ“‹ ØªØ³Ø¬ÙŠÙ„ ÙÙŠ ÙˆØ­Ø¯Ø© Ø§Ù„ØªØ­ÙƒÙ…
  private consoleLog(entry: LogEntry): void {
    const logMessage =
      `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}`;

    switch (entry.level) {
      case LogLevel.DEBUG:
        console.debug(logMessage, entry.context || {});
        break;
      case LogLevel.INFO:
        console.info(logMessage, entry.context || {});
        break;
      case LogLevel.WARN:
        console.warn(logMessage, entry.context || {});
        break;
      case LogLevel.ERROR:
        console.error(logMessage, entry.context || {});
        break;
      case LogLevel.AUDIT:
        console.info(`ðŸ” AUDIT: ${logMessage}`, entry.context || {});
        break;
    }
  }

  // ðŸ’¾ Ø­ÙØ¸ ÙÙŠ Ø§Ù„ØªØ®Ø²ÙŠÙ† Ø§Ù„Ù…Ø­Ù„ÙŠ
  private saveToStorage(entry: LogEntry): void {
    try {
      const key = "secure_logs";
      const existing = localStorage.getItem(key);
      const logs = existing ? JSON.parse(existing) as LogEntry[] : [];

      // Ø§Ù„Ø§Ø­ØªÙØ§Ø¸ Ø¨Ø¢Ø®Ø± 1000 Ø³Ø¬Ù„ ÙÙ‚Ø·
      logs.push(entry);
      if (logs.length > 1000) {
        logs.splice(0, logs.length - 1000);
      }

      localStorage.setItem(key, JSON.stringify(logs));
    } catch {
      // ØªØ¬Ø§Ù‡Ù„ Ø£Ø®Ø·Ø§Ø¡ Ø§Ù„ØªØ®Ø²ÙŠÙ†
    }
  }

  // ðŸŒ Ø¥Ø±Ø³Ø§Ù„ Ù„Ù„Ø®Ø§Ø¯Ù…
  private async sendToRemote(entry: LogEntry): Promise<void> {
    try {
      const response = await fetch(this.config.remoteEndpoint!, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify(entry),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch {
      // ØªØ¬Ø§Ù‡Ù„ Ø£Ø®Ø·Ø§Ø¡ Ø§Ù„Ø´Ø¨ÙƒØ© Ù„ØªØ¬Ù†Ø¨ ØªÙƒØ±Ø§Ø± Ø§Ù„Ø·Ù„Ø¨Ø§Øª
    }
  }

  // ðŸŽ¯ API Ø§Ù„Ø¹Ø§Ù…Ø©
  debug(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.DEBUG, message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.INFO, message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.WARN, message, context);
  }

  error(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.ERROR, message, context);
  }

  audit(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.AUDIT, message, context);
  }

  // ðŸ” Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ø§Ù„Ø³Ø¬Ù„Ø§Øª Ø§Ù„Ù…Ø­Ù„ÙŠØ©
  getStoredLogs(): LogEntry[] {
    try {
      const stored = localStorage.getItem("secure_logs");
      return stored ? JSON.parse(stored) as LogEntry[] : [];
    } catch {
      return [];
    }
  }

  // ðŸ—‘ï¸ Ù…Ø³Ø­ Ø§Ù„Ø³Ø¬Ù„Ø§Øª
  clearLogs(): void {
    localStorage.removeItem("secure_logs");
  }
}

// ðŸŽ›ï¸ Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ø§ÙØªØ±Ø§Ø¶ÙŠØ©
const defaultConfig: LoggerConfig = {
  enableConsole: process.env.NODE_ENV === "development",
  enableRemote: process.env.NODE_ENV === "production",
  enableStorage: true,
  minLevel: process.env.NODE_ENV === "development"
    ? LogLevel.DEBUG
    : LogLevel.INFO,
  remoteEndpoint: process.env.NEXT_PUBLIC_LOG_ENDPOINT,
  apiKey: process.env.LOG_API_KEY,
};

// ðŸŒ Ù…Ø«ÙŠÙ„ Ø¹Ø§Ù…
export const logger = new SecureLogger(defaultConfig);

// ðŸŽ¯ Ø¯ÙˆØ§Ù„ Ù…Ø³Ø§Ø¹Ø¯Ø©
export const createLogger = (context: Record<string, unknown>) => {
  return {
    debug: (message: string, extraContext?: Record<string, unknown>) =>
      logger.debug(message, { ...context, ...extraContext }),
    info: (message: string, extraContext?: Record<string, unknown>) =>
      logger.info(message, { ...context, ...extraContext }),
    warn: (message: string, extraContext?: Record<string, unknown>) =>
      logger.warn(message, { ...context, ...extraContext }),
    error: (message: string, extraContext?: Record<string, unknown>) =>
      logger.error(message, { ...context, ...extraContext }),
    audit: (message: string, extraContext?: Record<string, unknown>) =>
      logger.audit(message, { ...context, ...extraContext }),
  };
};

// ðŸ” Ø¯ÙˆØ§Ù„ Ø£Ù…Ø§Ù†
export const logSecurityEvent = (
  event: string,
  details?: Record<string, unknown>,
) => {
  logger.audit(`Security Event: ${event}`, {
    event,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

export const logUserAction = (
  action: string,
  userId: string,
  details?: Record<string, unknown>,
) => {
  logger.audit(`User Action: ${action}`, {
    action,
    userId,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

// ðŸŽ¯ Ø¯ÙˆØ§Ù„ Ù…ØªØ®ØµØµØ© Ù„Ù„Ø®Ø¯Ù…Ø§Øª

// API Logger - Ù„Ù„Ù…Ù‡Ø§Ù… Ø§Ù„Ù…ØªØ¹Ù„Ù‚Ø© Ø¨Ø§Ù„Ù€ API
export const apiLogger = {
  info: (message: string, context?: Record<string, unknown>) =>
    logger.info(`[API] ${message}`, context),
  error: (message: string, context?: Record<string, unknown>) =>
    logger.error(`[API] ${message}`, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    logger.warn(`[API] ${message}`, context),
  debug: (message: string, context?: Record<string, unknown>) =>
    logger.debug(`[API] ${message}`, context),
};

// Auth Logger - Ù„Ù„Ù…Ù‡Ø§Ù… Ø§Ù„Ù…ØªØ¹Ù„Ù‚Ø© Ø¨Ø§Ù„Ù…ØµØ§Ø¯Ù‚Ø©
export const authLogger = {
  info: (message: string, context?: Record<string, unknown>) =>
    logger.info(`[AUTH] ${message}`, context),
  error: (message: string, context?: Record<string, unknown>) =>
    logger.error(`[AUTH] ${message}`, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    logger.warn(`[AUTH] ${message}`, context),
  audit: (message: string, context?: Record<string, unknown>) =>
    logger.audit(`[AUTH] ${message}`, context),
};

// Validation Logger - Ù„Ù„Ù…Ù‡Ø§Ù… Ø§Ù„Ù…ØªØ¹Ù„Ù‚Ø© Ø¨Ø§Ù„ØªØ­Ù‚Ù‚
export const validationLogger = {
  info: (message: string, context?: Record<string, unknown>) =>
    logger.info(`[VALIDATION] ${message}`, context),
  error: (message: string, context?: Record<string, unknown>) =>
    logger.error(`[VALIDATION] ${message}`, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    logger.warn(`[VALIDATION] ${message}`, context),
  debug: (message: string, context?: Record<string, unknown>) =>
    logger.debug(`[VALIDATION] ${message}`, context),
};

// DB Logger - Ù„Ù„Ù…Ù‡Ø§Ù… Ø§Ù„Ù…ØªØ¹Ù„Ù‚Ø© Ø¨Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª
export const dbLogger = {
  info: (message: string, context?: Record<string, unknown>) =>
    logger.info(`[DB] ${message}`, context),
  error: (message: string, context?: Record<string, unknown>) =>
    logger.error(`[DB] ${message}`, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    logger.warn(`[DB] ${message}`, context),
  debug: (message: string, context?: Record<string, unknown>) =>
    logger.debug(`[DB] ${message}`, context),
};

// ðŸ”’ Ø¯Ø§Ù„Ø© ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ù‚Ø¨Ù„ Ø§Ù„ØªØ³Ø¬ÙŠÙ„
export const cleanForLog = (data: unknown): unknown => {
  if (typeof data === "string") {
    // ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ù†ØµÙˆØµ Ù…Ù† Ø§Ù„Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
    return data
      .replace(/password/gi, "[PASSWORD]")
      .replace(/token/gi, "[TOKEN]")
      .replace(/secret/gi, "[SECRET]")
      .replace(/key/gi, "[KEY]")
      .replace(/auth/gi, "[AUTH]")
      .replace(/credential/gi, "[CREDENTIAL]");
  }

  if (typeof data === "object" && data !== null) {
    const cleaned = { ...data } as Record<string, unknown>;
    const sensitiveFields = [
      "password",
      "token",
      "secret",
      "key",
      "auth",
      "credential",
      "card",
      "credit",
      "ssn",
      "social",
      "phone",
      "email",
      "address",
      "user_password",
      "access_token",
      "refresh_token",
      "api_key",
      "private_key",
      "public_key",
      "hash",
      "salt",
    ];

    for (const key in cleaned) {
      if (sensitiveFields.some((field) => key.toLowerCase().includes(field))) {
        cleaned[key] = "[REDACTED]";
      } else if (typeof cleaned[key] === "string") {
        // ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ù‚ÙŠÙ… Ø§Ù„Ù†ØµÙŠØ©
        cleaned[key] = cleanForLog(cleaned[key]);
      } else if (typeof cleaned[key] === "object") {
        // ØªÙ†Ø¸ÙŠÙ Ø§Ù„ÙƒØ§Ø¦Ù†Ø§Øª Ø§Ù„Ù…ØªØ¯Ø§Ø®Ù„Ø©
        cleaned[key] = cleanForLog(cleaned[key]);
      }
    }

    return cleaned;
  }

  return data;
};

// ðŸŽ›ï¸ Ø¯ÙˆØ§Ù„ Ù…Ø³Ø§Ø¹Ø¯Ø© Ù„Ù„ØªÙƒØ§Ù…Ù„ Ù…Ø¹ Redux
export const getCurrentUserId = (): string | null => {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    // Ù…Ø­Ø§ÙˆÙ„Ø© Ø§Ù„Ø­ØµÙˆÙ„ Ù…Ù† Redux store Ø£ÙˆÙ„Ø§Ù‹
    const state = localStorage.getItem("persist:app");
    if (state) {
      const parsed = JSON.parse(state);
      const auth = JSON.parse(parsed.auth || "{}");
      if (auth.user?.id || auth.currentAdmin?.id) {
        return auth.user?.id || auth.currentAdmin?.id;
      }
    }
  } catch {
    // ØªØ¬Ø§Ù‡Ù„ Ø£Ø®Ø·Ø§Ø¡ Ø§Ù„ØªØ­Ù„ÙŠÙ„
  }

  return null;
};

export const getCurrentSession = (): string | null => {
  if (typeof window !== "undefined") {
    try {
      const session = localStorage.getItem("auth_session");
      return session ? JSON.parse(session).id : null;
    } catch {
      return null;
    }
  }
  return null;
};

// ðŸŒ Environment Logger - Ù„Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ø¨ÙŠØ¦Ø©
export const envLogger = {
  check: (key: string, value: string): boolean => {
    // ÙØ­Øµ Ø£Ø³Ø§Ø³ÙŠ Ù„Ù‚ÙŠÙ… Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ø¨ÙŠØ¦Ø©
    if (!value || typeof value !== "string") {
      return false;
    }

    // ÙØ­Øµ Ø·ÙˆÙ„ Ø§Ù„Ù…ÙØ§ØªÙŠØ­
    if (key.length < 3 || key.length > 100) {
      return false;
    }

    // ÙØ­Øµ Ø§Ù„Ø£Ø­Ø±Ù Ø§Ù„Ù…Ø³Ù…ÙˆØ­Ø© ÙÙŠ Ø£Ø³Ù…Ø§Ø¡ Ø§Ù„Ù…ØªØºÙŠØ±Ø§Øª
    if (!/^[A-Z_][A-Z0-9_]*$/.test(key)) {
      return false;
    }

    // ÙØ­Øµ Ù‚ÙŠÙ… Ù…Ø­Ø¯Ø¯Ø© Ø­Ø³Ø¨ Ù†ÙˆØ¹ Ø§Ù„Ù…ØªØºÙŠØ±
    if (key.includes("URL") || key.includes("ENDPOINT")) {
      return /^https?:\/\/.+/.test(value);
    }

    if (
      key.includes("KEY") || key.includes("SECRET") || key.includes("TOKEN")
    ) {
      // ÙØ­Øµ Ø·ÙˆÙ„ Ø§Ù„Ù…ÙØ§ØªÙŠØ­ (Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„ 20 Ø­Ø±Ù Ù„Ù„Ù€ API keys)
      return value.length >= 20;
    }

    if (key.includes("EMAIL")) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    }

    if (key.includes("PASSWORD")) {
      // ÙØ­Øµ Ù‚ÙˆØ© ÙƒÙ„Ù…Ø© Ø§Ù„Ù…Ø±ÙˆØ± (Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„ 8 Ø£Ø­Ø±Ù ÙˆØªØ­ØªÙˆÙŠ Ø¹Ù„Ù‰ Ø­Ø±ÙˆÙ ÙˆØ£Ø±Ù‚Ø§Ù…)
      return /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&]{8,}$/.test(value);
    }

    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø§Ù„Ù‚ÙŠÙ… Ø§Ù„Ù…Ø­Ø¸ÙˆØ±Ø©
    const forbiddenValues = [
      "null",
      "undefined",
      "none",
      "test",
      "example",
      "placeholder",
    ];
    if (forbiddenValues.includes(value.toLowerCase())) {
      return false;
    }

    // ÙØ­Øµ Ø¥Ø¶Ø§ÙÙŠØ© Ù„Ù„Ù‚ÙŠÙ… Ø§Ù„ØªÙŠ ØªØ­ØªÙˆÙŠ Ø¹Ù„Ù‰ Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ø­Ø³Ø§Ø³Ø©
    const sensitivePatterns = [
      /password\s*=\s*['\"]?123/i,
      /secret\s*=\s*['\"]?secret/i,
      /key\s*=\s*['\"]?key/i,
      /token\s*=\s*['\"]?token/i,
    ];

    if (sensitivePatterns.some((pattern) => pattern.test(value))) {
      return false;
    }

    return true;
  },

  validate: (
    config: Record<string, string>,
  ): { isValid: boolean; issues: string[] } => {
    const issues: string[] = [];

    for (const [key, value] of Object.entries(config)) {
      if (!envLogger.check(key, value)) {
        issues.push(`Invalid environment variable: ${key}`);
      }
    }

    return {
      isValid: issues.length === 0,
      issues,
    };
  },
};

