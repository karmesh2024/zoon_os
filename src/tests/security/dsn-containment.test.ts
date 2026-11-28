/**
 * Zoon OS — Security & Server Connectivity Verification for DSN Leak Containment
 *
 * Proves:
 * 1. GET /api/admin/database/connections strips custom_dsn, password, DIRECT_URL, DATABASE_URL from client JSON.
 * 2. POST /api/admin/database/connections strips custom_dsn from returned JSON response.
 * 3. Server-side resolveServerDsn resolves connectionId ('supabase_primary', 'neon_test_db', and DB-stored IDs)
 *    without exposing DSN strings to the client.
 * 4. Server endpoints (/api/admin/database/catalog & /api/admin/database/connectors/test) operate via connectionId only.
 */

import { NextRequest } from 'next/server';

const mockDbConnections: any[] = [
  {
    connection_id: 'custom_erp_01',
    connection_name: 'Custom ERP DB',
    db_engine: 'postgresql',
    host: 'db.internal.local',
    port: '5432',
    db_name: 'erp_prod',
    username: 'erp_user',
    custom_dsn: 'postgresql://erp_user:SUPER_SECRET_PASSWORD_999@db.internal.local:5432/erp_prod?sslmode=require',
    ssl_mode: 'require',
    is_system: false,
  },
];

jest.mock('@/lib/supabase', () => ({
  supabaseServiceRole: {
    from: (table: string) => {
      if (table === 'zoon_database_connections') {
        return {
          select: (_cols?: string) => ({
            order: async () => ({ data: [...mockDbConnections], error: null }),
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({
                data: mockDbConnections.find((c) => c.connection_id === val) || null,
                error: null,
              }),
              single: async () => {
                const found = mockDbConnections.find((c) => c.connection_id === val);
                return found ? { data: found, error: null } : { data: null, error: new Error('Not found') };
              },
            }),
          }),
          upsert: (payload: any) => ({
            select: () => ({
              single: async () => {
                const idx = mockDbConnections.findIndex((c) => c.connection_id === payload.connection_id);
                const saved = { ...payload, created_at: new Date().toISOString() };
                if (idx >= 0) mockDbConnections[idx] = saved;
                else mockDbConnections.push(saved);
                return { data: saved, error: null };
              },
            }),
          }),
        };
      }
      return {
        select: () => ({ eq: async () => ({ data: [], error: null }) }),
      };
    },
  },
}));

const mockAdapterGetCatalog = jest.fn(async () => [
  { tableName: 'purchase_orders', labelAr: 'أوامر الشراء', rowCount: 6, fields: ['id', 'po_number'] },
]);
const mockAdapterTestConnection = jest.fn(async () => ({ ok: true, message: 'OK', latency: 12 }));
const mockAdapterDisconnect = jest.fn(async () => undefined);
const createAdapterMock = jest.fn(async (_dsn: string) => ({
  getCatalog: mockAdapterGetCatalog,
  testConnection: mockAdapterTestConnection,
  disconnect: mockAdapterDisconnect,
  getEngine: () => 'postgresql',
  getMaskedDsn: () => 'postgresql://***:***@managed-host/db',
}));

jest.mock('@/core/database/adapters/connection-factory', () => ({
  createAdapter: (dsn: string) => createAdapterMock(dsn),
}));

import { GET as getConnections, POST as postConnection } from '@/app/api/admin/database/connections/route';
import { GET as getCatalog } from '@/app/api/admin/database/catalog/route';
import { POST as testConnector } from '@/app/api/admin/database/connectors/test/route';
import { resolveServerDsn } from '@/lib/database/resolve-server-dsn';

