/**
 * Zoon Enterprise AI OS v3.2 — Developer Repository Abstraction
 * Supports LocalDeveloperRepository, MotherCoreRepository, and EnterpriseRepository decoupling
 *
 * File Path: src/core/developer-platform/developer-repository.ts
 */

import {
  ArtifactLifecycleRecord,
} from '../mother-core/constitutional-contracts';
import {
  AgentDraft,
  WorkflowDraft,
  SkillDraft,
  SwarmDraft,
  ByokProviderConfig,
  ExportedPackageArtifact,
} from './developer-platform-service';

export type DeveloperEnvironment = 'DEV' | 'TEST' | 'RELEASE';

export interface DeveloperProject {
  project_id: string;
  name: string;
  description: string;
  environment: DeveloperEnvironment;
  created_at: string;
  agents: AgentDraft[];
  workflows: WorkflowDraft[];
  skills: SkillDraft[];
  swarms: SwarmDraft[];
}

export interface DeveloperWorkspaceState {
  developer_id: string;
  organization_id: string;
  projects: DeveloperProject[];
  byok_configs: ByokProviderConfig[];
  exported_packages: ExportedPackageArtifact[];
  artifact_lifecycle_records: ArtifactLifecycleRecord[];
}

export interface IDeveloperRepository {
  getWorkspaceState(developerId: string): Promise<DeveloperWorkspaceState>;
  
  // Project Management
  createProject(developerId: string, project: Omit<DeveloperProject, 'created_at'>): Promise<DeveloperProject>;
  listProjects(developerId: string): Promise<DeveloperProject[]>;
  getProject(developerId: string, projectId: string): Promise<DeveloperProject | undefined>;
  
  // Draft Management
  saveAgent(developerId: string, projectId: string, agent: AgentDraft): Promise<void>;
  saveWorkflow(developerId: string, projectId: string, workflow: WorkflowDraft): Promise<void>;
  saveSkill(developerId: string, projectId: string, skill: SkillDraft): Promise<void>;
  saveSwarm(developerId: string, projectId: string, swarm: SwarmDraft): Promise<void>;

  // Artifact Provenance & Lifecycle Management
  saveArtifactRecord(record: ArtifactLifecycleRecord): Promise<void>;
  getArtifactRecord(artifactId: string): Promise<ArtifactLifecycleRecord | undefined>;
  listArtifactRecords(developerId: string): Promise<ArtifactLifecycleRecord[]>;
}

const STORAGE_KEY_DEV_REPO = 'zoon_dev_repo_v32_store';

export class LocalDeveloperRepository implements IDeveloperRepository {
  private memoryCache: Map<string, DeveloperWorkspaceState> = new Map();

  constructor() {
    this.syncFromStorage();
  }

