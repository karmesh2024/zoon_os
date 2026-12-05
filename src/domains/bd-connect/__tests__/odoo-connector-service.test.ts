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

  describe('testOdooConnection — fail-closed client boundary', () => {
    it('does not send credentials from the browser and refuses simulated success', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch');
      const result = await OdooConnectorService.testOdooConnection({
        serverUrl: 'https://erp.example.test',
        dbName: 'odoo_test_db',
        username: 'admin@example.test',
        apiKey: 'test-only-secret',
      });

      expect(result.success).toBe(false);
      expect(result.errorMessage).toContain('ODOO_SERVER_SIDE_CONNECTOR_REQUIRED');
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });
});
