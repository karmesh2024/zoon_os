// @ts-nocheck
// ðŸ” Ù†Ø¸Ø§Ù… Audit Logging Ø´Ø§Ù…Ù„ Ù„Ù…Ø´Ø±ÙˆØ¹ Ø¨ÙŠÙƒØ¨

import { logger } from './logger-safe';
import { logSecurityEvent, logUserAction } from './logger-safe';

export enum AuditAction {
  // ðŸ” Ø§Ù„Ù…ØµØ§Ø¯Ù‚Ø© ÙˆØ§Ù„Ø£Ù…Ø§Ù†
  LOGIN = 'login',
  LOGOUT = 'logout',
  LOGIN_FAILED = 'login_failed',
  PASSWORD_CHANGED = 'password_changed',
  TOKEN_REFRESHED = 'token_refreshed',
  
  // ðŸ‘¥ Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù…ÙŠÙ†
  USER_CREATED = 'user_created',
  USER_UPDATED = 'user_updated',
  USER_DELETED = 'user_deleted',
  USER_ACTIVATED = 'user_activated',
  USER_DEACTIVATED = 'user_deactivated',
  ROLE_CHANGED = 'role_changed',
  
  // ðŸ’° Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ù…Ø§Ù„ÙŠØ©
  PAYMENT_PROCESSED = 'payment_processed',
  TRANSACTION_CREATED = 'transaction_created',
  TRANSACTION_FAILED = 'transaction_failed',
  WITHDRAWAL_REQUESTED = 'withdrawal_requested',
  DEPOSIT_MADE = 'deposit_made',
  REFUND_PROCESSED = 'refund_processed',
  
  // ðŸª Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø®Ø§Ø²Ù†
  WAREHOUSE_CREATED = 'warehouse_created',
  WAREHOUSE_UPDATED = 'warehouse_updated',
  WAREHOUSE_DELETED = 'warehouse_deleted',
  STOCK_UPDATED = 'stock_updated',
  INVENTORY_ADJUSTED = 'inventory_adjusted',
  
  // ðŸ“¦ Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ø·Ù„Ø¨Ø§Øª
  ORDER_CREATED = 'order_created',
  ORDER_UPDATED = 'order_updated',
  ORDER_CANCELLED = 'order_cancelled',
  ORDER_COMPLETED = 'order_completed',
  DELIVERY_ASSIGNED = 'delivery_assigned',
  
  // ðŸ”§ Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
  DATA_EXPORTED = 'data_exported',
  DATA_IMPORTED = 'data_imported',
  SYSTEM_CONFIG_CHANGED = 'system_config_changed',
  BACKUP_CREATED = 'backup_created',
  SECURITY_SETTING_CHANGED = 'security_setting_changed',
  
  // ðŸš¨ Ø£Ø­Ø¯Ø§Ø« Ø£Ù…Ù†ÙŠØ©
  UNAUTHORIZED_ACCESS_ATTEMPT = 'unauthorized_access_attempt',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  PERMISSION_DENIED = 'permission_denied',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  API_ABUSE_DETECTED = 'api_abuse_detected',
}

export enum AuditSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical'
}

export enum AuditEntity {
  USER = 'user',
  ADMIN = 'admin',
  CUSTOMER = 'customer',
  WAREHOUSE = 'warehouse',
  PRODUCT = 'product',
  ORDER = 'order',
  TRANSACTION = 'transaction',
  SYSTEM = 'system'
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string;
  userId?: string;
  adminId?: string;
  severity: AuditSeverity;
  description: string;
  metadata?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  sessionId?: string;
  success: boolean;
  errorMessage?: string;
}

export interface AuditConfig {
  enableConsole: boolean;
  enableDatabase: boolean;
  enableFile: boolean;
  enableRemote: boolean;
  retentionDays: number;
  batchSize: number;
  remoteEndpoint?: string;
}

class AuditLogger {
  private config: AuditConfig;
  private batch: AuditEntry[] = [];
  private sessionId: string;

  constructor(config: Partial<AuditConfig> = {}) {
    this.config = {
      ...defaultConfig,
      ...config,
    };
    this.sessionId = this.generateSessionId();
    
    // Ø¥Ø±Ø³Ø§Ù„ Ø¯ÙØ¹Ø© ÙƒÙ„ 30 Ø«Ø§Ù†ÙŠØ©
    setInterval(() => this.flushBatch(), 30000);
  }

