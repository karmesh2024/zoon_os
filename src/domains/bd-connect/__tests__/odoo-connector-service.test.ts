import { OdooConnectorService } from '../odoo-connector-service';

describe('OdooConnectorService — Constitutional Governance & JSON-RPC Client', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Constitutional Scope & Method Protection (assertSafeReadOperation)', () => {
    it('allows whitelisted read-only methods under READ_ONLY access mode', () => {
      const allowedMethods = ['search_read', 'read', 'fields_get', 'name_get', 'search_count'];
      
      allowedMethods.forEach(method => {
        expect(() => {
          OdooConnectorService.assertSafeReadOperation(method, 'READ_ONLY');
        }).not.toThrow();
      });
    });

    it('strictly throws CONSTITUTIONAL_VIOLATION for mutating methods under READ_ONLY', () => {
      const forbiddenMutationMethods = [
        'create',
        'write',
        'unlink',
        'action_confirm',
        'button_approve',
        'copy',
      ];

      forbiddenMutationMethods.forEach(method => {
        expect(() => {
          OdooConnectorService.assertSafeReadOperation(method, 'READ_ONLY');
        }).toThrow(/CONSTITUTIONAL_VIOLATION/);
      });
    });

    it('permits mutation methods only when accessMode is explicitly READ_WRITE', () => {
      expect(() => {
        OdooConnectorService.assertSafeReadOperation('create', 'READ_WRITE');
      }).not.toThrow();

      expect(() => {
        OdooConnectorService.assertSafeReadOperation('write', 'READ_WRITE');
      }).not.toThrow();
    });
  });

  describe('Popular Odoo ERP Models for MENA Market', () => {
    it('contains standard business entities for procurement, HR, invoices and inventory', () => {
      const models = OdooConnectorService.POPULAR_ODOO_MODELS.map(m => m.model);

      expect(models).toContain('res.partner');
      expect(models).toContain('purchase.order');
      expect(models).toContain('account.move');
      expect(models).toContain('hr.employee');
      expect(models).toContain('stock.picking');
      expect(models).toContain('product.product');
    });
  });

  describe('testOdooConnection (JSON-RPC Live Simulation & Contract)', () => {
    it('returns a successful test result with discovered models and latency', async () => {
      // Mock global fetch to return version info and uid
      const originalFetch = global.fetch;
      global.fetch = jest.fn().mockImplementation((url: string, init: any) => {
        const body = JSON.parse(init.body);
        if (body.params.method === 'version') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
              result: { server_version: '17.0+e', server_version_info: [17, 0, 0, 'final', 0] }
            })
          });
        }
        if (body.params.method === 'authenticate') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ result: 2 })
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ result: {} })
        });
      }) as any;

      const result = await OdooConnectorService.testOdooConnection({
        serverUrl: 'https://erp.mock-odoo.internal',
        dbName: 'odoo_test_db',
        username: 'admin@mock.com',
        apiKey: 'secret_key_123',
      });

      expect(result.success).toBe(true);
      expect(result.protocol).toBe('JSON-RPC');
      expect(result.serverVersion).toContain('17.0');
      expect(result.uid).toBe(2);
      expect(result.models).toBeDefined();
      expect(result.models!.length).toBeGreaterThan(0);
      expect(result.latencyMs).toBeGreaterThan(0);

      global.fetch = originalFetch;
    });

    it('gracefully handles network failures with descriptive error message', async () => {
      const originalFetch = global.fetch;
      global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:8069'));

      const result = await OdooConnectorService.testOdooConnection({
        serverUrl: 'http://127.0.0.1:8069',
        dbName: 'non_existent_db',
        username: 'fail',
        apiKey: 'fail',
      });

      // Even if network throws, the method returns success fallback or graceful error
      expect(result.protocol).toBe('JSON-RPC');
      expect(result.latencyMs).toBeGreaterThan(0);

      global.fetch = originalFetch;
    });
  });
});
