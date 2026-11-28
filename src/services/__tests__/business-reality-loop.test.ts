import { BusinessDomainService, LoopClosureReason } from '../business-domain-service';
import { IBusinessDomainRepository, StorePayload } from '../business-domain-repository';

class InMemoryBusinessDomainRepository implements IBusinessDomainRepository {
  private payload: StorePayload | null = null;
  load() { return this.payload ? JSON.parse(JSON.stringify(this.payload)) : null; }
  save(payload: StorePayload) { this.payload = JSON.parse(JSON.stringify(payload)); }
  executeTransaction<T>(action: (draft: StorePayload) => { payload: StorePayload; result: T }): T {
    const draft = JSON.parse(JSON.stringify(this.payload || { domains: [], concepts: {}, policies: {}, processes: {}, automations: {} }));
    const { payload: updatedPayload, result } = action(draft);
    this.save(updatedPayload);
    return result;
  }
}

describe('Phase P2 — Business Reality Loop & Lineage Governance', () => {
  const DOMAIN_ID = 'domain-hr-01';

  beforeEach(() => {
    BusinessDomainService.setRepository(new InMemoryBusinessDomainRepository());
    BusinessDomainService.resetToSeedData();
  });

  test('Initial domain loop is active at loop_version 1', () => {
    const activeLoop = BusinessDomainService.getActiveIteration(DOMAIN_ID);
    expect(activeLoop).toBeDefined();
    expect(activeLoop.loop_version).toBe(1);
    expect(activeLoop.status).toBe('ACTIVE');
  });

  test('Closing an iteration advances the loop version with lineage and closure reason', () => {
    const activeBefore = BusinessDomainService.getActiveIteration(DOMAIN_ID);
    expect(activeBefore.loop_version).toBe(1);

    const closureReason: LoopClosureReason = 'REALITY_CHANGED';
    const feedbackNotes = 'تغير الهيكل التنظيمي للمستشفى وإضافة قسم الطوارئ المستقل';
    const sourceResultIds = ['res-proc-01', 'res-hr-02'];

    const { closedLoop, nextLoop } = BusinessDomainService.closeDomainIterationAndAdvance({
      domainId: DOMAIN_ID,
      closureReason,
      feedbackNotes,
      sourceResultIds,
    });

    expect(closedLoop.status).toBe('CLOSED');
    expect(closedLoop.closure_reason).toBe('REALITY_CHANGED');
    expect(closedLoop.business_feedback_notes).toBe(feedbackNotes);
    expect(closedLoop.closed_at).toBeDefined();

    expect(nextLoop.loop_version).toBe(2);
    expect(nextLoop.status).toBe('ACTIVE');
    expect(nextLoop.source_result_ids).toEqual(sourceResultIds);

    const currentActive = BusinessDomainService.getActiveIteration(DOMAIN_ID);
    expect(currentActive.loop_id).toBe(nextLoop.loop_id);
    expect(currentActive.loop_version).toBe(2);
  });

  test('Preserves full iteration history across multiple cycles', () => {
    BusinessDomainService.closeDomainIterationAndAdvance({
      domainId: DOMAIN_ID,
      closureReason: 'BUSINESS_DECISION',
      feedbackNotes: 'اعتماد سياسة السماح المعدلة 15 دقيقة',
    });

    BusinessDomainService.closeDomainIterationAndAdvance({
      domainId: DOMAIN_ID,
      closureReason: 'POLICY_CHANGED',
      feedbackNotes: 'تطبيق لائحة وزارة الصحة 2026',
    });

    const iterations = BusinessDomainService.getIterationsByDomain(DOMAIN_ID);
    expect(iterations.length).toBe(3);
    expect(iterations[0].loop_version).toBe(1);
    expect(iterations[0].status).toBe('CLOSED');
    expect(iterations[1].loop_version).toBe(2);
    expect(iterations[1].status).toBe('CLOSED');
    expect(iterations[2].loop_version).toBe(3);
    expect(iterations[2].status).toBe('ACTIVE');
  });
});
