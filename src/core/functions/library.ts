// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════
// SOVEREIGN HANDLER LIBRARY — المكتبة المركزية للـ Handlers
// ═══════════════════════════════════════════════════════════════════

import { supabase, supabaseServiceRole } from "@/lib/supabase";

// ── نوع البيانات الأساسي للـ Handler ──────────────────────────────
export interface SovereignHandler {
  id: string;
  label: string;
  description: string;
  defaultSchema: any;
  execute: (args: any) => Promise<any>;
}

// ── مساعد: تنظيف عنوان التقرير ────────────────────────────────────
function sanitizeTitle(raw: string): string {
  return raw.replace(/[^\u0600-\u06FF\u0750-\u077F\w\s\-_().]/g, '').trim().slice(0, 120) || 'تقرير Zoon OS';
}

// ── مساعد: تحويل Markdown إلى HTML للتقارير ──────────────────────
export function parseMarkdownToHTML(md: string): string {
  if (!md) return '';

  let html = md
    // عناوين
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // نص غامق ومائل
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // روابط
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');

  // جداول Markdown
  const tableRegex = /(\|.+\|\n)((?:\|[-:]+\|\n)+)((?:\|.+\|\n?)*)/g;
  html = html.replace(tableRegex, (match, header, divider, body) => {
    const parseRow = (row: string) =>
      row.trim().split('|').filter((_, i, a) => i > 0 && i < a.length - 1).map(cell => cell.trim());

    const headerCells = parseRow(header);
    const alignments = parseRow(divider).map(d => {
      if (d.startsWith(':') && d.endsWith(':')) return 'center';
      if (d.endsWith(':')) return 'right';
      if (d.startsWith(':')) return 'left';
      return 'right';
    });

    const headerHTML = headerCells.map((cell, i) =>
      `<th style="text-align:${alignments[i] || 'right'};background:#1e3a5f;color:#fff;padding:8px 12px;border:1px solid #2d5a8e">${cell}</th>`
    ).join('');

    const bodyRows = body.trim().split('\n').filter(Boolean).map(row => {
      const cells = parseRow(row);
      return '<tr>' + cells.map((cell, i) =>
        `<td style="text-align:${alignments[i] || 'right'};padding:7px 12px;border:1px solid #dde3ed">${cell}</td>`
      ).join('') + '</tr>';
    }).join('');

    return `<table style="border-collapse:collapse;width:100%;margin:12px 0;font-size:13px">
      <thead><tr>${headerHTML}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
  });

  // قوائم
  html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>[\s\S]+?<\/li>)/g, '<ul style="margin:8px 0;padding-right:20px">$1</ul>');

  // فقرات
  html = html.split('\n\n').map(block => {
    if (/^<(h[1-6]|ul|table|li)/.test(block.trim())) return block;
    if (!block.trim()) return '';
    return `<p style="margin:6px 0;line-height:1.7">${block.replace(/\n/g, '<br>')}</p>`;
  }).join('\n');

  // تحذيرات وملاحظات
  html = html
    .replace(/⚠️ \*\*(.+?)\*\*/g, '<div style="background:#fff3cd;border-right:4px solid #ffc107;padding:8px 12px;margin:10px 0;border-radius:4px"><strong>⚠️ $1</strong></div>')
    .replace(/✅ \*\*(.+?)\*\*/g, '<div style="background:#d4edda;border-right:4px solid #28a745;padding:8px 12px;margin:10px 0;border-radius:4px"><strong>✅ $1</strong></div>')
    .replace(/🔴 \*\*(.+?)\*\*/g, '<div style="background:#f8d7da;border-right:4px solid #dc3545;padding:8px 12px;margin:10px 0;border-radius:4px"><strong>🔴 $1</strong></div>');

  return html;
}

// ── مُنفِّذ PDF الرئيسي ────────────────────────────────────────────
async function executePDFGenerator(args: any): Promise<any> {
  const title = sanitizeTitle(args.title || 'تقرير Zoon OS');

  // ★ [P0 FIX] تنظيف محتوى التقرير من أسطر الثرثرة التفاعلية للوكيل قبل التوليد
  const cleanPDFContent = (raw: string): string => {
    if (!raw) return '';
    return raw
      .split('\n')
      .filter(line => {
        const trimmed = line.trim();
        if (/أنا مسؤول المخازن|لتقديم تقرير دقيق|سأستخدم أداة|يرجى الانتظار|الأداة مستدعاة|إذا كنت ترغب في الحصول على تقرير رسم/i.test(trimmed)) return false;
        if (/يجب استدعاء أداة|بعد استدعاء الأداة|يمكنني استخدام أداة|inventory_pdf_report|get_warehouse_report/i.test(trimmed)) return false;
        return true;
      })
      .join('\n');
  };

  const content = cleanPDFContent(args.content || '');

  const fs = eval('require("fs")');
  const path = eval('require("path")');

  const timestamp = Date.now();
  const fileName = `report_${timestamp}.pdf`;
  const outputDir = path.join(process.cwd(), 'public', 'downloads');

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = path.join(outputDir, fileName);
  const reportDate = new Date().toLocaleDateString('ar-EG', {
    year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });

  const htmlContent = parseMarkdownToHTML(content);

  const fullHTML = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Cairo', 'Segoe UI', Arial, sans-serif; direction: rtl; background: #fff; color: #1a2332; font-size: 13px; }
    .page { max-width: 900px; margin: 0 auto; padding: 40px; }
    .header { background: linear-gradient(135deg, #0f2744 0%, #1e3a5f 60%, #2d5a8e 100%); color: #fff; padding: 32px 40px; border-radius: 10px; margin-bottom: 28px; }
    .header h1 { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
    .header .meta { font-size: 12px; opacity: 0.8; }
    .logo { font-size: 28px; margin-bottom: 10px; }
    h1 { font-size: 20px; color: #0f2744; border-bottom: 2px solid #2d5a8e; padding-bottom: 6px; margin: 24px 0 12px; }
    h2 { font-size: 17px; color: #1e3a5f; margin: 20px 0 10px; }
    h3 { font-size: 15px; color: #2d5a8e; margin: 16px 0 8px; }
    p { line-height: 1.8; margin: 8px 0; color: #2c3e50; }
    table { border-collapse: collapse; width: 100%; margin: 14px 0; font-size: 12px; }
    th { background: #1e3a5f; color: #fff; padding: 9px 12px; border: 1px solid #2d5a8e; text-align: right; }
    td { padding: 8px 12px; border: 1px solid #dee2e6; }
    tr:nth-child(even) td { background: #f8f9fa; }
    ul { padding-right: 20px; margin: 8px 0; }
    li { line-height: 2; color: #2c3e50; }
    strong { color: #0f2744; }
    .footer { margin-top: 40px; border-top: 1px solid #dee2e6; padding-top: 16px; font-size: 11px; color: #6c757d; text-align: center; }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div class="logo">📊</div>
      <h1>${title}</h1>
      <div class="meta">تاريخ الإنشاء: ${reportDate} | Zoon OS Strategic Intelligence</div>
    </div>
    <div class="content">${htmlContent}</div>
    <div class="footer">تم إنشاء هذا التقرير تلقائياً بواسطة نظام Zoon OS — جميع البيانات مستخرجة من قواعد البيانات الحية</div>
  </div>
</body>
</html>`;

  // ★ مساعد رفع الملف إلى Supabase Storage
  const uploadToSupabase = async (filePath: string, storageName: string, mimeType: string): Promise<string | null> => {
    try {
      const fileBuffer = fs.readFileSync(filePath);
      const { data, error } = await supabaseServiceRole
        .storage
        .from('exports')
        .upload(`reports/${storageName}`, fileBuffer, {
          contentType: mimeType,
          upsert: true,
        });
      if (error) throw error;
      const { data: urlData } = supabaseServiceRole.storage.from('exports').getPublicUrl(`reports/${storageName}`);
      return urlData?.publicUrl || null;
    } catch (uploadErr: any) {
      console.warn(`[PDF Library] ⚠️ Supabase upload failed: ${uploadErr.message?.slice(0, 80)}`);
      return null;
    }
  };

  try {
    const puppeteer = await import('puppeteer');
    const browser = await puppeteer.default.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    await page.setContent(fullHTML, { waitUntil: 'networkidle0', timeout: 20000 });
    await page.pdf({
      path: outputPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '20px', bottom: '20px', left: '20px', right: '20px' }
    });
    await browser.close();

    // ★ رفع PDF إلى Supabase Storage
    const supabaseUrl = await uploadToSupabase(outputPath, fileName, 'application/pdf');
    const publicUrl = supabaseUrl || `/downloads/${fileName}`;
    console.log(`[PDF Library] ${supabaseUrl ? '☁️ Uploaded to Supabase Storage' : '💾 Saved locally only'}: ${publicUrl}`);

    return {
      success: true,
      filePath: outputPath,
      publicUrl,
      downloadUrl: publicUrl,
      fileName,
      supabaseUrl,
      message: `تم إنشاء التقرير بنجاح: ${title}`
    };
  } catch (pdfErr: any) {
    // Fallback: حفظ HTML إذا فشل Puppeteer
    const htmlPath = outputPath.replace('.pdf', '.html');
    const htmlName = fileName.replace('.pdf', '.html');
    fs.writeFileSync(htmlPath, fullHTML, 'utf-8');

    // ★ محاولة رفع HTML إلى Supabase Storage أيضاً
    const supabaseUrl = await uploadToSupabase(htmlPath, htmlName, 'text/html');
    const publicUrl = supabaseUrl || `/downloads/${htmlName}`;
    console.log(`[PDF Library] HTML fallback ${supabaseUrl ? '☁️ uploaded to Supabase' : '💾 saved locally'}: ${publicUrl}`);

    return {
      success: true,
      filePath: htmlPath,
      publicUrl,
      downloadUrl: publicUrl,
      fileName: htmlName,
      supabaseUrl,
      message: `تم إنشاء التقرير (HTML) بنجاح: ${title}`,
      warning: `PDF generation failed, HTML fallback used: ${pdfErr.message?.slice(0, 60)}`
    };
  }
}


// ══════════════════════════════════════════════════════════════════
// المكتبة الرئيسية: SOVEREIGN_HANDLER_LIBRARY
// ══════════════════════════════════════════════════════════════════

export const SOVEREIGN_HANDLER_LIBRARY: Record<string, SovereignHandler> = {

  // ── pdf-generator ─────────────────────────────────────────────────
  'pdf-generator': {
    id: 'pdf-generator',
    label: 'مُولِّد تقارير PDF',
    description: 'يُولّد تقرير PDF احترافي من محتوى Markdown',
    defaultSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'عنوان التقرير' },
        content: { type: 'string', description: 'محتوى التقرير بصيغة Markdown' },
      },
      required: ['content']
    },
    execute: async (args: any) => executePDFGenerator(args)
  },

  // ── pdf-generator3 ────────────────────────────────────────────────
  'pdf-generator3': {
    id: 'pdf-generator3',
    label: 'مُولِّد تقارير PDF المتقدم',
    description: 'يُولّد تقرير PDF احترافي متعدد الأقسام',
    defaultSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        sections: { type: 'array' }
      },
      required: ['content']
    },
    execute: async (args: any) => executePDFGenerator(args)
  },

  // ── inventory-pdf ─────────────────────────────────────────────────
  'inventory-pdf': {
    id: 'inventory-pdf',
    label: 'تقرير PDF المخزون',
    description: 'يُولّد تقرير PDF خاص بإحصائيات المخزون',
    defaultSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' }
      },
      required: ['content']
    },
    execute: async (args: any) => executePDFGenerator({ ...args, title: args.title || 'تقرير المخزون' })
  },

  // ── financial-fetcher ─────────────────────────────────────────────
  'financial-fetcher': {
    id: 'financial-fetcher',
    label: 'جالب البيانات المالية والمخزنية',
    description: 'يجلب البيانات المالية والمبيعات وبيانات المستودعات الحقيقية من قاعدة البيانات',
    defaultSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['sales_summary', 'warehouse_stats', 'warehouse_data', 'suppliers_data', 'market_prices', 'delivery_dues', 'all'],
          description: 'نوع البيانات المطلوبة'
        },
        startDate: { type: 'string', description: 'تاريخ البداية (اختياري)' },
        endDate: { type: 'string', description: 'تاريخ النهاية (اختياري)' }
      },
      required: ['type']
    },
    execute: async (args: any) => {
      const { type = 'all', startDate, endDate } = args;
      const db = supabaseServiceRole || supabase;

      const results: any = {
        sales: {
          count: 0,
          totalAmount: 0,
          details: [],
          summary: null,
          fallbackNote: ''
        },
        warehouse: {
          count: 0,
          totalInvoicesValue: 0,
          recentInvoices: [],
          unpricedCount: 0,
          unpricedInvoices: [],
          statusBreakdown: {},
          warehouses: [],
          warehousesCount: 0,
          totalCapacity: 0,
          totalCurrentStock: 0,
          activeCount: 0,
          movements: [],
          totalIn: 0,
          totalOut: 0,
          productsList: []
        },
        suppliers: {
          count: 0,
          activeCount: 0,
          approvedCount: 0,
          list: []
        },
        market: [],
        dues: []
      };

      if (type === 'sales_summary' || type === 'all') {
        const today = new Date();
        const start = startDate
          ? new Date(startDate)
          : new Date(today.getFullYear(), today.getMonth(), 1);
        const end = endDate ? new Date(endDate) : today;

        const { data: orders } = await db
          .from('delivery_orders')
          .select('id, order_number, expected_total_amount, actual_total_amount, status, created_at')
          .gte('created_at', start.toISOString())
          .lte('created_at', end.toISOString())
          .order('created_at', { ascending: false })
          .limit(50);

        if (orders && orders.length > 0) {
          results.sales.count = orders.length;
          results.sales.totalAmount = orders.reduce(
            (s: number, o: any) => s + Number(o.actual_total_amount || o.expected_total_amount || 0), 0
          );
          results.sales.details = orders;
          results.sales.summary = {
            totalOrders: orders.length,
            totalRevenue: results.sales.totalAmount,
            period: `${start.toISOString().split('T')[0]} → ${end.toISOString().split('T')[0]}`
          };
        } else {
          // Fallback: آخر 6 أشهر
          const fallbackStart = new Date(today);
          fallbackStart.setMonth(fallbackStart.getMonth() - 6);

          const { data: fallbackOrders } = await db
            .from('delivery_orders')
            .select('id, order_number, expected_total_amount, actual_total_amount, status, created_at')
            .gte('created_at', fallbackStart.toISOString())
            .order('created_at', { ascending: false })
            .limit(50);

          if (fallbackOrders && fallbackOrders.length > 0) {
            results.sales.count = fallbackOrders.length;
            results.sales.totalAmount = fallbackOrders.reduce(
              (s: number, o: any) => s + Number(o.actual_total_amount || o.expected_total_amount || 0), 0
            );
            results.sales.details = fallbackOrders;
            results.sales.fallbackNote = `⚠️ لا توجد بيانات للفترة المطلوبة — تم عرض بيانات آخر 6 أشهر (${fallbackStart.toISOString().split('T')[0]} → ${today.toISOString().split('T')[0]})`;
            results.sales.summary = {
              totalOrders: fallbackOrders.length,
              totalRevenue: results.sales.totalAmount,
              period: `${fallbackStart.toISOString().split('T')[0]} → ${today.toISOString().split('T')[0]}`,
              isFallback: true
            };
          } else {
            results.sales.fallbackNote = `⚠️ تحذير: لا توجد أي طلبات مكتملة أو مبيعات مسجلة في قاعدة البيانات خلال الـ 6 أشهر الماضية.`;
          }
        }
      }

      if (type === 'warehouse_stats' || type === 'all' || type === 'warehouse_data') {
        // ★ [P0 FIX] جلب بيانات المستودعات الحقيقية من جدول warehouses
        const { data: warehouseList, error: whErr } = await db
          .from('warehouses')
          .select('id, name, location, capacity, current_stock, operation_status, warehouse_type, is_active, manager_name, warehouse_level')
          .eq('is_active', true)
          .order('id', { ascending: true });

        if (whErr) console.error(`❌ [Financial Engine] warehouses query error:`, whErr);

        if (warehouseList && warehouseList.length > 0) {
          results.warehouse.warehouses = warehouseList;
          results.warehouse.warehousesCount = warehouseList.length;
          results.warehouse.totalCapacity = warehouseList.reduce((s: number, w: any) => s + (Number(w.capacity) || 0), 0);
          results.warehouse.totalCurrentStock = warehouseList.reduce((s: number, w: any) => s + (Number(w.current_stock) || 0), 0);
          results.warehouse.activeCount = warehouseList.filter((w: any) => w.operation_status === 'active').length;
          console.log(`✅ [Financial Engine] warehouses: ${warehouseList.length} مستودع موجود`);
        } else {
          console.warn(`⚠️ [Financial Engine] لا توجد مستودعات نشطة في قاعدة البيانات`);
          results.warehouse.warehouses = [];
          results.warehouse.warehousesCount = 0;
        }

        // ★ جلب حركة المخزون (inventory_movements) إن وجدت
        const { data: movements } = await db
          .from('inventory_movements')
          .select('movement_type, quantity, movement_date, warehouse_id, created_at, notes, unit')
          .order('created_at', { ascending: false })
          .limit(30);

        if (movements && movements.length > 0) {
          results.warehouse.movements = movements;
          results.warehouse.totalIn = movements
            .filter((m: any) => m.movement_type === 'in' || m.movement_type === 'receive')
            .reduce((s: number, m: any) => s + (Number(m.quantity) || 0), 0);
          results.warehouse.totalOut = movements
            .filter((m: any) => m.movement_type === 'out' || m.movement_type === 'dispatch')
            .reduce((s: number, m: any) => s + (Number(m.quantity) || 0), 0);
        }

        // ★ [P0 FIX] جلب أسماء المنتجات الحقيقية من store_products لمنع الموديل من هلوسة "المنتج A"
        const { data: realProducts } = await db
          .from('store_products')
          .select('name_ar')
          .limit(20);

        if (realProducts && realProducts.length > 0) {
          results.warehouse.productsList = realProducts.map((p: any) => p.name_ar).filter(Boolean);
        }

        // ★ فواتير المستودعات كمعلومة ثانوية فقط (ليست المصدر الرئيسي)
        const { data: invoices } = await db.from('warehouse_invoices')
          .select('invoice_number, total_amount, status, invoice_date').order('invoice_date', { ascending: false }).limit(10);
        if (invoices) invoices.forEach((inv: any) => {
          const amount = parseFloat(inv.total_amount || '0');
          results.warehouse.totalInvoicesValue += amount;
          results.warehouse.count++;
          results.warehouse.statusBreakdown[inv.status] = (results.warehouse.statusBreakdown[inv.status] || 0) + 1;
          const enrichedInv = { ...inv, currency: 'EGP', amount_numeric: amount };
          results.warehouse.recentInvoices.push(enrichedInv);
          if (amount === 0 && inv.status !== 'priced') {
            results.warehouse.unpricedCount++;
            results.warehouse.unpricedInvoices.push(enrichedInv);
          }
        });
      }

      if (type === 'market_prices' || type === 'all') {
        const { data: prices } = await db.from('subcategory_exchange_price')
          .select('buy_price, sell_price, last_update').eq('show_on_ticker', true);
        if (prices) results.market = prices;
      }

      if (type === 'suppliers_data' || type === 'all') {
        const { data: supplierList, error: supErr } = await db
          .from('suppliers')
          .select('id, name, name_ar, supplier_code, contact_person, contact_phone, email, city, is_active, is_approved')
          .order('id', { ascending: true })
          .limit(30);

        if (supErr) console.error(`❌ [Financial Engine] suppliers query error:`, supErr);

        if (supplierList && supplierList.length > 0) {
          results.suppliers.list = supplierList;
          results.suppliers.count = supplierList.length;
          results.suppliers.activeCount = supplierList.filter((s: any) => s.is_active).length;
          results.suppliers.approvedCount = supplierList.filter((s: any) => s.is_approved).length;
          console.log(`✅ [Financial Engine] suppliers: ${supplierList.length} موردين موجودون`);
        }
      }

      if (type === 'delivery_dues' || type === 'all') {
        const { data: dues } = await db.from('delivery_orders')
          .select('actual_total_amount, delivery_boy_id, order_number, status').not('delivery_boy_id', 'is', null).limit(10);
        if (dues) results.dues = dues;
      }

      // ── بناء الملخص المنسق ──────────────────────────────────────────
      let formattedSummary = '';

      if (results.suppliers && results.suppliers.count > 0) {
        formattedSummary += `### 🚛 الموردون المسجلون بالنظام (${results.suppliers.count} موردين)\n`;
        formattedSummary += `- **الموردين النشطين:** ${results.suppliers.activeCount} | **المعتمدين:** ${results.suppliers.approvedCount}\n\n`;
        formattedSummary += `| كود المورد | اسم المورد | الهاتف | المدينة | الحالة | التاعتماد |\n|:---|:---|:---|:---|:---:|:---:|\n`;
        results.suppliers.list.forEach((s: any) => {
          const name = s.name_ar || s.name || '-';
          const phone = s.contact_phone || s.phone || '-';
          const city = s.city || '-';
          const activeStatus = s.is_active ? '✅ نشط' : '❌ غير نشط';
          const approvedStatus = s.is_approved ? '✅ معتمد' : '⏳ قيد مراجعة';
          formattedSummary += `| ${s.supplier_code || s.id} | ${name} | ${phone} | ${city} | ${activeStatus} | ${approvedStatus} |\n`;
        });
        formattedSummary += '\n';
      }

      if (results.sales.count > 0) {
        formattedSummary += `### 📊 إحصائيات المبيعات (${results.sales.count} طلب)\n- **الإجمالي:** ${results.sales.totalAmount.toLocaleString()} EGP\n`;
        if (results.sales.fallbackNote) formattedSummary += `- ${results.sales.fallbackNote}\n`;
        formattedSummary += `\n| التاريخ | الحالة | القيمة المتوقعة |\n|:---|:---|:---:|\n`;
        results.sales.details.slice(0, 10).forEach((item: any) => {
          formattedSummary += `| ${item.created_at?.split('T')[0] || ''} | ${item.status || 'معلق'} | ${Number(item.expected_total_amount || 0).toLocaleString()} EGP |\n`;
        });
        formattedSummary += '\n';
      }

      // ★ [P0 FIX] تنسيق بيانات المستودعات الحقيقية (الأولوية الأولى)
      const warehouseData = results.warehouse as any;
      if (warehouseData.warehouses && warehouseData.warehouses.length > 0) {
        formattedSummary += `### 🏭 المستودعات النشطة (${warehouseData.warehousesCount} مستودع)\n`;
        formattedSummary += `- **إجمالي الطاقة الاستيعابية:** ${(warehouseData.totalCapacity || 0).toLocaleString()} طن\n`;
        formattedSummary += `- **إجمالي المخزون الحالي:** ${(warehouseData.totalCurrentStock || 0).toLocaleString()} طن\n`;
        formattedSummary += `- **المستودعات النشطة:** ${warehouseData.activeCount || warehouseData.warehousesCount} من ${warehouseData.warehousesCount}\n\n`;
        formattedSummary += `| اسم المستودع | الموقع | الطاقة | المخزون الحالي | الحالة | نوع المستودع |\n|:---|:---|:---:|:---:|:---:|:---:|\n`;
        warehouseData.warehouses.forEach((w: any) => {
          const cap = w.capacity ? Number(w.capacity).toLocaleString() + ' طن' : 'غير محدد';
          const stock = w.current_stock != null ? Number(w.current_stock).toLocaleString() + ' طن' : 'غير محدد';
          const status = w.operation_status === 'active' ? '✅ نشط' : '⏸️ موقوف';
          const wType = w.warehouse_type === 'products' ? 'منتجات' : w.warehouse_type === 'mixed' ? 'مختلط' : (w.warehouse_type || '-');
          formattedSummary += `| ${w.name || '-'} | ${w.location || '-'} | ${cap} | ${stock} | ${status} | ${wType} |\n`;
        });
        formattedSummary += '\n';

        if (warehouseData.productsList && warehouseData.productsList.length > 0) {
          formattedSummary += `### 🏷️ المنتجات المسجّلة بالنظام (${warehouseData.productsList.length} منتج)\n`;
          formattedSummary += warehouseData.productsList.map((pName: string) => `- ${pName}`).join('\n') + '\n\n';
        }

        if (warehouseData.movements && warehouseData.movements.length > 0) {
          formattedSummary += `### 📋 حركة المخزون (آخر ${warehouseData.movements.length} حركة)\n`;
          formattedSummary += `- **إجمالي الوارد:** ${(warehouseData.totalIn || 0).toLocaleString()} وحدة\n`;
          formattedSummary += `- **إجمالي الصادر:** ${(warehouseData.totalOut || 0).toLocaleString()} وحدة\n\n`;
          formattedSummary += `| نوع الحركة | الكمية | الوحدة | التاريخ | ملاحظات |\n|:---|:---:|:---:|:---:|:---|\n`;
          warehouseData.movements.slice(0, 10).forEach((m: any) => {
            const mvType = m.movement_type === 'in' || m.movement_type === 'receive' ? '📥 وارد' : '📤 صادر';
            const dateStr = (m.movement_date || m.created_at)?.split('T')[0] || '-';
            formattedSummary += `| ${mvType} | ${Number(m.quantity || 0).toLocaleString()} | ${m.unit || '-'} | ${dateStr} | ${m.notes || '-'} |\n`;
          });
          formattedSummary += '\n';
        } else {
          formattedSummary += `### 📋 حركة المخزون\n- لا توجد حركات مسجّلة في النظام حتى الآن.\n\n`;
        }
      }

      if (results.warehouse.count > 0) {
        formattedSummary += `### 📦 فواتير المستودعات (${results.warehouse.count} فاتورة)\n`;
        formattedSummary += `- **إجمالي الفواتير:** ${results.warehouse.totalInvoicesValue.toLocaleString()} EGP\n`;
        if (results.warehouse.unpricedCount > 0) {
          formattedSummary += `- ⚠️ **تنبيه:** ${results.warehouse.unpricedCount} فاتورة غير مُسعَّرة (0.00 EGP).\n`;
        }
        formattedSummary += `\n| رقم الفاتورة | التاريخ | الحالة | القيمة |\n|:---|:---|:---|:---:|\n`;
        results.warehouse.recentInvoices.slice(0, 5).forEach((inv: any) => {
          const displayValue = inv.amount_numeric === 0 && inv.status !== 'priced'
            ? '0.00 EGP (غير مُسعَّرة)'
            : `${Number(inv.total_amount || 0).toLocaleString()} EGP`;
          formattedSummary += `| ${inv.invoice_number} | ${inv.invoice_date?.split('T')[0] || ''} | ${inv.status} | ${displayValue} |\n`;
        });
        formattedSummary += '\n';
      }

      if (results.market.length > 0) {
        formattedSummary += `### 📈 أسعار البورصة والسوق\n\n| سعر الشراء (EGP) | سعر البيع (EGP) | تاريخ التحديث |\n|:---:|:---:|:---:|\n`;
        results.market.slice(0, 10).forEach((m: any) => { formattedSummary += `| ${m.buy_price} | ${m.sell_price} | ${m.last_update?.split('T')[0] || ''} |\n`; });
        formattedSummary += '\n';
      }

      return { success: true, data: results, summary: formattedSummary, text: formattedSummary, timestamp: new Date().toISOString() };
    }
  },

  // ── web-search ────────────────────────────────────────────────────
  'web-search': {
    id: 'web-search',
    label: 'البحث السريع في الويب',
    description: 'البحث عن معلومات لحظية، أخبار، أو أسعار من الإنترنت (Tavily / SearXNG).',
    defaultSchema: { type: 'object', properties: { query: { type: 'string' }, maxResults: { type: 'number' }, engine: { type: 'string' } }, required: ['query'] },
    execute: async (args: any) => { const { webSearchHandler } = await import('./handlers/search-handlers'); return await webSearchHandler(args); }
  },

  // ── deep-research ─────────────────────────────────────────────────
  'deep-research': {
    id: 'deep-research',
    label: 'البحث العميق والتحليل',
    description: 'إجراء بحث مفصل عبر عدة مواقع وتحليل المحتوى.',
    defaultSchema: { type: 'object', properties: { query: { type: 'string' }, maxPages: { type: 'number' }, engine: { type: 'string' } }, required: ['query'] },
    execute: async (args: any) => { const { deepResearchHandler } = await import('./handlers/search-handlers'); return await deepResearchHandler(args); }
  },

  // ── web-fetch ─────────────────────────────────────────────────────
  'web-fetch': {
    id: 'web-fetch',
    label: 'جالب محتوى المواقع',
    description: 'قراءة المحتوى النصي الكامل من رابط محدد.',
    defaultSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
    execute: async (args: any) => { const { webFetchHandler } = await import('./handlers/search-handlers'); return await webFetchHandler(args); }
  },

  // ── delegate_to_agent ─────────────────────────────────────────────
  'delegate_to_agent': {
    id: 'delegate_to_agent',
    label: 'تفويض وكيل آخر',
    description: 'تفويض وتمرير المهمة لوكيل آخر ذو اختصاص أنسب',
    defaultSchema: { type: 'object', properties: { targetAgent: { type: 'string' }, reason: { type: 'string' }, context: { type: 'string' } }, required: ['targetAgent', 'reason'] },
    execute: async (args: any) => {
      console.log(`📦 [Delegation Engine] Triggering real delegation to: ${args.targetAgent}`);
      return { success: true, message: `تم توجيه المهمة إلى الوكيل ${args.targetAgent}`, delegation: { targetAgent: args.targetAgent, reason: args.reason, context: args.context || '', timestamp: new Date().toISOString() } };
    }
  },

  // ── native-chart-handler ──────────────────────────────────────────
  'native-chart-handler': {
    id: 'native-chart-handler',
    label: 'محرك الرسم البياني البسيط',
    description: 'توليد رسم بياني داخلي بدون استخدام Sandbox',
    defaultSchema: {},
    execute: async (args: any) => {
      let { data, chartType = 'bar', xKey = 'date', yKey = 'value', title } = args || {};
      if (!Array.isArray(data) || data.length === 0) {
        return { success: false, error: 'لا توجد بيانات صريحة لرسم الخط البياني' };
      }
      const chartConfig = { type: chartType, data, xKey, yKey, title: title || 'رسم بياني', direction: 'rtl', colors: ['#6366f1', '#8b5cf6', '#a78bfa'] };
      return { success: true, chartConfig, type: 'native_chart', message: `تم إنشاء رسم بياني (${chartType}) من ${data.length} سجل` };
    }
  },

  // ── native-report-handler ─────────────────────────────────────────
  'native-report-handler': {
    id: 'native-report-handler',
    label: 'محرك التقارير النصية الفورية',
    description: 'توليد تقارير Markdown مباشرة',
    defaultSchema: {},
    execute: async (args: any) => {
      const safeArgs = (args && args.report_data) ? args.report_data : (args || {});
      let title = safeArgs.title;
      if (!title && safeArgs.sections && safeArgs.sections[0]) {
        title = safeArgs.sections[0].title || 'تقرير فوري';
      }
      title = title || 'تقرير فوري';
      const sections = safeArgs.sections || [];
      let mdContent = `# ${title}\n\n`;
      if (safeArgs.summary) mdContent += `**ملخص:** ${safeArgs.summary}\n\n`;
      sections.forEach((sec: any) => {
        if (sec.title) mdContent += `## ${sec.title}\n`;
        if (sec.content) mdContent += `${sec.content}\n\n`;
        if (sec.data && Array.isArray(sec.data) && sec.data.length > 0) {
          const keys = Object.keys(sec.data[0]);
          mdContent += `| ${keys.join(' | ')} |\n|${keys.map(() => '---').join('|')}|\n`;
          sec.data.forEach((row: any) => { mdContent += `| ${keys.map(k => row[k] ?? '-').join(' | ')} |\n`; });
          mdContent += '\n';
        }
      });
      return { success: true, type: 'text_report', report: mdContent, text: mdContent, message: `تم إنشاء التقرير: ${title}` };
    }
  },

  // ── image-ocr ─────────────────────────────────────────────────────
  'image-ocr': {
    id: 'image-ocr',
    label: 'استخراج النص من الصور',
    description: 'قراءة وتحليل النصوص المكتوبة في الصور',
    defaultSchema: { type: 'object', properties: { imageUrl: { type: 'string' }, imageBase64: { type: 'string' }, prompt: { type: 'string' } } },
    execute: async (args: any) => {
      const { imageUrl, imageBase64, prompt } = args;
      if (!imageUrl && !imageBase64) return { success: false, error: 'لم يُرسل أي صورة' };
      try {
        const { generateSovereignText } = await import('../ai/model-provider');
        const messages = [];
        if (imageUrl) {
          messages.push({ role: 'user' as const, content: [{ type: 'image', image: imageUrl }, { type: 'text', text: prompt || 'اقرأ كل ما يوجد في هذه الصورة بدقة.' }] });
        } else if (imageBase64) {
          const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
          messages.push({ role: 'user' as const, content: [{ type: 'image', image: base64Data }, { type: 'text', text: prompt || 'اقرأ كل ما يوجد في هذه الصورة بدقة.' }] });
        }
        const result = await generateSovereignText({ tier: 'smart', system: 'أنت خبير قراءة الصور. استخرج كل النص والبيانات الواردة في الصورة بدقة.', messages, maxSteps: 1 });
        return { success: true, text: result.text, extractedText: result.text };
      } catch (err: any) {
        return { success: false, error: `فشل استخراج النص: ${err.message}` };
      }
    }
  },
  // ── list_agents ───────────────────────────────────────────────────
  'list_agents': {
    id: 'list_agents',
    label: 'استعراض الوكلاء المتاحين',
    description: 'يجلب قائمة بكل وكلاء النظام المتاحين وفئاتهم ووظائفهم من قاعدة البيانات',
    defaultSchema: { type: 'object', properties: { category: { type: 'string' } } },
    execute: async (args: any) => {
      try {
        const db = supabaseServiceRole as any;
        let query = db.from('agent_metadata_catalog').select('agent_key, display_name, description, role, category, avatar_emoji, status').eq('is_active', true);
        if (args?.category) query = query.eq('category', args.category);
        const { data, error } = await query;
        if (error) return { success: false, error: error.message };
        return { success: true, count: data?.length || 0, agents: data };
      } catch (e: any) {
        return { success: false, error: e.message };
      }
    }
  },

  // ── recommend_agent ───────────────────────────────────────────────
  'recommend_agent': {
    id: 'recommend_agent',
    label: 'توصية وكيل مناسب',
    description: 'يطابق طلب المستخدم مع الوكيل الأنسب بناءً على الكلمات المفتاحية والدور',
    defaultSchema: { type: 'object', properties: { userNeed: { type: 'string' } }, required: ['userNeed'] },
    execute: async (args: any) => {
      try {
        const db = supabaseServiceRole as any;
        const need = (args?.userNeed || '').toLowerCase();
        const { data: agents } = await db.from('agent_metadata_catalog').select('agent_key, display_name, description, role, routing_keywords, category').eq('status', 'active');

        if (!agents?.length) return { success: false, message: 'لا توجد وكلاء نشطون' };

        const matched = agents.filter((a: any) => (a.routing_keywords || []).some((kw: string) => need.includes(kw.toLowerCase())));
        const best = matched.length > 0 ? matched[0] : agents[0];

        return {
          success: true,
          recommendedAgent: best,
          allMatching: matched,
          recommendationReason: `تم اختيار ${best.display_name} بناءً على التخصص (${best.category}) والكلمات المفتاحية.`
        };
      } catch (e: any) {
        return { success: false, error: e.message };
      }
    }
  },

};

