/**
 * Zoon Enterprise AI OS v3.1.4 — Phase BD-UI.2.1
 * Business Domain Repository Unit Tests (Atomicity & Rollback Proof)
 */

import { JsonBusinessDomainRepository, StorePayload } from '../business-domain-repository';
import { BusinessDomainService } from '../business-domain-service';
import fs from 'fs';
import path from 'path';

describe('JsonBusinessDomainRepository — Transaction Atomicity & Rollback', () => {
  let repository: JsonBusinessDomainRepository;
  const storePath = path.join(process.cwd(), 'data', `test-store-${process.pid}.json`);

  const cleanStore = () => {
    try {
      if (fs.existsSync(storePath)) {
        fs.unlinkSync(storePath);
      }
    } catch {}
  };

  beforeAll(() => {
    process.env.ZOON_STORE_PATH = storePath;
    BusinessDomainService.setRepository({
      load: () => null,
      save: () => {},
      executeTransaction: (action) => action({ domains: [], concepts: {}, policies: {}, processes: {}, automations: {} }).result,
    });
  });

  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    cleanStore();
    repository = new JsonBusinessDomainRepository();
  });

  afterEach(() => {
    cleanStore();
  });

  it('01 — executeTransaction commits payload atomically on success', () => {
    const initialPayload: StorePayload = {
      domains: [
        {
          id: 'domain-test-01',
          company_id: 'cmp-test',
          category: 'HR',
          name: 'اختبار التطور',
          description: 'نطاق اختبار',
          owner_name: 'مدير الاختبار',
          owner_role: 'Admin',
          specializations: [],
          trusted_concepts_count: 0,
          active_policies_count: 0,
          active_processes_count: 0,
          active_automations_count: 0,
          health_score_pct: 100,
          status: 'ACTIVE',
        },
      ],
      business_objects: {},
      concepts: {},
      policies: {},
      processes: {},
      automations: {},
    };

    repository.save(initialPayload);

    const result = repository.executeTransaction(draft => {
      draft.domains.push({
        id: 'domain-test-02',
        company_id: 'cmp-test',
        category: 'FINANCE',
        name: 'إدارة المالية',
        description: 'نطاق مالي',
        owner_name: 'مدير المالية',
        owner_role: 'CFO',
        specializations: [],
        trusted_concepts_count: 0,
        active_policies_count: 0,
        active_processes_count: 0,
        active_automations_count: 0,
        health_score_pct: 100,
        status: 'ACTIVE',
      });
      return { payload: draft, result: 'SUCCESS' };
    });

    expect(result).toBe('SUCCESS');
    const loaded = repository.load();
    expect(loaded?.domains.length).toBe(2);
    expect(loaded?.domains[1].id).toBe('domain-test-02');
  });

  it('02 — executeTransaction rolls back state on partial failure and throws error', () => {
    const initialPayload: StorePayload = {
      domains: [
        {
          id: 'domain-stable-01',
          company_id: 'cmp-test',
          category: 'HR',
          name: 'نطاق مستقر',
          description: 'نطاق ثابت قبل الفشل',
          owner_name: 'مدير الأمان',
          owner_role: 'Security',
          specializations: [],
          trusted_concepts_count: 5,
          active_policies_count: 2,
          active_processes_count: 1,
          active_automations_count: 1,
          health_score_pct: 100,
          status: 'ACTIVE',
        },
      ],
      business_objects: {},
      concepts: {},
      policies: {},
      processes: {},
      automations: {},
    };

    repository.save(initialPayload);

    expect(() => {
      repository.executeTransaction(draft => {
        // Step 1 of transaction: mutate draft
        draft.domains.push({
          id: 'domain-corrupt-02',
          company_id: 'cmp-test',
          category: 'LOGISTICS',
          name: 'نطاق لوجستي فاسد',
          description: 'سيتم إلغاؤه',
          owner_name: 'فاشل',
          owner_role: 'Fail',
          specializations: [],
          trusted_concepts_count: 0,
          active_policies_count: 0,
          active_processes_count: 0,
          active_automations_count: 0,
          health_score_pct: 0,
          status: 'BLOCKED',
        });

        // Step 2 of transaction: throw unexpected partial error
        throw new Error('SIMULATED_TRANSACTION_PARTIAL_FAILURE');
      });
    }).toThrow('SIMULATED_TRANSACTION_PARTIAL_FAILURE');

    // Verify rollback: no partial state persisted
    const reloaded = repository.load();
    expect(reloaded?.domains.length).toBe(1);
    expect(reloaded?.domains[0].id).toBe('domain-stable-01');
  });
});
