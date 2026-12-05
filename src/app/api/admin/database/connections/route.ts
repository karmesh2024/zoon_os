import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";
import { getConnectionSecretProvider } from "@/lib/database/connection-secret-provider";
import {
  enforceProjectScoping,
  resolveAllowedTenantScopes,
} from "@/domains/developer-platform/project-ownership-governance";
import { sanitizeConnectionRecord } from "@/lib/database/resolve-server-dsn";

const SaveConnectionSchema = z.object({
  connectionId: z.string().min(2).max(100),
  connectionName: z.string().min(2).max(160),
  dbEngine: z.literal("postgresql"),
  host: z.string().max(255).optional().default(""),
  port: z.string().max(10).optional().default("5432"),
  dbName: z.string().max(128).optional().default(""),
  username: z.string().max(128).optional().default(""),
  customDsn: z.string().min(10).max(4096),
  sslMode: z.enum(["require", "verify-ca", "verify-full", "prefer"]).default("require"),
  projectId: z.string().max(128).optional(),
  organizationId: z.string().max(128).optional(),
});

function authorizationError(status: number, code: string) {
  return NextResponse.json(
    { success: false, error: status === 401 ? "تسجيل الدخول مطلوب." : "هذه العملية متاحة لمسؤول قاعدة البيانات فقط.", code },
    { status }
  );
}

