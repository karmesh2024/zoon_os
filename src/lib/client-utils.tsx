// @ts-nocheck
/**
 * ÙˆØ¸Ø§Ø¦Ù Ù…Ø³Ø§Ø¹Ø¯Ø© Ù„Ù„ØªØ¹Ø§Ù…Ù„ Ù…Ø¹ Ù…Ø´Ø§ÙƒÙ„ hydration ÙˆØªØ¬Ù†Ø¨ Ø¹Ø¯Ù… ØªØ·Ø§Ø¨Ù‚ Ø§Ù„Ø¹Ù…ÙŠÙ„ ÙˆØ§Ù„Ø®Ø§Ø¯Ù…
 */

import React, { useEffect, useState, ReactNode } from 'react';

/**
 * Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù…Ø§ Ø¥Ø°Ø§ ÙƒÙ†Ø§ Ø¹Ù„Ù‰ Ø¬Ø§Ù†Ø¨ Ø§Ù„Ø¹Ù…ÙŠÙ„ (Ø§Ù„Ù…ØªØµÙØ­) Ø£Ù… Ù„Ø§
 */
export const isClientSide = typeof window !== 'undefined';

/**
 * Hook Ù„Ù„ØªØ­Ù‚Ù‚ Ù…Ù† Ø£Ù†Ù†Ø§ Ø¹Ù„Ù‰ Ø¬Ø§Ù†Ø¨ Ø§Ù„Ø¹Ù…ÙŠÙ„
 * ÙŠÙ…ÙƒÙ† Ø§Ø³ØªØ®Ø¯Ø§Ù…Ù‡ Ù„ØªØ£Ø®ÙŠØ± Ø¹Ø±Ø¶ Ø§Ù„Ù…ÙƒÙˆÙ†Ø§Øª Ø­ØªÙ‰ ÙŠÙƒØªÙ…Ù„ Ø§Ù„ØªØ­Ù…ÙŠÙ„ Ø§Ù„Ø£ÙˆÙ„ÙŠ
 * Ù…Ù…Ø§ ÙŠØ³Ø§Ø¹Ø¯ Ø¹Ù„Ù‰ ØªØ¬Ù†Ø¨ Ù…Ø´Ø§ÙƒÙ„ Ø¹Ø¯Ù… ØªØ·Ø§Ø¨Ù‚ hydration
 */
export function useIsClient(): boolean {
  const [isClient, setIsClient] = useState(false);
  
  useEffect(() => {
    setIsClient(true);
  }, []);
  
  return isClient;
}

/**
 * Ù…ÙƒÙˆÙ† ÙŠØ¹Ø±Ø¶ Ù…Ø­ØªÙˆØ§Ù‡ ÙÙ‚Ø· Ø¹Ù„Ù‰ Ø¬Ø§Ù†Ø¨ Ø§Ù„Ø¹Ù…ÙŠÙ„
 * Ù…ÙÙŠØ¯ Ù„Ù…ÙƒÙˆÙ†Ø§Øª ØªØ³ØªØ®Ø¯Ù… API Ø§Ù„Ù…ØªØµÙØ­ Ù…Ø«Ù„ localStorage Ø£Ùˆ ÙˆØ¸Ø§Ø¦Ù window
 * Ø£Ùˆ Ù…ÙƒÙˆÙ†Ø§Øª Ù‚Ø¯ ØªØ®ØªÙ„Ù Ø¨ÙŠÙ† Ø§Ù„Ø®Ø§Ø¯Ù… ÙˆØ§Ù„Ø¹Ù…ÙŠÙ„
 */
interface ClientOnlyProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export function ClientOnly({ 
  children, 
  fallback = null 
}: ClientOnlyProps): JSX.Element {
  const isClient = useIsClient();
  
  if (!isClient) {
    return <>{fallback}</>;
  }
  
  return <>{children}</>;
}

/**
 * ÙˆØ¸ÙŠÙØ© Ù„Ù„Ù‚Ø±Ø§Ø¡Ø© Ø§Ù„Ø¢Ù…Ù†Ø© Ù…Ù† localStorage/sessionStorage
 * ØªØªØ­Ù‚Ù‚ Ø£ÙˆÙ„Ø§Ù‹ Ù…Ù† Ø£Ù†Ù†Ø§ Ø¹Ù„Ù‰ Ø¬Ø§Ù†Ø¨ Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù„ØªØ¬Ù†Ø¨ Ø§Ù„Ø£Ø®Ø·Ø§Ø¡
 */
export function getStorageItem(storage: 'local' | 'session', key: string, defaultValue: any = null): any {
  if (!isClientSide) {
    return defaultValue;
  }
  
  try {
    const storageObj = storage === 'local' ? localStorage : sessionStorage;
    const value = storageObj.getItem(key);
    return value !== null ? value : defaultValue;
  } catch (error) {
    console.error(`Ø®Ø·Ø£ ÙÙŠ Ù‚Ø±Ø§Ø¡Ø© ${key} Ù…Ù† ${storage}Storage:`, error);
    return defaultValue;
  }
}

/**
 * ÙˆØ¸ÙŠÙØ© Ù„Ù„ÙƒØªØ§Ø¨Ø© Ø§Ù„Ø¢Ù…Ù†Ø© Ø¥Ù„Ù‰ localStorage/sessionStorage
 * ØªØªØ­Ù‚Ù‚ Ø£ÙˆÙ„Ø§Ù‹ Ù…Ù† Ø£Ù†Ù†Ø§ Ø¹Ù„Ù‰ Ø¬Ø§Ù†Ø¨ Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù„ØªØ¬Ù†Ø¨ Ø§Ù„Ø£Ø®Ø·Ø§Ø¡
 */
export function setStorageItem(storage: 'local' | 'session', key: string, value: string): boolean {
  if (!isClientSide) {
    return false;
  }
  
  try {
    const storageObj = storage === 'local' ? localStorage : sessionStorage;
    storageObj.setItem(key, value);
    return true;
  } catch (error) {
    console.error(`Ø®Ø·Ø£ ÙÙŠ ÙƒØªØ§Ø¨Ø© ${key} Ø¥Ù„Ù‰ ${storage}Storage:`, error);
    return false;
  }
} 

