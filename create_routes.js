const fs = require('fs');
const path = require('path');

const routes = {
  'agents': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
    try {
        const { data, error } = await supabase.from('zoon_agents').select('*').order('created_at', { ascending: true });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const agent = await req.json();
        const { data, error } = await supabase.from('zoon_agents').upsert(agent).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'agents/[id]': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { error } = await supabase.from('zoon_agents').delete().eq('id', id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'plugins': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
    try {
        const { data, error } = await supabase.from('zoon_plugins').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const plugin = await req.json();
        const { data, error } = await supabase.from('zoon_plugins').upsert(plugin).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'plugins/[id]': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { error } = await supabase.from('zoon_plugins').delete().eq('id', id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'plugins/[id]/toggle': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { is_installed } = await req.json();
        const { data, error } = await supabase.from('zoon_plugins').update({ is_installed }).eq('id', id).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'skills': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
    try {
        const { data, error } = await supabase.from('ai_skills').select('*, ai_skill_functions(*)').order('created_at', { ascending: true });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const { functions, ...skillData } = await req.json();
        const { data: skill, error: skillError } = await supabase.from('ai_skills').insert(skillData).select().single();
        if (skillError) throw skillError;

        if (functions && functions.length > 0) {
            const fnsToInsert = functions.map((f: any) => ({ ...f, skill_id: skill.id }));
            const { error: fnError } = await supabase.from('ai_skill_functions').insert(fnsToInsert);
            if (fnError) throw fnError;
        }

        const { data: finalSkill } = await supabase.from('ai_skills').select('*, ai_skill_functions(*)').eq('id', skill.id).single();
        return NextResponse.json(finalSkill);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'skills/[id]': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { functions, ...skillData } = await req.json();
        const { error: skillError } = await supabase.from('ai_skills').update(skillData).eq('id', id);
        if (skillError) throw skillError;

        if (functions) {
            await supabase.from('ai_skill_functions').delete().eq('skill_id', id);
            if (functions.length > 0) {
                const fnsToInsert = functions.map((f: any) => {
                    const { id: _, ...rest } = f;
                    return { ...rest, skill_id: id };
                });
                await supabase.from('ai_skill_functions').insert(fnsToInsert);
            }
        }

        const { data: finalSkill } = await supabase.from('ai_skills').select('*, ai_skill_functions(*)').eq('id', id).single();
        return NextResponse.json(finalSkill);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        await supabase.from('ai_skill_functions').delete().eq('skill_id', id);
        const { error } = await supabase.from('ai_skills').delete().eq('id', id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'functions': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
    try {
        const { data, error } = await supabase.from('ai_skill_functions').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const fn = await req.json();
        const { data, error } = await supabase.from('ai_skill_functions').upsert(fn).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'functions/[id]': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { error } = await supabase.from('ai_skill_functions').delete().eq('id', id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'functions/run': `import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
    try {
        const { functionId, payload } = await req.json();
        return NextResponse.json({ success: true, result: \`Executed \${functionId} with payload\`, data: payload });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'pipelines': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
    try {
        const { data, error } = await supabase.from('function_pipelines').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const pipeline = await req.json();
        const { data, error } = await supabase.from('function_pipelines').upsert(pipeline).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`,
  'pipelines/[id]': `import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { error } = await supabase.from('function_pipelines').delete().eq('id', id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}`
};

const baseDir = path.join(__dirname, 'src', 'app', 'api', 'zoon');

Object.entries(routes).forEach(([routePath, code]) => {
  const dirPath = path.join(baseDir, routePath);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
  fs.writeFileSync(path.join(dirPath, 'route.ts'), code);
});

console.log('Successfully generated API routes');
