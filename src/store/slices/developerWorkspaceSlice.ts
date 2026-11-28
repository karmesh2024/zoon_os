/**
 * Zoon Enterprise AI OS v3.2 — Developer Workspace Redux Slice (Phase A)
 * Bridges DeveloperPlatformService with the React UI layer.
 * Manages Agents, Workflows, Skills, Swarms, Packages, and License Context state.
 *
 * File Path: src/store/slices/developerWorkspaceSlice.ts
 */

import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { DeveloperPlatformService } from '../../core/developer-platform/developer-platform-service';
import type {
  AgentDraft,
  WorkflowDraft,
  SkillDraft,
  SwarmDraft,
  ExportedPackageArtifact,
} from '../../core/developer-platform/developer-platform-service';
import type { ArtifactLifecycleRecord, DeveloperLicenseContext } from '../../core/mother-core/constitutional-contracts';
import { DeveloperEntitlementGate } from '../../core/developer-platform/developer-entitlement-gate';

// ── STATE SHAPE ────────────────────────────────────────────
export interface DeveloperWorkspaceState {
  agents: AgentDraft[];
  workflows: WorkflowDraft[];
  skills: SkillDraft[];
  swarms: SwarmDraft[];
  packages: ExportedPackageArtifact[];
  artifactRecords: ArtifactLifecycleRecord[];
  licenseContext: DeveloperLicenseContext | null;
  isLoading: boolean;
  isExporting: boolean;
  currentProjectId: string;
  error: string | null;
  lastExportedPackageId: string | null;
}

const initialState: DeveloperWorkspaceState = {
  agents: [],
  workflows: [],
  skills: [],
  swarms: [],
  packages: [],
  artifactRecords: [],
  licenseContext: null,
  isLoading: false,
  isExporting: false,
  currentProjectId: 'proj-default-dev',
  error: null,
  lastExportedPackageId: null,
};

// ── ASYNC THUNKS ───────────────────────────────────────────

/**
 * Loads all workspace data (agents, workflows, skills, swarms, packages, artifacts)
 * from DeveloperPlatformService and hydrates the Redux state.
 */
export const loadWorkspaceThunk = createAsyncThunk(
  'developerWorkspace/loadWorkspace',
  async (_, { rejectWithValue }) => {
    try {
      DeveloperPlatformService.init();
      return {
        agents: DeveloperPlatformService.listAgents(),
        workflows: DeveloperPlatformService.listWorkflows(),
        skills: DeveloperPlatformService.listSkills(),
        swarms: DeveloperPlatformService.listSwarms(),
        packages: DeveloperPlatformService.listExportedPackages(),
        artifactRecords: DeveloperPlatformService.listArtifactLifecycleRecords(),
      };
    } catch (err) {
      return rejectWithValue((err as Error).message);
    }
  }
);

/**
 * Loads or constructs the developer's license context.
 * In DEV_MODE, returns a default development license.
 * In production, this will fetch from Mother Core API.
 */
export const loadLicenseContextThunk = createAsyncThunk(
  'developerWorkspace/loadLicenseContext',
  async (developerId: string, { rejectWithValue }) => {
    try {
      // DEV_MODE: Return default dev license
      // PRODUCTION: Replace with Mother Core API call
      const license = DeveloperEntitlementGate.getDefaultDevLicense(developerId);
      DeveloperPlatformService.setLicenseContext(license);
      return license;
    } catch (err) {
      return rejectWithValue((err as Error).message);
    }
  }
);

/**
 * Saves a new or updated agent via DeveloperPlatformService.
 * Enforces Entitlement Gate (BUILD right) before saving.
 */
export const saveAgentThunk = createAsyncThunk(
  'developerWorkspace/saveAgent',
  async (agent: Omit<AgentDraft, 'created_at'> & { created_at?: string }, { rejectWithValue }) => {
    try {
      return DeveloperPlatformService.saveAgent(agent);
    } catch (err) {
      return rejectWithValue((err as Error).message);
    }
  }
);

/**
 * Saves a new or updated workflow via DeveloperPlatformService.
 */
export const saveWorkflowThunk = createAsyncThunk(
  'developerWorkspace/saveWorkflow',
  async (workflow: Omit<WorkflowDraft, 'created_at'> & { created_at?: string }, { rejectWithValue }) => {
    try {
      return DeveloperPlatformService.saveWorkflow(workflow);
    } catch (err) {
      return rejectWithValue((err as Error).message);
    }
  }
);

/**
 * Saves a new or updated swarm via DeveloperPlatformService.
 */
export const saveSwarmThunk = createAsyncThunk(
  'developerWorkspace/saveSwarm',
  async (swarm: Omit<SwarmDraft, 'created_at'> & { created_at?: string }, { rejectWithValue }) => {
    try {
      return DeveloperPlatformService.saveSwarm(swarm);
    } catch (err) {
      return rejectWithValue((err as Error).message);
    }
  }
);

/**
 * Exports an agent package with real SHA-256 and Ed25519 signing.
 * Enforces Entitlement Gate (EXPORT right) before exporting.
 */