  // ðŸ” Ø¥Ù†Ø´Ø§Ø¡ Ù…Ø¹Ø±Ù ÙØ±ÙŠØ¯
  private generateSessionId(): string {
    return `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // ðŸ†” Ø¥Ù†Ø´Ø§Ø¡ Ù…Ø¹Ø±Ù entry
  private generateEntryId(): string {
    return `entry_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // ðŸ”’ ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø­Ø³Ø§Ø³Ø©
  private sanitizeData(data: unknown): unknown {
    if (typeof data !== 'object' || data === null) {
      return data;
    }

    const sanitized = { ...data } as Record<string, unknown>;
    const sensitiveFields = [
      'password', 'token', 'secret', 'key', 'auth', 'credential',
      'card', 'credit', 'ssn', 'social', 'phone', 'email', 'address',
      'pin', 'cvv', 'iban', 'account', 'balance', 'amount'
    ];

    for (const key in sanitized) {
      if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof sanitized[key] === 'object') {
        sanitized[key] = this.sanitizeData(sanitized[key]);
      }
    }

    return sanitized;
  }

  // ðŸ“ ØªØ³Ø¬ÙŠÙ„ Ø­Ø¯Ø« audit
  log(
    action: AuditAction,
    entity: AuditEntity,
    description: string,
    entityId?: string,
    userId?: string,
    adminId?: string,
    severity: AuditSeverity = AuditSeverity.INFO,
    metadata?: Record<string, unknown>,
    success: boolean = true,
    errorMessage?: string
  ): void {
    const entry: AuditEntry = {
      id: this.generateEntryId(),
      timestamp: new Date().toISOString(),
      action,
      entity,
      entityId,
      userId,
      adminId,
      severity,
      description: this.sanitizeMessage(description),
      metadata: metadata ? this.sanitizeData(metadata) as Record<string, unknown> : undefined,
      ip: this.getClientIP(),
      userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'server',
      sessionId: this.sessionId,
      success,
      errorMessage: errorMessage ? this.sanitizeMessage(errorMessage) : undefined,
    };

    // Ø¥Ø¶Ø§ÙØ© Ù„Ù„Ø¯ÙØ¹Ø©
    this.batch.push(entry);

    // Ø¥Ø±Ø³Ø§Ù„ ÙÙˆØ±ÙŠ Ù„Ù„Ø£Ø­Ø¯Ø§Ø« Ø§Ù„Ø­Ø±Ø¬Ø©
    if (severity === AuditSeverity.CRITICAL) {
      this.flushBatch();
    }

    // Ø¥Ø±Ø³Ø§Ù„ Ø¯ÙØ¹Ø© Ø¥Ø°Ø§ Ø§Ù…ØªÙ„Ø£Øª
    if (this.batch.length >= this.config.batchSize) {
      this.flushBatch();
    }

    // ØªØ³Ø¬ÙŠÙ„ ÙÙŠ ÙˆØ­Ø¯Ø© Ø§Ù„ØªØ­ÙƒÙ…
    if (this.config.enableConsole) {
      this.consoleLog(entry);
    }
  }

  // ðŸ”’ ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ø±Ø³Ø§Ø¦Ù„
  private sanitizeMessage(message: string): string {
    const sensitivePatterns = [
      /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g,
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
      /\b\d{3}-\d{2}-\d{4}\b/g,
      /password\s*[:=]\s*[^\s]+/gi,
      /token\s*[:=]\s*[^\s]+/gi,
    ];

    let sanitized = message;
    sensitivePatterns.forEach(pattern => {
      sanitized = sanitized.replace(pattern, '[REDACTED]');
    });

    return sanitized;
  }

  // ðŸ” Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ IP Ø§Ù„Ø¹Ù…ÙŠÙ„
  private getClientIP(): string {
    if (typeof window !== 'undefined') {
      // ÙÙŠ Ø§Ù„Ù…ØªØµÙØ­
      return 'client';
    }
    return 'server';
  }

  // ðŸ“‹ ØªØ³Ø¬ÙŠÙ„ ÙÙŠ ÙˆØ­Ø¯Ø© Ø§Ù„ØªØ­ÙƒÙ…
  private consoleLog(entry: AuditEntry): void {
    const icon = this.getSeverityIcon(entry.severity);
    const message = `${icon} [AUDIT] ${entry.action.toUpperCase()}: ${entry.description}`;
    
    switch (entry.severity) {
      case AuditSeverity.INFO:
        console.info(message, entry);
        break;
      case AuditSeverity.WARNING:
        console.warn(message, entry);
        break;
      case AuditSeverity.ERROR:
        console.error(message, entry);
        break;
      case AuditSeverity.CRITICAL:
        console.error(`ðŸš¨ CRITICAL AUDIT: ${message}`, entry);
        break;
    }
  }

