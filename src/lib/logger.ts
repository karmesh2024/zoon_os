// @ts-nocheck
// ðŸ“‹ Ù†Ø¸Ø§Ù… Logging Ù…Ø±ÙƒØ²ÙŠ Ø¢Ù…Ù† Ù„Ù…Ø´Ø±ÙˆØ¹ Ø¨ÙŠÙƒØ¨

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  AUDIT = 'audit'
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, any>;
  userId?: string;
  ip?: string;
  userAgent?: string;
  sessionId?: string;
  metadata?: Record<string, any>;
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

  // ðŸ”’ ØªØ´ÙÙŠØ± Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
  private maskSensitiveData(data: any): any {
    if (typeof data !== 'object' || data === null) {
      return data;
    }

    const masked = { ...data };
    const sensitiveFields = [
      'password', 'token', 'secret', 'key', 'auth', 'credential',
      'card', 'credit', 'ssn', 'social', 'phone', 'email', 'address'
    ];

    for (const key in masked) {
      if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
        masked[key] = '[REDACTED]';
      } else if (typeof masked[key] === 'object') {
        masked[key] = this.maskSensitiveData(masked[key]);
      }
    }

    return masked;
  }

  // ðŸ“ Ø¥Ù†Ø´Ø§Ø¡ entry Ø¢Ù…Ù†
  private createLogEntry(
    level: LogLevel, 
    message: string, 
    context?: Record<string, any>
  ): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      sessionId: this.sessionId,
      userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'server',
    };

    // Ø¥Ø¶Ø§ÙØ© Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ø§Ù„Ø³ÙŠØ§Ù‚ Ù…Ø¹ Ø¥Ø®ÙØ§Ø¡ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
    if (context) {
      entry.context = this.maskSensitiveData(context);
    }

    // Ø¥Ø¶Ø§ÙØ© Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… Ù…Ù† Redux Ø¥Ø°Ø§ ÙƒØ§Ù†Øª Ù…ØªÙˆÙØ±Ø©
    if (typeof window !== 'undefined' && (window as any).__REDUX_STATE__) {
      try {
        const state = (window as any).__REDUX_STATE__;
        const currentAdmin = state.auth?.currentAdmin;
        if (currentAdmin?.id) {
          entry.userId = currentAdmin.id;
        }
      } catch (e) {
        // ØªØ¬Ø§Ù‡Ù„ Ø£Ø®Ø·Ø§Ø¡ Ù‚Ø±Ø§Ø¡Ø© Ø­Ø§Ù„Ø© Redux
      }
    }

    return entry;
  }

  // ðŸš€ ØªØ³Ø¬ÙŠÙ„ Ø±Ø³Ø§Ù„Ø©
  private log(level: LogLevel, message: string, context?: Record<string, any>): void {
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
    const logMessage = `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}`;
    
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
      const key = 'secure_logs';
      const existing = localStorage.getItem(key);
      const logs = existing ? JSON.parse(existing) : [];
      
      // Ø§Ù„Ø§Ø­ØªÙØ§Ø¸ Ø¨Ø¢Ø®Ø± 1000 Ø³Ø¬Ù„ ÙÙ‚Ø·
      logs.push(entry);
      if (logs.length > 1000) {
        logs.splice(0, logs.length - 1000);
      }
      
      localStorage.setItem(key, JSON.stringify(logs));
    } catch (error) {
      // ØªØ¬Ø§Ù‡Ù„ Ø£Ø®Ø·Ø§Ø¡ Ø§Ù„ØªØ®Ø²ÙŠÙ†
    }
  }

  // ðŸŒ Ø¥Ø±Ø³Ø§Ù„ Ù„Ù„Ø®Ø§Ø¯Ù…
  private async sendToRemote(entry: LogEntry): Promise<void> {
    try {
      const response = await fetch(this.config.remoteEndpoint!, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify(entry),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      // ØªØ¬Ø§Ù‡Ù„ Ø£Ø®Ø·Ø§Ø¡ Ø§Ù„Ø´Ø¨ÙƒØ© Ù„ØªØ¬Ù†Ø¨ ØªÙƒØ±Ø§Ø± Ø§Ù„Ø·Ù„Ø¨Ø§Øª
    }
  }

  // ðŸŽ¯ API Ø§Ù„Ø¹Ø§Ù…Ø©
  debug(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.DEBUG, message, context);
  }

  info(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.INFO, message, context);
  }

  warn(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.WARN, message, context);
  }

  error(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.ERROR, message, context);
  }

  audit(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.AUDIT, message, context);
  }

  // ðŸ” Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ø§Ù„Ø³Ø¬Ù„Ø§Øª Ø§Ù„Ù…Ø­Ù„ÙŠØ©
  getStoredLogs(): LogEntry[] {
    try {
      const stored = localStorage.getItem('secure_logs');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  // ðŸ—‘ï¸ Ù…Ø³Ø­ Ø§Ù„Ø³Ø¬Ù„Ø§Øª
  clearLogs(): void {
    localStorage.removeItem('secure_logs');
  }
}

// ðŸŽ›ï¸ Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ø§ÙØªØ±Ø§Ø¶ÙŠØ©
const defaultConfig: LoggerConfig = {
  enableConsole: process.env.NODE_ENV === 'development',
  enableRemote: process.env.NODE_ENV === 'production',
  enableStorage: true,
  minLevel: process.env.NODE_ENV === 'development' ? LogLevel.DEBUG : LogLevel.INFO,
  remoteEndpoint: process.env.NEXT_PUBLIC_LOG_ENDPOINT,
  apiKey: process.env.LOG_API_KEY,
};

// ðŸŒ Ù…Ø«ÙŠÙ„ Ø¹Ø§Ù…
export const logger = new SecureLogger(defaultConfig);

// ðŸŽ¯ Ø¯ÙˆØ§Ù„ Ù…Ø³Ø§Ø¹Ø¯Ø©
export const createLogger = (context: Record<string, any>) => {
  return {
    debug: (message: string, extraContext?: Record<string, any>) => 
      logger.debug(message, { ...context, ...extraContext }),
    info: (message: string, extraContext?: Record<string, any>) => 
      logger.info(message, { ...context, ...extraContext }),
    warn: (message: string, extraContext?: Record<string, any>) => 
      logger.warn(message, { ...context, ...extraContext }),
    error: (message: string, extraContext?: Record<string, any>) => 
      logger.error(message, { ...context, ...extraContext }),
    audit: (message: string, extraContext?: Record<string, any>) => 
      logger.audit(message, { ...context, ...extraContext }),
  };
};

// ðŸ” Ø¯ÙˆØ§Ù„ Ø£Ù…Ø§Ù†
export const logSecurityEvent = (event: string, details?: Record<string, any>) => {
  logger.audit(`Security Event: ${event}`, { 
    event, 
    timestamp: new Date().toISOString(),
    ...details 
  });
};

export const logUserAction = (action: string, userId: string, details?: Record<string, any>) => {
  logger.audit(`User Action: ${action}`, { 
    action, 
    userId, 
    timestamp: new Date().toISOString(),
    ...details 
  });
};