export const exportArtifactThunk = createAsyncThunk(
  'developerWorkspace/exportArtifact',
  async (
    params: { agentId: string; packageName: string; version?: string; ttlDays?: number },
    { rejectWithValue }
  ) => {
    try {
      const pkg = await DeveloperPlatformService.exportAgentPackage(params);
      return {
        pkg,
        artifactRecords: DeveloperPlatformService.listArtifactLifecycleRecords(),
        packages: DeveloperPlatformService.listExportedPackages(),
      };
    } catch (err) {
      return rejectWithValue((err as Error).message);
    }
  }
);

// ── SLICE ──────────────────────────────────────────────────

const developerWorkspaceSlice = createSlice({
  name: 'developerWorkspace',
  initialState,
  reducers: {
    /**
     * Clears error state
     */
    clearError(state) {
      state.error = null;
    },

    /**
     * Sets the current active project ID
     */
    setCurrentProjectId(state, action: PayloadAction<string>) {
      state.currentProjectId = action.payload;
    },

    /**
     * Sets license context directly (e.g. when Mother Core pushes an update)
     */
    setLicenseContext(state, action: PayloadAction<DeveloperLicenseContext>) {
      state.licenseContext = action.payload;
    },
  },

  extraReducers: (builder) => {
    // ── loadWorkspaceThunk ──
    builder
      .addCase(loadWorkspaceThunk.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loadWorkspaceThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        state.agents = action.payload.agents;
        state.workflows = action.payload.workflows;
        state.skills = action.payload.skills;
        state.swarms = action.payload.swarms;
        state.packages = action.payload.packages;
        state.artifactRecords = action.payload.artifactRecords;
      })
      .addCase(loadWorkspaceThunk.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // ── loadLicenseContextThunk ──
    builder
      .addCase(loadLicenseContextThunk.fulfilled, (state, action) => {
        state.licenseContext = action.payload;
      })
      .addCase(loadLicenseContextThunk.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    // ── saveAgentThunk ──
    builder
      .addCase(saveAgentThunk.pending, (state) => {
        state.error = null;
      })
      .addCase(saveAgentThunk.fulfilled, (state, action) => {
        const idx = state.agents.findIndex((a) => a.agent_id === action.payload.agent_id);
        if (idx >= 0) {
          state.agents[idx] = action.payload;
        } else {
          state.agents.push(action.payload);
        }
      })
      .addCase(saveAgentThunk.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    // ── saveWorkflowThunk ──
    builder
      .addCase(saveWorkflowThunk.fulfilled, (state, action) => {
        const idx = state.workflows.findIndex((w) => w.workflow_id === action.payload.workflow_id);
        if (idx >= 0) {
          state.workflows[idx] = action.payload;
        } else {
          state.workflows.push(action.payload);
        }
      })
      .addCase(saveWorkflowThunk.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    // ── saveSwarmThunk ──
    builder
      .addCase(saveSwarmThunk.fulfilled, (state, action) => {
        const idx = state.swarms.findIndex((s) => s.swarm_id === action.payload.swarm_id);
        if (idx >= 0) {
          state.swarms[idx] = action.payload;
        } else {
          state.swarms.push(action.payload);
        }
      })
      .addCase(saveSwarmThunk.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    // ── exportArtifactThunk ──
    builder
      .addCase(exportArtifactThunk.pending, (state) => {
        state.isExporting = true;
        state.error = null;
      })
      .addCase(exportArtifactThunk.fulfilled, (state, action) => {
        state.isExporting = false;
        state.packages = action.payload.packages;
        state.artifactRecords = action.payload.artifactRecords;
        state.lastExportedPackageId = action.payload.pkg.package_id;
      })
      .addCase(exportArtifactThunk.rejected, (state, action) => {
        state.isExporting = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, setCurrentProjectId, setLicenseContext } = developerWorkspaceSlice.actions;

export default developerWorkspaceSlice.reducer;

// ── SELECTORS ──────────────────────────────────────────────

export const selectAgents = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.agents;

export const selectWorkflows = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.workflows;

export const selectSkills = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.skills;

export const selectSwarms = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.swarms;

export const selectPackages = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.packages;

export const selectArtifactRecords = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.artifactRecords;

export const selectLicenseContext = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.licenseContext;

export const selectIsLoading = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.isLoading;

export const selectIsExporting = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.isExporting;

export const selectWorkspaceError = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.error;

export const selectLastExportedPackageId = (state: { developerWorkspace: DeveloperWorkspaceState }) =>
  state.developerWorkspace.lastExportedPackageId;

/**
 * Derived entitlement selector — computes distribution rights from current license context
 */
export const selectEntitlements = (state: { developerWorkspace: DeveloperWorkspaceState }) => {
  const license = state.developerWorkspace.licenseContext;
  if (!license) {
    return { canBuild: false, canExport: false, canPublish: false, canTestSandbox: false, isActive: false };
  }
  return {
    canBuild: license.distribution_rights.can_build && license.license_status === 'ACTIVE',
    canExport: license.distribution_rights.can_export && (license.license_status === 'ACTIVE' || license.license_status === 'GRACE'),
    canPublish: license.distribution_rights.can_publish && license.license_status === 'ACTIVE',
    canTestSandbox: license.distribution_rights.can_test_sandbox,
    isActive: license.license_status === 'ACTIVE' || license.license_status === 'GRACE',
    planTier: license.plan_tier,
    licenseStatus: license.license_status,
  };
};