  // ðŸŽ¯ Ø£ÙŠÙ‚ÙˆÙ†Ø© Ø§Ù„Ø®Ø·ÙˆØ±Ø©
  private getSeverityIcon(severity: AuditSeverity): string {
    switch (severity) {
      case AuditSeverity.INFO: return 'â„¹ï¸';
      case AuditSeverity.WARNING: return 'âš ï¸';
      case AuditSeverity.ERROR: return 'âŒ';
      case AuditSeverity.CRITICAL: return 'ðŸš¨';
      default: return 'ðŸ“';
    }
  }

  // ðŸ’¾ Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø¯ÙØ¹Ø©
  private async flushBatch(): Promise<void> {
    if (this.batch.length === 0) return;

    const entriesToSend = [...this.batch];
    this.batch = [];

    try {
      // Ø­ÙØ¸ ÙÙŠ Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª
      if (this.config.enableDatabase) {
        await this.saveToDatabase(entriesToSend);
      }

      // Ø­ÙØ¸ ÙÙŠ Ù…Ù„Ù
      if (this.config.enableFile) {
        await this.saveToFile(entriesToSend);
      }

      // Ø¥Ø±Ø³Ø§Ù„ Ù„Ù„Ø®Ø§Ø¯Ù…
      if (this.config.enableRemote && this.config.remoteEndpoint) {
        await this.sendToRemote(entriesToSend);
      }

    } catch (error) {
      console.error('ÙØ´Ù„ ÙÙŠ Ø¥Ø±Ø³Ø§Ù„ Ø¯ÙØ¹Ø© audit:', error);
      // Ø¥Ø¹Ø§Ø¯Ø© Ø¥Ø¯Ø®Ø§Ù„ Ø§Ù„Ø¯ÙØ¹Ø© Ù„Ù„Ù…Ø±Ø§Ø¬Ø¹Ø© Ù„Ø§Ø­Ù‚Ø§Ù‹
      this.batch.unshift(...entriesToSend);
    }
  }

  // ðŸ—„ï¸ Ø­ÙØ¸ ÙÙŠ Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª
  private async saveToDatabase(entries: AuditEntry[]): Promise<void> {
    try {
      // ÙŠÙ…ÙƒÙ† ØªØ·Ø¨ÙŠÙ‚ Ù…Ù†Ø·Ù‚ Ø­ÙØ¸ ÙÙŠ Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ù‡Ù†Ø§
      console.log(`Saving ${entries.length} audit entries to database`);
    } catch (error) {
      console.error('Ø®Ø·Ø£ ÙÙŠ Ø­ÙØ¸ audit entries ÙÙŠ Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª:', error);
    }
  }

  // ðŸ“ Ø­ÙØ¸ ÙÙŠ Ù…Ù„Ù
  private async saveToFile(entries: AuditEntry[]): Promise<void> {
    try {
      const logData = entries.map(entry => JSON.stringify(entry)).join('\n');
      // ÙŠÙ…ÙƒÙ† ØªØ·Ø¨ÙŠÙ‚ Ù…Ù†Ø·Ù‚ Ø­ÙØ¸ ÙÙŠ Ù…Ù„Ù Ù‡Ù†Ø§
      console.log(`Saving audit entries to file:\n${logData}`);
    } catch (error) {
      console.error('Ø®Ø·Ø£ ÙÙŠ Ø­ÙØ¸ audit entries ÙÙŠ Ù…Ù„Ù:', error);
    }
  }