function parsePostgresDsn(value: string): URL | null {
  try {
    const parsed = new URL(value);
    if (
      (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") ||
      !parsed.hostname ||
      parsed.username.includes("\\n") ||
      parsed.password.includes("\\n") ||
      parsed.searchParams.get("sslmode") === "disable"
    ) return null;
    if (!parsed.searchParams.has("sslmode")) {
      parsed.searchParams.set("sslmode", "require");
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return authorizationError(auth.status, auth.code);

  try {
    const { searchParams } = new URL(req.url);
    const rawProjectId = searchParams.get("projectId") || req.headers.get("x-project-id");
    const projectId = rawProjectId ? decodeURIComponent(rawProjectId) : null;
    const includeSystem = searchParams.get("includeSystem") !== "false";

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("zoon_database_connections")
      .select("connection_id, connection_name, db_engine, host, port, db_name, username, ssl_mode, is_system, scope, project_id, organization_id, allowed_tenant_scopes, secret_ref, custom_dsn, created_at, updated_at")
      .order("created_at", { ascending: true });

    if (error) throw new Error("SAVED_CONNECTIONS_READ_FAILED");

    let conns: any[] = Array.isArray(data) ? data : [];
    if (!conns.some((c) => c.connection_id === "odoo_erp_community")) {
      conns.push({
        connection_id: "odoo_erp_community",
        connection_name: "Odoo ERP Dev (JSON-RPC)",
        db_engine: "odoo",
        host: "",
        port: "8069",
        db_name: "",
        username: "",
        has_credentials: false,
        is_system: true,
        scope: "GLOBAL_SYSTEM_CATALOG",
      });
    }

    if (projectId?.trim()) {
      conns = enforceProjectScoping(conns, projectId.trim(), {
        allowSystemCatalog: includeSystem,
      });
    }

    const safeConnections = conns.map((connection) => ({
      ...sanitizeConnectionRecord(connection),
      has_credentials: Boolean(
        connection.secret_ref ||
        (!["supabase_primary", "neon_test_db"].includes(connection.connection_id) && connection.custom_dsn) ||
        (connection.connection_id === "supabase_primary" && process.env.ZOON_SUPABASE_DATABASE_URL) ||
        (connection.connection_id === "neon_test_db" && (process.env.NEON_TEST_DATABASE_URL || process.env.NEON_DATABASE_URL))
      ),
    }));

    return NextResponse.json({
      success: true,
      count: safeConnections.length,
      connections: safeConnections,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "تعذر جلب ملفات الاتصالات المحفوظة." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return authorizationError(auth.status, auth.code);

  let newSecretRef: string | null = null;
  try {
    const body = await req.json();
    const parsed = SaveConnectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "بيانات الاتصال غير صالحة أو محرك قاعدة البيانات غير مدعوم بعد." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const parsedDsn = parsePostgresDsn(input.customDsn);
    if (!parsedDsn) {
      return NextResponse.json(
        { success: false, error: "يجب إدخال PostgreSQL DSN صالح مع SSL مفعّل. لا يتم دعم المحركات الأخرى في هذا المسار حالياً." },
        { status: 400 }
      );
    }
    const normalizedDsn = parsedDsn.toString();

    const admin = getSupabaseAdmin();
    const { data: existing, error: existingError } = await admin
      .from("zoon_database_connections")
      .select("connection_id, is_system, project_id, secret_ref")
      .eq("connection_id", input.connectionId)
      .maybeSingle();

    if (existingError) throw new Error("SAVED_CONNECTION_LOOKUP_FAILED");
    if (existing?.is_system) {
      return NextResponse.json(
        { success: false, error: "لا يمكن تعديل ملف اتصال نظام أساسي من هذه الشاشة.", code: "SYSTEM_CONNECTION_IMMUTABLE" },
        { status: 403 }
      );
    }
    if (existing?.project_id && existing.project_id !== input.projectId) {
      return NextResponse.json(
        { success: false, error: "لا يمكن نقل اتصال محفوظ بين نطاقات المشاريع.", code: "CONNECTION_SCOPE_MISMATCH" },
        { status: 403 }
      );
    }

    const secretProvider = getConnectionSecretProvider();
    newSecretRef = await secretProvider.storeSecret(normalizedDsn);

    const payload: Record<string, unknown> = {
      connection_id: input.connectionId,
      connection_name: input.connectionName,
      db_engine: input.dbEngine,
      host: parsedDsn.hostname,
      port: parsedDsn.port || input.port || "5432",
      db_name: decodeURIComponent(parsedDsn.pathname.replace(/^\\//, "")) || input.dbName,
      username: decodeURIComponent(parsedDsn.username) || input.username,
      custom_dsn: null,
      secret_ref: newSecretRef,
      ssl_mode: input.sslMode,
      is_system: false,
      scope: input.projectId ? "PROJECT" : "PLATFORM_ADMIN",
      updated_at: new Date().toISOString(),
    };

    if (input.projectId) {
      payload.project_id = input.projectId;
      if (input.organizationId) payload.organization_id = input.organizationId;
      payload.allowed_tenant_scopes = resolveAllowedTenantScopes(
        input.projectId,
        input.organizationId || undefined
      );
    }

    const { data: saved, error: saveError } = await admin
      .from("zoon_database_connections")
      .upsert(payload, { onConflict: "connection_id" })
      .select("connection_id, connection_name, db_engine, host, port, db_name, username, ssl_mode, is_system, scope, project_id, organization_id, allowed_tenant_scopes, secret_ref, created_at, updated_at")
      .single();

    if (saveError || !saved) throw new Error("SAVED_CONNECTION_WRITE_FAILED");

    if (existing?.secret_ref && existing.secret_ref !== newSecretRef) {
      await secretProvider.deleteSecret(existing.secret_ref).catch(() => undefined);
    }
    newSecretRef = null;

    return NextResponse.json({
      success: true,
      connection: sanitizeConnectionRecord(saved),
      message: "تم حفظ الاتصال مشفراً. سيظل متاحاً بالمعرف المحفوظ دون إعادة إدخال كلمة المرور.",
    });
  } catch (error: any) {
    if (newSecretRef) {
      await getConnectionSecretProvider().deleteSecret(newSecretRef).catch(() => undefined);
    }
    const message =
      error?.message === "ZOON_SECRET_PROVIDER_NOT_CONFIGURED" ||
      error?.message === "ZOON_LOCAL_SECRET_ENCRYPTION_KEY_REQUIRED" ||
      error?.message === "LOCAL_SECRET_PROVIDER_FORBIDDEN_IN_PRODUCTION"
        ? "مخزن الأسرار المحلي غير مهيأ أو غير مسموح في هذه البيئة."
        : "تعذر حفظ الاتصال بأمان. لم يتم تخزين كلمة المرور كنص صريح.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return authorizationError(auth.status, auth.code);

  try {
    const { searchParams } = new URL(req.url);
    const connectionId = searchParams.get("connectionId");
    if (!connectionId) {
      return NextResponse.json({ success: false, error: "معرف الاتصال مطلوب." }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const { data: existing, error: lookupError } = await admin
      .from("zoon_database_connections")
      .select("connection_id, is_system, secret_ref")
      .eq("connection_id", connectionId)
      .maybeSingle();

    if (lookupError) throw new Error("SAVED_CONNECTION_LOOKUP_FAILED");
    if (!existing) return NextResponse.json({ success: true, deleted: false });
    if (existing.is_system) {
      return NextResponse.json(
        { success: false, error: "لا يمكن حذف اتصال نظام أساسي.", code: "SYSTEM_CONNECTION_IMMUTABLE" },
        { status: 403 }
      );
    }

    const { error: deleteError } = await admin
      .from("zoon_database_connections")
      .delete()
      .eq("connection_id", connectionId);
    if (deleteError) throw new Error("SAVED_CONNECTION_DELETE_FAILED");

    if (existing.secret_ref) {
      await getConnectionSecretProvider().deleteSecret(existing.secret_ref);
    }

    return NextResponse.json({ success: true, deleted: true });
  } catch {
    return NextResponse.json(
      { success: false, error: "تعذر حذف ملف الاتصال المحفوظ." },
      { status: 500 }
    );
  }
}
