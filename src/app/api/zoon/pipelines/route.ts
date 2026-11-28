import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  enforceProjectScoping,
  resolveAllowedTenantScopes,
} from '@/domains/developer-platform/project-ownership-governance';

export async function GET(req: NextRequest) {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('function_pipelines')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    const allPipelines = data || [];

    const { searchParams } = new URL(req.url);
    const rawProjectId = searchParams.get('projectId') || req.headers.get('x-project-id');
    const projectId = rawProjectId ? decodeURIComponent(rawProjectId) : null;
    const includeSystem = searchParams.get('includeSystem') !== 'false';

    let scopedPipelines = allPipelines;
    if (projectId && projectId.trim() !== '') {
      scopedPipelines = enforceProjectScoping(allPipelines, projectId.trim(), {
        allowSystemCatalog: includeSystem,
      });
    }

    return NextResponse.json(scopedPipelines);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const pipeline = await req.json();
    const headerProj = req.headers.get('x-project-id');
    const headerOrg = req.headers.get('x-organization-id');
    const projectId = pipeline.project_id || (headerProj ? decodeURIComponent(headerProj) : null);
    const organizationId = pipeline.organization_id || (headerOrg ? decodeURIComponent(headerOrg) : null);

    // Cross-project mutation check
    if (projectId && (pipeline.id || pipeline.name)) {
      const client = getSupabaseAdmin();
      const query = client.from('function_pipelines').select('id, name, project_id, is_system');
      const { data: existing } = pipeline.id
        ? await query.eq('id', pipeline.id).single()
        : await query.eq('name', pipeline.name).single();

      if (existing) {
        if (existing.is_system) {
          return NextResponse.json(
            { error: 'حظر أمني: لا يمكن تعديل مسار عمل أساسي للنظام مباشرة.', code: 'CANNOT_MUTATE_SYSTEM_CATALOG' },
            { status: 403 }
          );
        }
        if (existing.project_id && existing.project_id !== projectId) {
          return NextResponse.json(
            {
              error: `حظر أمني: مسار العمل يتبع المشروع (${existing.project_id}) ولا يمكن تعديله من سياق (${projectId}).`,
              code: 'CROSS_PROJECT_MUTATION_DENIED',
            },
            { status: 403 }
          );
        }
      }

      pipeline.project_id = projectId;
      if (organizationId) pipeline.organization_id = organizationId;
      pipeline.allowed_tenant_scopes = resolveAllowedTenantScopes(projectId, organizationId);
    }

    const { data, error } = await getSupabaseAdmin().from('function_pipelines').upsert(pipeline).select().single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