  // ðŸŒ Ø¥Ø±Ø³Ø§Ù„ Ù„Ù„Ø®Ø§Ø¯Ù…
  private async sendToRemote(entries: AuditEntry[]): Promise<void> {
    if (!this.config.remoteEndpoint) {
      console.warn('Remote endpoint not configured, skipping remote audit logging');
      return;
    }

    try {
      const response = await fetch(this.config.remoteEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer audit-token',
        },
        body: JSON.stringify({ entries }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Ø®Ø·Ø£ ÙÙŠ Ø¥Ø±Ø³Ø§Ù„ audit entries Ù„Ù„Ø®Ø§Ø¯Ù…:', error);
      throw error;
    }
  }

  // ðŸ” Ø§Ù„Ø§Ø³ØªØ¹Ù„Ø§Ù… Ø¹Ù† Ø§Ù„Ø³Ø¬Ù„Ø§Øª
  async query(filters: {
    action?: AuditAction;
    entity?: AuditEntity;
    userId?: string;
    adminId?: string;
    severity?: AuditSeverity;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }): Promise<AuditEntry[]> {
    // ØªØ·Ø¨ÙŠÙ‚ Ù…Ù†Ø·Ù‚ Ø§Ù„Ø§Ø³ØªØ¹Ù„Ø§Ù… Ù‡Ù†Ø§
    return [];
  }

  // ðŸ“Š Ø¥Ø­ØµØ§Ø¦ÙŠØ§Øª
  getStats(): {
    totalEntries: number;
    entriesByAction: Record<AuditAction, number>;
    entriesBySeverity: Record<AuditSeverity, number>;
    entriesByEntity: Record<AuditEntity, number>;
  } {
    const entriesByAction = {} as Record<AuditAction, number>;
    const entriesBySeverity = {} as Record<AuditSeverity, number>;
    const entriesByEntity = {} as Record<AuditEntity, number>;

    // Ø­Ø³Ø§Ø¨ Ø§Ù„Ø¥Ø­ØµØ§Ø¦ÙŠØ§Øª Ù…Ù† Ø§Ù„Ø¯ÙØ¹Ø© Ø§Ù„Ø­Ø§Ù„ÙŠØ©
    this.batch.forEach(entry => {
      // Count by action
      entriesByAction[entry.action] = (entriesByAction[entry.action] || 0) + 1;
      
      // Count by severity
      entriesBySeverity[entry.severity] = (entriesBySeverity[entry.severity] || 0) + 1;
      
      // Count by entity
      entriesByEntity[entry.entity] = (entriesByEntity[entry.entity] || 0) + 1;
    });

    return {
      totalEntries: this.batch.length,
      entriesByAction,
      entriesBySeverity,
      entriesByEntity,
    };
  }
}

// ðŸŽ›ï¸ Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ø§ÙØªØ±Ø§Ø¶ÙŠØ©
const defaultConfig: AuditConfig = {
  enableConsole: process.env.NODE_ENV === 'development',
  enableDatabase: process.env.NODE_ENV === 'production',
  enableFile: false,
  enableRemote: false,
  retentionDays: 90,
  batchSize: 10,
  remoteEndpoint: process.env.NEXT_PUBLIC_AUDIT_ENDPOINT,
};

// ðŸŒ Ù…Ø«ÙŠÙ„ Ø¹Ø§Ù…
export const auditLogger = new AuditLogger(defaultConfig);

// ðŸŽ¯ Ø¯ÙˆØ§Ù„ Ù…Ø³Ø§Ø¹Ø¯Ø© Ù„Ù„Ø£Ù…Ø§Ù†
export const auditLogin = (userId: string, success: boolean, errorMessage?: string) => {
  auditLogger.log(
    success ? AuditAction.LOGIN : AuditAction.LOGIN_FAILED,
    AuditEntity.USER,
    success ? 'ØªØ³Ø¬ÙŠÙ„ Ø¯Ø®ÙˆÙ„ Ù†Ø§Ø¬Ø­' : 'ÙØ´Ù„ ÙÙŠ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„',
    undefined,
    userId,
    undefined,
    success ? AuditSeverity.INFO : AuditSeverity.WARNING,
    { timestamp: new Date().toISOString() },
    success,
    errorMessage
  );
};

export const auditPermissionDenied = (userId: string, action: string, resource: string) => {
  auditLogger.log(
    AuditAction.PERMISSION_DENIED,
    AuditEntity.USER,
    `Ø±ÙØ¶ Ø§Ù„Ø¥Ø°Ù†: ${action} Ø¹Ù„Ù‰ ${resource}`,
    undefined,
    userId,
    undefined,
    AuditSeverity.WARNING,
    { action, resource }
  );
};

export const auditSensitiveOperation = (adminId: string, operation: string, entity: AuditEntity, entityId?: string) => {
  auditLogger.log(
    AuditAction.SYSTEM_CONFIG_CHANGED,
    entity,
    `Ø¹Ù…Ù„ÙŠØ© Ø­Ø³Ø§Ø³Ø©: ${operation}`,
    entityId,
    undefined,
    adminId,
    AuditSeverity.WARNING,
    { operation }
  );
};

export const auditSecurityEvent = (event: string, details?: Record<string, unknown>) => {
  auditLogger.log(
    AuditAction.SUSPICIOUS_ACTIVITY,
    AuditEntity.SYSTEM,
    `Ø­Ø¯Ø« Ø£Ù…Ù†ÙŠ: ${event}`,
    undefined,
    undefined,
    undefined,
    AuditSeverity.CRITICAL,
    details
  );
};

