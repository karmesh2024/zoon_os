import { developerService } from './mc-developer-service';
import { approvalService } from './mc-approval-service';
import { artifactService } from './mc-artifact-service';
import { deploymentService } from './mc-deployment-service';
import { runtimeService } from './mc-runtime-service';
import { revocationService } from './mc-revocation-service';
import { releaseService } from './mc-release-service';
import { settlementService } from './mc-settlement-service';
import { logMCEvent, getMCTimeline } from './mc-event-service';

jest.mock('./mc-supabase-client', () => ({
  getMCClient: jest.fn(() => {
    throw new Error('Supabase client must not be reached by browser mutations');
  }),
}));

const mutations: Array<[string, () => Promise<unknown>]> = [
  ['developer.listAll', () => developerService.listAll()],
  ['developer.getById', () => developerService.getById('dev-x')],
  ['approval.listPendingBusinessNeeds', () => approvalService.listPendingBusinessNeeds()],
  ['approval.listPendingConnections', () => approvalService.listPendingConnections()],
  ['approval.getPendingInboxCount', () => approvalService.getPendingInboxCount()],
  ['artifact.listAll', () => artifactService.listAll()],
  ['deployment.listAll', () => deploymentService.listAll()],
  ['runtime.listTickets', () => runtimeService.listTickets()],
  ['revocation.listActive', () => revocationService.listActive()],
  ['release.listAll', () => releaseService.listAll()],
  ['settlement.listAll', () => settlementService.listAll()],
  ['event.getMCTimeline', () => getMCTimeline()],
  ['event.logMCEvent', () => logMCEvent({ event_type: 'TEST', entity_type: 'DEVELOPER', entity_id: 'dev-x', summary: 'test' })],
  ['developer.register', () => developerService.register({ companyName: 'x', contactEmail: 'x@example.invalid', developerType: 'ACADEMIC', planType: 'COMMUNITY' })],
  ['developer.updateStatus', () => developerService.updateStatus('dev-x', 'SUSPENDED', 'test')],
  ['developer.updateLicenseStatus', () => developerService.updateLicenseStatus('lic-x', 'dev-x', 'SUSPENDED', 'test')],
  ['developer.toggleEntitlement', () => developerService.toggleEntitlement('ent-x', 'lic-x', 'AGENT_ENGINE', false)],
  ['approval.requestBusinessNeed', () => approvalService.requestBusinessNeed({ customerOrgId: 'org-x', businessOwnerId: 'owner-x', capability: 'AGENT_ENGINE' })],
  ['approval.updateBusinessNeedStatus', () => approvalService.updateBusinessNeedStatus('approval-x', 'APPROVED', 'untrusted-actor')],
  ['approval.requestConnectionApproval', () => approvalService.requestConnectionApproval({ connectionOwnerId: 'owner-x', systemName: 'ERP', connectionType: 'READ_ONLY' })],
  ['approval.updateConnectionStatus', () => approvalService.updateConnectionStatus('approval-x', 'APPROVED', 'untrusted-actor')],
  ['artifact.publishArtifact', () => artifactService.publishArtifact({ publisherCompanyId: 'dev-x', artifactType: 'AGENT', artifactUrn: 'zoon:agent:x', version: '1.0.0', contentSha256: 'x' })],
  ['artifact.updateGovernanceState', () => artifactService.updateGovernanceState('artifact-x', 'ACTIVE', 'test')],
  ['deployment.registerDeployment', () => deploymentService.registerDeployment({ developerId: 'dev-x', customerOrgId: 'org-x', customerOrgName: 'Org X' })],
  ['deployment.updateStatus', () => deploymentService.updateStatus('deployment-x', 'SUSPENDED', 'test')],
  ['runtime.evaluateAndIssueTicket', () => runtimeService.evaluateAndIssueTicket({ developerId: 'dev-x', customerOrgId: 'org-x', requestedCapability: 'agent.run', featureKey: 'AGENT_ENGINE' })],
  ['revocation.triggerKillSwitch', () => revocationService.triggerKillSwitch({ level: 'GLOBAL_STOP', targetId: 'global', targetType: 'GLOBAL', reason: 'test' })],
  ['revocation.deactivateKillSwitch', () => revocationService.deactivateKillSwitch('rev-x')],
  ['release.createRelease', () => releaseService.createRelease({ version: '1.0.0', releaseType: 'STABLE', releaseNotes: 'test' })],
  ['release.updateGovernanceState', () => releaseService.updateGovernanceState('release-x', 'REVOKED', 'test')],
  ['settlement.createSettlement', () => settlementService.createSettlement({ developerId: 'dev-x', companyName: 'X', billingPeriod: '2026-12', grossAmountSar: 100 })],
  ['settlement.updateStatus', () => settlementService.updateStatus('settlement-x', 'COMPLETED')],
];

describe('Mother Core browser mutation boundary', () => {
  it.each(mutations)('%s fails before accessing Supabase', async (_name, invoke) => {
    await expect(invoke()).rejects.toThrow('MOTHER_CORE_SERVER_AUTHORITY_REQUIRED');
  });
});