describe('UX-02B Security: DSN Leak Containment & Server Resolution Verification', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    process.env.DIRECT_URL = 'postgresql://supa_user:TOP_SECRET_SUPA@supa.internal:6543/postgres';
    process.env.NEON_DATABASE_URL = 'postgresql://neon_user:TOP_SECRET_NEON@neon.internal:5432/neondb';
    createAdapterMock.mockClear();
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it('Gate 1: GET /api/admin/database/connections returns safe metadata with ZERO DSN or passwords', async () => {
    const req = new NextRequest('http://localhost:3000/api/admin/database/connections');
    const res = await getConnections(req);
    const body = await res.json();
    const rawText = JSON.stringify(body);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(Array.isArray(body.connections)).toBe(true);
    expect(body.connections.length).toBeGreaterThan(0);

    for (const conn of body.connections) {
      expect(conn.custom_dsn).toBeUndefined();
      expect(conn.password).toBeUndefined();
      expect(conn.dsn).toBeUndefined();
      expect(conn.connection_string).toBeUndefined();
    }

    expect(rawText).not.toContain('SUPER_SECRET_PASSWORD_999');
    expect(rawText).not.toContain('TOP_SECRET_SUPA');
    expect(rawText).not.toContain('TOP_SECRET_NEON');
    expect(rawText).not.toContain('postgresql://');
  });

  it('Gate 2: POST /api/admin/database/connections returns sanitized metadata without custom_dsn', async () => {
    const req = new NextRequest('http://localhost:3000/api/admin/database/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: 'new_erp_conn',
        connectionName: 'New ERP Server',
        dbEngine: 'postgresql',
        host: 'erp.example.internal',
        port: '5432',
        dbName: 'erp_db',
        username: 'erp_admin',
        customDsn: 'postgresql://erp_admin:BRAND_NEW_SECRET_123@erp.example.internal:5432/erp_db',
        sslMode: 'require',
      }),
    });

    const res = await postConnection(req);
    const body = await res.json();
    const rawText = JSON.stringify(body);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.connection.connection_id).toBe('new_erp_conn');
    expect(body.connection.custom_dsn).toBeUndefined();
    expect(body.connection.has_credentials).toBe(true);
    expect(rawText).not.toContain('BRAND_NEW_SECRET_123');
    expect(rawText).not.toContain('postgresql://');
  });

  it('Gate 3: Server-side resolveServerDsn resolves supabase_primary, neon_test_db, and DB-stored IDs internally', async () => {
    const supaDsn = await resolveServerDsn({ connectionId: 'supabase_primary' });
    const neonDsn = await resolveServerDsn({ connectionId: 'neon_test_db' });
    const customDsn = await resolveServerDsn({ connectionId: 'custom_erp_01' });

    expect(supaDsn).toBe(process.env.DIRECT_URL);
    expect(neonDsn).toBe(process.env.NEON_DATABASE_URL);
    expect(customDsn).toContain('db.internal.local:5432/erp_prod');
  });

  it('Gate 4: Server endpoints (test & catalog) connect using connectionId alone without client-supplied DSN', async () => {
    const testReq = new NextRequest('http://localhost:3000/api/admin/database/connectors/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ connectionId: 'neon_test_db' }),
    });
    const testRes = await testConnector(testReq);
    const testBody = await testRes.json();

    expect(testRes.status).toBe(200);
    expect(testBody.success).toBe(true);
    expect(createAdapterMock).toHaveBeenCalledWith(process.env.NEON_DATABASE_URL);
    expect(JSON.stringify(testBody)).not.toContain('TOP_SECRET_NEON');

    const catReq = new NextRequest('http://localhost:3000/api/admin/database/catalog?connectionId=custom_erp_01');
    const catRes = await getCatalog(catReq);
    const catBody = await catRes.json();

    expect(catRes.status).toBe(200);
    expect(catBody.success).toBe(true);
    expect(createAdapterMock).toHaveBeenCalledWith(expect.stringContaining('db.internal.local:5432/erp_prod'));
    expect(JSON.stringify(catBody)).not.toContain('SUPER_SECRET_PASSWORD_999');
  });
});
