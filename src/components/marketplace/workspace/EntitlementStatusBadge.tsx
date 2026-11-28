/**
 * Zoon Enterprise AI OS v3.2 — EntitlementStatusBadge Component
 * Real-time Sovereign License & Entitlement Status Indicator for Workspace Studios
 *
 * File Path: src/components/marketplace/workspace/EntitlementStatusBadge.tsx
 */

'use client';

import React from 'react';
import { useSelector } from 'react-redux';
import { selectEntitlements, selectLicenseContext } from '../../../store/slices/developerWorkspaceSlice';

export const EntitlementStatusBadge: React.FC = () => {
  const entitlements = useSelector(selectEntitlements);
  const licenseContext = useSelector(selectLicenseContext);

  const status = entitlements.licenseStatus || 'ACTIVE';
  const tier = entitlements.planTier || 'PROFESSIONAL';

  const statusColors = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    GRACE: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    SUSPENDED: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
    EXPIRED: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
    REVOKED: 'bg-red-950 text-red-400 border-red-800',
  };

  const currentBadgeColor = statusColors[status as keyof typeof statusColors] || statusColors.ACTIVE;

  return (
    <div className="flex items-center gap-3 px-3.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs shadow-inner">
      {/* Mother Core Authority Indicator */}
      <div className="flex items-center gap-1.5">
        <span className="relative flex h-2 w-2">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              status === 'ACTIVE' ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          ></span>
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          ></span>
        </span>
        <span className="text-slate-400 font-medium">Mother Core:</span>
      </div>

      {/* Plan Tier Badge */}
      <span className="px-2 py-0.5 rounded font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
        {tier}
      </span>

      {/* Status Badge */}
      <span className={`px-2 py-0.5 rounded font-mono font-medium border ${currentBadgeColor}`}>
        {status}
      </span>

      {/* Entitlement Capability Matrix */}
      <div className="hidden sm:flex items-center gap-2 border-l border-slate-800 pl-3 text-[11px] text-slate-400">
        <span className={entitlements.canBuild ? 'text-emerald-400' : 'text-slate-600 line-through'}>
          Build {entitlements.canBuild ? '✓' : '✗'}
        </span>
        <span className={entitlements.canExport ? 'text-emerald-400' : 'text-slate-600 line-through'}>
          Export {entitlements.canExport ? '✓' : '✗'}
        </span>
        <span className={entitlements.canPublish ? 'text-emerald-400' : 'text-slate-600 line-through'}>
          Publish {entitlements.canPublish ? '✓' : '✗'}
        </span>
      </div>
    </div>
  );
};

export default EntitlementStatusBadge;
