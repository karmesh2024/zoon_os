// @ts-nocheck
import { hasPermission } from '@/utils/permissions';

/**
 * ØµÙ„Ø§Ø­ÙŠØ§Øª Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø´ØªØ±ÙŠØ§Øª
 */
export const PURCHASING_PERMISSIONS = {
  // Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„ÙÙˆØ§ØªÙŠØ±
  CREATE_INVOICE: 'purchasing:invoices:create',
  VIEW_INVOICES: 'purchasing:invoices:view',
  EDIT_INVOICE: 'purchasing:invoices:edit',
  DELETE_INVOICE: 'purchasing:invoices:delete',
  APPROVE_INVOICE: 'purchasing:invoices:approve',
  SEND_TO_WAREHOUSE: 'purchasing:invoices:send_to_warehouse',
  SEND_TO_PRICING: 'purchasing:invoices:send_to_pricing',
  
  // Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…ÙˆØ±Ø¯ÙŠÙ†
  MANAGE_SUPPLIERS: 'purchasing:suppliers:manage',
} as const;

/**
 * ØµÙ„Ø§Ø­ÙŠØ§Øª Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø®Ø§Ø²Ù†
 */
export const WAREHOUSE_PERMISSIONS = {
  // Ø£ÙˆØ§Ù…Ø± Ø§Ù„Ø¥Ø³Ù†Ø§Ø¯
  VIEW_ASSIGNMENTS: 'warehouse:assignments:view',
  RECEIVE_ASSIGNMENT: 'warehouse:assignments:receive',
  UPDATE_ASSIGNMENT: 'warehouse:assignments:update',
  
  // Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø®Ø²ÙˆÙ†
  VIEW_INVENTORY: 'warehouse:inventory:view',
  MANAGE_INVENTORY: 'warehouse:inventory:manage',
} as const;

// Export for backward compatibility
export { WAREHOUSE_PERMISSIONS as WAREHOUSE_ASSIGNMENT_PERMISSIONS };

/**
 * ØµÙ„Ø§Ø­ÙŠØ§Øª Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„ØªØ³Ø¹ÙŠØ±
 */
export const PRICING_PERMISSIONS = {
  // Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ø£Ø³Ø¹Ø§Ø±
  VIEW_PRICING: 'pricing:view',
  SET_PRICING: 'pricing:set',
  APPROVE_PRICING: 'pricing:approve',
  VIEW_COST_PRICE: 'pricing:view_cost', // ØµÙ„Ø§Ø­ÙŠØ© Ø®Ø§ØµØ© Ù„Ø±Ø¤ÙŠØ© Ø³Ø¹Ø± Ø§Ù„ØªÙƒÙ„ÙØ©
} as const;

/**
 * Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµÙ„Ø§Ø­ÙŠØ© Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø´ØªØ±ÙŠØ§Øª
 */
export async function checkPurchasingPermission(
  userId: string | null | undefined,
  permission: keyof typeof PURCHASING_PERMISSIONS
): Promise<boolean> {
  if (!userId) return false;
  return await hasPermission(userId, PURCHASING_PERMISSIONS[permission]);
}

/**
 * Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµÙ„Ø§Ø­ÙŠØ© Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø®Ø§Ø²Ù†
 */
export async function checkWarehousePermission(
  userId: string | null | undefined,
  permission: keyof typeof WAREHOUSE_PERMISSIONS
): Promise<boolean> {
  if (!userId) return false;
  return await hasPermission(userId, WAREHOUSE_PERMISSIONS[permission]);
}

/**
 * Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµÙ„Ø§Ø­ÙŠØ© Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„ØªØ³Ø¹ÙŠØ±
 */
export async function checkPricingPermission(
  userId: string | null | undefined,
  permission: keyof typeof PRICING_PERMISSIONS
): Promise<boolean> {
  if (!userId) return false;
  return await hasPermission(userId, PRICING_PERMISSIONS[permission]);
}