  private syncFromStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DEV_REPO);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          Object.keys(parsed).forEach((devId) => {
            this.memoryCache.set(devId, parsed[devId]);
          });
        }
      }
    } catch {
      // fallback to memory map
    }
  }

  private syncToStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const obj: Record<string, DeveloperWorkspaceState> = {};
      this.memoryCache.forEach((val, key) => {
        obj[key] = val;
      });
      localStorage.setItem(STORAGE_KEY_DEV_REPO, JSON.stringify(obj));
    } catch {
      // fallback
    }
  }

  /**
   * Resolve only the explicitly requested project.
   * A missing project must never silently redirect writes to the first project.
   */
  private requireProject(
    workspace: DeveloperWorkspaceState,
    projectId: string
  ): DeveloperProject {
    const project = workspace.projects.find((item) => item.project_id === projectId);
    if (!project) {
      throw new Error('DEVELOPER_PROJECT_NOT_FOUND');
    }
    return project;
  }

  private ensureWorkspace(developerId: string): DeveloperWorkspaceState {
    let state = this.memoryCache.get(developerId);
    if (!state) {
      state = {
        developer_id: developerId,
        organization_id: 'org_dev_alpha',
        projects: [
          {
            project_id: 'proj-default-dev',
            name: 'مشروع حوكمة المشتريات والخدمات',
            description: 'المشروع التطويري الرئيسي لوكلاء ومسارات المشتريات',
            environment: 'DEV',
            created_at: new Date().toISOString(),
            agents: [],
            workflows: [],
            skills: [],
            swarms: [],
          },
        ],
        byok_configs: [],
        exported_packages: [],
        artifact_lifecycle_records: [],
      };
      this.memoryCache.set(developerId, state);
      this.syncToStorage();
    }
    return state;
  }

  public async getWorkspaceState(developerId: string): Promise<DeveloperWorkspaceState> {
    return this.ensureWorkspace(developerId);
  }

  public async createProject(
    developerId: string,
    project: Omit<DeveloperProject, 'created_at'>
  ): Promise<DeveloperProject> {
    const ws = this.ensureWorkspace(developerId);
    const fullProj: DeveloperProject = {
      ...project,
      created_at: new Date().toISOString(),
      agents: project.agents || [],
      workflows: project.workflows || [],
      skills: project.skills || [],
      swarms: project.swarms || [],
    };
    ws.projects.push(fullProj);
    this.syncToStorage();
    return fullProj;
  }

  public async listProjects(developerId: string): Promise<DeveloperProject[]> {
    const ws = this.ensureWorkspace(developerId);
    return ws.projects;
  }

  public async getProject(developerId: string, projectId: string): Promise<DeveloperProject | undefined> {
    const ws = this.ensureWorkspace(developerId);
    return ws.projects.find((p) => p.project_id === projectId);
  }

  public async saveAgent(developerId: string, projectId: string, agent: AgentDraft): Promise<void> {
    const ws = this.ensureWorkspace(developerId);
    const proj = this.requireProject(ws, projectId);
    const existingIdx = proj.agents.findIndex((a) => a.agent_id === agent.agent_id);
    if (existingIdx >= 0) {
      proj.agents[existingIdx] = agent;
    } else {
      proj.agents.push(agent);
    }
    this.syncToStorage();
  }

  public async saveWorkflow(developerId: string, projectId: string, workflow: WorkflowDraft): Promise<void> {
    const ws = this.ensureWorkspace(developerId);
    const proj = this.requireProject(ws, projectId);

    const existingIdx = proj.workflows.findIndex((w) => w.workflow_id === workflow.workflow_id);
    if (existingIdx >= 0) {
      proj.workflows[existingIdx] = workflow;
    } else {
      proj.workflows.push(workflow);
    }
    this.syncToStorage();
  }

  public async saveSkill(developerId: string, projectId: string, skill: SkillDraft): Promise<void> {
    const ws = this.ensureWorkspace(developerId);
    let proj = ws.projects.find((p) => p.project_id === projectId);
    if (!proj) proj = ws.projects[0];

    const existingIdx = proj.skills.findIndex((s) => s.skill_id === skill.skill_id);
    if (existingIdx >= 0) {
      proj.skills[existingIdx] = skill;
    } else {
      proj.skills.push(skill);
    }
    this.syncToStorage();
  }

  public async saveSwarm(developerId: string, projectId: string, swarm: SwarmDraft): Promise<void> {
    const ws = this.ensureWorkspace(developerId);
    let proj = ws.projects.find((p) => p.project_id === projectId);
    if (!proj) proj = ws.projects[0];

    const existingIdx = proj.swarms.findIndex((s) => s.swarm_id === swarm.swarm_id);
    if (existingIdx >= 0) {
      proj.swarms[existingIdx] = swarm;
    } else {
      proj.swarms.push(swarm);
    }
    this.syncToStorage();
  }

  public async saveArtifactRecord(record: ArtifactLifecycleRecord): Promise<void> {
    const ws = this.ensureWorkspace(record.developer_id);
    const existingIdx = ws.artifact_lifecycle_records.findIndex((r) => r.artifact_id === record.artifact_id);
    if (existingIdx >= 0) {
      ws.artifact_lifecycle_records[existingIdx] = record;
    } else {
      ws.artifact_lifecycle_records.push(record);
    }
    this.syncToStorage();
  }

  public async getArtifactRecord(artifactId: string): Promise<ArtifactLifecycleRecord | undefined> {
    for (const ws of this.memoryCache.values()) {
      const rec = ws.artifact_lifecycle_records.find((r) => r.artifact_id === artifactId);
      if (rec) return rec;
    }
    return undefined;
  }

  public async listArtifactRecords(developerId: string): Promise<ArtifactLifecycleRecord[]> {
    const ws = this.ensureWorkspace(developerId);
    return ws.artifact_lifecycle_records;
  }
}
