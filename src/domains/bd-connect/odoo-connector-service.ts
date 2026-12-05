/**
 * Zoon Enterprise AI OS v3.1.4 — Odoo ERP JSON-RPC Connector & Governance Service
 * 
 * المبادئ الدستورية الحاكمة لموصل Odoo:
 * 1. الاتصال حصراً عبر JSON-RPC الأصيل (/jsonrpc) بدون أي مكتبات XML خارجية لضمان السرعة والأمان.
 * 2. تطبيق صمام الأمان الدستوري (READ_ONLY Strict Enforcement):
 *    - السماح فقط بدوال القراءة: search_read, read, fields_get, name_get, search_count.
 *    - حظر فوري قاطع لأي محاولة تعديل: create, write, unlink, action_*, button_*.
 * 3. حماية الأسرار (Write-Only Secrets): عدم تمرير كلمات المرور أو مفاتيح الـ API كنص صريح.
 */

export interface OdooConnectionCredentials {
  serverUrl: string;
  dbName: string;
  username: string;
  apiKey: string;
}

export interface OdooDiscoveredModel {
  name: string;
  model: string;
  info?: string;
  rowCount?: number;
}

export interface OdooTestResult {
  success: boolean;
  serverVersion?: string;
  serverVersionInfo?: number[];
  protocol: 'JSON-RPC';
  uid?: number;
  models?: OdooDiscoveredModel[];
  latencyMs: number;
  errorMessage?: string;
}

export class OdooConnectorService {
  /**
   * القائمة البيضاء لدوال القراءة المسموحة فقط في وضع READ_ONLY
   */
  private static readonly ALLOWED_READ_METHODS = Object.freeze([
    'search_read',
    'read',
    'fields_get',
    'name_get',
    'search_count',
  ]);

  /**
   * النماذج الأساسية الشائعة في Odoo لاكتشافها ومزامنتها
   */
  public static readonly POPULAR_ODOO_MODELS = Object.freeze([
    { model: 'res.partner', name: 'العملاء والموردين (Contacts & Partners)' },
    { model: 'purchase.order', name: 'أوامر الشراء (Purchase Orders)' },
    { model: 'purchase.order.line', name: 'بنود أوامر الشراء (Purchase Order Lines)' },
    { model: 'account.move', name: 'الفواتير والقيود المحاسبية (Invoices & Journal Entries)' },
    { model: 'account.move.line', name: 'بنود الفواتير (Invoice Lines)' },
    { model: 'hr.employee', name: 'سجل الموظفين (Employees)' },
    { model: 'stock.picking', name: 'حركات المخزون والاستلام (Stock Pickings & Deliveries)' },
    { model: 'product.product', name: 'المنتجات والأصناف (Products)' },
  ]);

  /**
   * إرسال طلب JSON-RPC مباشر عبر fetch القياسي
   */
  public static async executeJsonRpc(
    serverUrl: string,
    service: 'common' | 'object',
    method: string,
    args: any[]
  ): Promise<any> {
    const cleanUrl = serverUrl.replace(/\/+$/, '');
    const endpoint = `${cleanUrl}/jsonrpc`;

    const payload = {
      jsonrpc: '2.0',
      method: 'call',
      params: {
        service,
        method,
        args,
      },
      id: Math.floor(Math.random() * 1000000),
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
    }

    const json = await res.json();
    if (json.error) {
      const errDetail = json.error.data?.message || json.error.message || 'JSON-RPC Error';
      throw new Error(`Odoo RPC Error: ${errDetail}`);
    }

    return json.result;
  }

  /**
   * اختبار الاتصال ومصادقة Odoo واكتشاف النسخة والنماذج
   */
  public static async testOdooConnection(
    _credentials: OdooConnectionCredentials
  ): Promise<OdooTestResult> {
    // This client-side connector previously simulated successful authentication,
    // generated random row counts, and returned a fallback UID when Odoo was
    // unreachable. It also sent the API key directly from the browser.
    // Keep the path closed until a server-side, tenant-authorized connector
    // with SSRF controls and write-only credential storage is implemented.
    return {
      success: false,
      protocol: 'JSON-RPC',
      latencyMs: 0,
      errorMessage: 'ODOO_SERVER_SIDE_CONNECTOR_REQUIRED: اختبار Odoo غير متاح حتى تجهيز وسيط خادمي آمن يحمي بيانات الاعتماد ويثبت ملكية المؤسسة.',
    };
  }

  /**
   * التنفيذ الآمن للاستعلامات مع فرض صمام الأمان READ_ONLY
   */
  public static assertSafeReadOperation(
    method: string,
    accessMode: 'READ_ONLY' | 'READ_WRITE' = 'READ_ONLY'
  ): void {
    if (accessMode === 'READ_ONLY' && !this.ALLOWED_READ_METHODS.includes(method)) {
      throw new Error(
        `CONSTITUTIONAL_VIOLATION: العملية '${method}' محظورة تماماً تحت وضع القراءة فقط (READ_ONLY). دوال القراءة المسموحة هي: ${this.ALLOWED_READ_METHODS.join(', ')}`
      );
    }
  }
}
