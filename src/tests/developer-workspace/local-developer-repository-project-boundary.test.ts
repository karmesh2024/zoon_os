import { LocalDeveloperRepository } from '@/core/developer-platform/developer-repository';

describe('LocalDeveloperRepository project-bound writes', () => {
  const missingProjectId = 'proj-does-not-exist';

  it('rejects an agent write when the requested project is missing', async () => {
    const repository = new LocalDeveloperRepository();

    await expect(
      repository.saveAgent('dev-test', missingProjectId, {
        agent_id: 'agent-test',
      } as any)
    ).rejects.toThrow('DEVELOPER_PROJECT_NOT_FOUND');

    const workspace = await repository.getWorkspaceState('dev-test');
    expect(workspace.projects[0].agents).toHaveLength(0);
  });

  it('rejects a workflow write when the requested project is missing', async () => {
    const repository = new LocalDeveloperRepository();

    await expect(
      repository.saveWorkflow('dev-test', missingProjectId, {
        workflow_id: 'workflow-test',
      } as any)
    ).rejects.toThrow('DEVELOPER_PROJECT_NOT_FOUND');

    const workspace = await repository.getWorkspaceState('dev-test');
    expect(workspace.projects[0].workflows).toHaveLength(0);
  });

  it('rejects a skill write when the requested project is missing', async () => {
    const repository = new LocalDeveloperRepository();

    await expect(
      repository.saveSkill('dev-test', missingProjectId, {
        skill_id: 'skill-test',
      } as any)
    ).rejects.toThrow('DEVELOPER_PROJECT_NOT_FOUND');

    const workspace = await repository.getWorkspaceState('dev-test');
    expect(workspace.projects[0].skills).toHaveLength(0);
  });

  it('rejects a swarm write when the requested project is missing', async () => {
    const repository = new LocalDeveloperRepository();

    await expect(
      repository.saveSwarm('dev-test', missingProjectId, {
        swarm_id: 'swarm-test',
      } as any)
    ).rejects.toThrow('DEVELOPER_PROJECT_NOT_FOUND');

    const workspace = await repository.getWorkspaceState('dev-test');
    expect(workspace.projects[0].swarms).toHaveLength(0);
  });

  it('continues saving to the explicitly selected existing project', async () => {
    const repository = new LocalDeveloperRepository();

    await repository.saveAgent('dev-test', 'proj-default-dev', {
      agent_id: 'agent-valid',
    } as any);

    const workspace = await repository.getWorkspaceState('dev-test');
    expect(workspace.projects[0].agents.map((agent) => agent.agent_id)).toEqual([
      'agent-valid',
    ]);
  });
});
