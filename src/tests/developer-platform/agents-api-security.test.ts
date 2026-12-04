import { NextRequest } from 'next/server';

const mockResolveScope = jest.fn();
const mockFrom = jest.fn();
let mockQuery: any;

jest.mock('@/domains/developer-platform/trusted-actor-context', () => ({
  resolveTrustedActorScope: (...args: unknown[]) => mockResolveScope(...args),
}));

jest.mock('@/lib/supabase/zoon-admin', () => ({
  getSupabaseAdmin: () => ({ from: (...args: unknown[]) => mockFrom(...args) }),
}));

import { GET, POST } from '@/app/api/zoon/agents/route';
import { DELETE } from '@/app/api/zoon/agents/[id]/route';

const verifiedProjectScope = {
  userId: 'user-a',
  organizationId: 'org-a',
  projectId: 'project-a',
  role: 'DEVELOPER',
  environment: 'DEV',
  authMethod: 'SUPABASE_AUTH',
  isProjectAuthorized: true,
  provenance: 'DATABASE_VERIFIED_MEMBERSHIP',
};

function makeQuery(data: unknown[] = []) {
  const query: any = {
    select: jest.fn(() => query),
    order: jest.fn(() => query),
    or: jest.fn(() => query),
    eq: jest.fn(() => query),
    then: (resolve: (value: unknown) => void) => resolve({ data, error: null }),
  };
  mockQuery = query;
  return query;
}

describe('A4: Zoon Agents API security boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const query = makeQuery([{ id: 'agent-a', project_id: 'project-a' }]);
    mockFrom.mockReturnValue(query);
  });

  it('rejects unauthenticated GET before querying the database', async () => {
    mockResolveScope.mockResolvedValue({
      success: false,
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required',
    });

    const response = await GET(new NextRequest('http://localhost/api/zoon/agents'));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.code).toBe('AUTH_REQUIRED');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('bounds project reads to the verified project plus system catalog', async () => {
    mockResolveScope.mockResolvedValue({ success: true, scope: verifiedProjectScope });

    const response = await GET(new NextRequest('http://localhost/api/zoon/agents', {
      headers: { 'x-project-id': 'project-a' },
    }));

    expect(response.status).toBe(200);
    expect(mockFrom).toHaveBeenCalledWith('zoon_agents');
    expect(mockQuery.or).toHaveBeenCalledWith('project_id.eq.project-a,is_system.eq.true');
  });

  it('returns only system catalog when project context is merely declared', async () => {
    mockResolveScope.mockResolvedValue({
      success: true,
      scope: { ...verifiedProjectScope, isProjectAuthorized: false, provenance: 'DECLARED_BY_WORKSPACE' },
    });

    const response = await GET(new NextRequest('http://localhost/api/zoon/agents', {
      headers: { 'x-project-id': 'project-a' },
    }));

    expect(response.status).toBe(200);
    expect(mockQuery.eq).toHaveBeenCalledWith('is_system', true);
    expect(mockQuery.or).not.toHaveBeenCalled();
  });


  it('rejects unauthenticated POST before the containment response', async () => {
    mockResolveScope.mockResolvedValue({
      success: false,
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required',
    });

    const response = await POST(new NextRequest('http://localhost/api/zoon/agents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ agent_key: 'unauthorized-agent' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.code).toBe('AUTH_REQUIRED');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated DELETE before any ownership lookup', async () => {
    mockResolveScope.mockResolvedValue({
      success: false,
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required',
    });

    const response = await DELETE(
      new NextRequest('http://localhost/api/zoon/agents/agent-a', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'agent-a' }) },
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.code).toBe('AUTH_REQUIRED');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('does not create or upsert agents before canonical membership is ready', async () => {
    mockResolveScope.mockResolvedValue({ success: true, scope: verifiedProjectScope });

    const response = await POST(new NextRequest('http://localhost/api/zoon/agents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ agent_key: 'attacker-agent', project_id: 'project-a', organization_id: 'forged-org' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.code).toBe('CANONICAL_SCOPE_NOT_READY');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('does not delete an agent by id before canonical ownership is ready', async () => {
    mockResolveScope.mockResolvedValue({ success: true, scope: verifiedProjectScope });

    const response = await DELETE(
      new NextRequest('http://localhost/api/zoon/agents/agent-a', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'agent-a' }) },
    );
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.code).toBe('CANONICAL_AGENT_OWNERSHIP_NOT_READY');
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
