// @ts-nocheck
/**
 * Ù†Ø¸Ø§Ù… Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ø¨ÙŠØ¦Ø© Ø¨Ø´ÙƒÙ„ Ø¢Ù…Ù†
 * ÙŠÙ…Ù†Ø¹ ØªØ³Ø±ÙŠØ¨ Ù…ÙØ§ØªÙŠØ­ Ø­Ø³Ø§Ø³Ø© ÙÙŠ Ø§Ù„Ù„ÙˆØ¬
 */

import { envLogger, logger } from './logger-safe';

interface EnvironmentConfig {
  // Ù…Ø·Ù„ÙˆØ¨Ø©
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  
  // Ø§Ø®ØªÙŠØ§Ø±ÙŠØ©
  NEXT_PUBLIC_APP_ENV?: 'development' | 'production' | 'staging';
  DATABASE_URL?: string;
}

class EnvironmentManager {
  private config: EnvironmentConfig | null = null;

  public loadConfig(): EnvironmentConfig {
    if (this.config) {
      return this.config;
    }

    // Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ø¨ÙŠØ¦Ø©
    const nextPublicSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const nextPublicSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const nextPublicAppEnv = process.env.NEXT_PUBLIC_APP_ENV;
    const databaseUrl = process.env.DATABASE_URL;

    const required = {
      NEXT_PUBLIC_SUPABASE_URL: nextPublicSupabaseUrl || '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: nextPublicSupabaseAnonKey || '',
      SUPABASE_SERVICE_ROLE_KEY: supabaseServiceRoleKey || ''
    };

    // ÙØ­Øµ Ø§Ù„Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ù…Ø·Ù„ÙˆØ¨Ø© (ÙÙ‚Ø· Ù„Ù„Ù…ØªØºÙŠØ±Ø§Øª ØºÙŠØ± Ø§Ù„ÙØ§Ø±ØºØ©)
    const missingVars = Object.entries(required)
      .filter(([, value]) => !value || value.trim() === '')
      .map(([key]) => key);

    // ÙÙŠ client-sideØŒ Ù†ØªØ¬Ø§Ù‡Ù„ ÙØ­Øµ SUPABASE_SERVICE_ROLE_KEY
    const isClientSide = typeof window !== 'undefined';
    if (isClientSide) {
      const publicMissingVars = missingVars.filter(key => 
        key !== 'SUPABASE_SERVICE_ROLE_KEY' && key.startsWith('NEXT_PUBLIC_')
      );
      
      if (publicMissingVars.length > 0) {
        logger.error(`Missing required public environment variables: ${publicMissingVars.join(', ')}`);
        throw new Error(`Missing required public environment variables: ${publicMissingVars.join(', ')}`);
      }
    } else {
      // ÙÙŠ server-sideØŒ Ù†ÙØ­Øµ Ø¬Ù…ÙŠØ¹ Ø§Ù„Ù…ØªØºÙŠØ±Ø§Øª
      if (missingVars.length > 0) {
        logger.error(`Missing required environment variables: ${missingVars.join(', ')}`);
        throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
      }
    }

    // ÙØ­Øµ Ø§Ù„Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ø¢Ù…Ù† (ÙÙ‚Ø· Ù„Ù„Ù…ØªØºÙŠØ±Ø§Øª Ø§Ù„Ù…ÙˆØ¬ÙˆØ¯Ø©)
    const isDevelopment = process.env.NODE_ENV === 'development';
    Object.entries(required).forEach(([key, value]) => {
      if (value && !envLogger.check(key, value)) {
        // ÙÙŠ developmentØŒ Ù†ØªØ§Ø¨Ø¹ Ø­ØªÙ‰ Ù„Ùˆ ÙƒØ§Ù† Ø§Ù„ÙØ­Øµ fail
        if (!isDevelopment) {
          throw new Error(`Environment variable ${key} validation failed`);
        }
      }
    });

    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµØ­Ø© URL (ÙÙ‚Ø· Ø¥Ø°Ø§ ÙƒØ§Ù† Ù…ÙˆØ¬ÙˆØ¯Ø§Ù‹)
    if (required.NEXT_PUBLIC_SUPABASE_URL && !this.isValidUrl(required.NEXT_PUBLIC_SUPABASE_URL)) {
      logger.error('Invalid Supabase URL format');
      throw new Error('Invalid Supabase URL format');
    }

    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø£Ù† ANON_KEY ÙŠØ¨Ø¯Ùˆ ØµØ­ÙŠØ­ (ÙÙ‚Ø· Ø¥Ø°Ø§ ÙƒØ§Ù† Ù…ÙˆØ¬ÙˆØ¯Ø§Ù‹)
    if (required.NEXT_PUBLIC_SUPABASE_ANON_KEY && !this.isValidAnonKey(required.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
      logger.error('Invalid Supabase ANON_KEY format');
      throw new Error('Invalid Supabase ANON_KEY format');
    }

    // Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø£Ù† Service Role Key Ù„Ø§ ÙŠØ¨Ø¯Ø£ Ø¨Ù€ NEXT_PUBLIC (ÙÙ‚Ø· Ø¥Ø°Ø§ ÙƒØ§Ù† Ù…ÙˆØ¬ÙˆØ¯Ø§Ù‹)
    if (required.SUPABASE_SERVICE_ROLE_KEY && required.SUPABASE_SERVICE_ROLE_KEY.startsWith('NEXT_PUBLIC_')) {
      logger.security('Service role key incorrectly exposed with NEXT_PUBLIC_ prefix');
      throw new Error('Service role key security violation: starts with NEXT_PUBLIC_');
    }

    this.config = {
      NEXT_PUBLIC_SUPABASE_URL: required.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: required.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: required.SUPABASE_SERVICE_ROLE_KEY,
      NEXT_PUBLIC_APP_ENV: (nextPublicAppEnv as 'development' | 'production' | 'staging') || 'development',
      DATABASE_URL: databaseUrl
    };

    logger.info(`Environment configuration loaded successfully for: ${this.config.NEXT_PUBLIC_APP_ENV} environment`);
    return this.config;
  }

  public getConfig(): EnvironmentConfig {
    if (!this.config) {
      return this.loadConfig();
    }
    return this.config;
  }

  public isProduction(): boolean {
    return this.getConfig().NEXT_PUBLIC_APP_ENV === 'production';
  }

  public isDevelopment(): boolean {
    return this.getConfig().NEXT_PUBLIC_APP_ENV === 'development';
  }

  public isStaging(): boolean {
    return this.getConfig().NEXT_PUBLIC_APP_ENV === 'staging';
  }

  private isValidUrl(url: string): boolean {
    if (!url || url.trim() === '') return false;
    try {
      const urlObj = new URL(url);
      return urlObj.protocol === 'https:' && url.includes('.supabase.co');
    } catch {
      return false;
    }
  }

  private isValidAnonKey(key: string): boolean {
    if (!key || key.trim() === '') return false;
    // Supabase ANON keys usually start with 'eyJ' (JWT) and are 200+ chars
    return key.startsWith('eyJ') && key.length > 100;
  }

  public validateSecuritySettings(): SecurityValidationResult {
    const issues: SecurityIssue[] = [];
    
    // ÙÙŠ client-sideØŒ Ù„Ø§ Ù†ÙØ­Øµ Ø§Ù„Ø£Ù…Ø§Ù† Ø¨Ø¹Ù…Ù‚
    if (typeof window !== 'undefined') {
      return {
        isValid: true,
        issues: []
      };
    }
    
    const config = this.getConfig();

    // ÙØ­Øµ Service Role Key
    if (config.SUPABASE_SERVICE_ROLE_KEY && config.SUPABASE_SERVICE_ROLE_KEY.startsWith('NEXT_PUBLIC_')) {
      issues.push({
        type: 'CRITICAL',
        category: 'Environment',
        message: 'Service role key exposed to client',
        recommendation: 'Remove NEXT_PUBLIC_ prefix from SUPABASE_SERVICE_ROLE_KEY'
      });
    }

    // ÙØ­Øµ Ø¨ÙŠØ¦Ø© Ø§Ù„Ø¥Ù†ØªØ§Ø¬
    if (this.isProduction()) {
      if (!config.DATABASE_URL) {
        issues.push({
          type: 'WARNING',
          category: 'Performance',
          message: 'DATABASE_URL not set for production',
          recommendation: 'Set DATABASE_URL for optimized performance'
        });
      }
    }

    // ÙØ­Øµ URLs
    if (config.NEXT_PUBLIC_SUPABASE_URL && !this.isValidUrl(config.NEXT_PUBLIC_SUPABASE_URL)) {
      issues.push({
        type: 'CRITICAL',
        category: 'Configuration',
        message: 'Invalid Supabase URL',
        recommendation: 'Check NEXT_PUBLIC_SUPABASE_URL format'
      });
    }

    return {
      isValid: issues.filter(i => i.type === 'CRITICAL').length === 0,
      issues
    };
  }

  public getSafeConfigForLogging(): Partial<EnvironmentConfig> {
    const config = this.getConfig();
    return {
      NEXT_PUBLIC_APP_ENV: config.NEXT_PUBLIC_APP_ENV,
      DATABASE_URL: config.DATABASE_URL ? '[SET]' : '[NOT SET]'
      // Ù„Ø§ Ù†Ø¹Ø±Ø¶ Ø§Ù„Ù…ÙØ§ØªÙŠØ­ Ø§Ù„Ø­Ø³Ø§Ø³Ø©
    };
  }
}

export interface SecurityIssue {
  type: 'CRITICAL' | 'WARNING' | 'INFO';
  category: 'Environment' | 'Configuration' | 'Performance' | 'Security';
  message: string;
  recommendation: string;
}

export interface SecurityValidationResult {
  isValid: boolean;
  issues: SecurityIssue[];
}

export const envManager = new EnvironmentManager();

// Ø¯Ø§Ù„Ø© Ù„Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø§Ù„Ø¨ÙŠØ¦Ø© Ø¨Ø´ÙƒÙ„ Ø¢Ù…Ù†
export function validateEnvironment(): void {
  // Check if we're in client-side code
  if (typeof window !== 'undefined') {
    // In client-side, only validate public environment variables
    try {
      const config = envManager.getConfig();
      
      // Check only public variables in client-side
      if (!config.NEXT_PUBLIC_SUPABASE_URL || !config.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        logger.error('Missing required public environment variables in client-side');
        throw new Error('Missing required public environment variables');
      }
      
      logger.info('Client-side environment validation passed successfully');
      return;
    } catch (error) {
      logger.error('Client-side environment validation error:', error);
      // Don't throw error in client-side to prevent app crash
      return;
    }
  }
  
  // Server-side validation (full validation)
  try {
    const validation = envManager.validateSecuritySettings();
    
    if (!validation.isValid) {
      logger.error('Environment validation failed');
      validation.issues.forEach(issue => {
        logger.error(`[${issue.type}] ${issue.message}: ${issue.recommendation}`);
      });
      throw new Error('Environment validation failed');
    }

    if (validation.issues.length > 0) {
      logger.warn(`Environment validation completed with ${validation.issues.length} warnings`);
    } else {
      logger.info('Environment validation passed successfully');
    }
  } catch (error) {
    logger.error('Environment validation error:', error);
    throw error;
  }
}

