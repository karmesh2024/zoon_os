import { PlatformOrganizationRegistry } from '@/domains/mother-core/PlatformOrganizationRegistry';
import { OrganizationCreationPreview } from '@/domains/mother-core/OrganizationCreationPreview';

export default function MotherCoreOrganizationsPage() {
  return (
    <div className="min-h-screen bg-slate-950">
      <PlatformOrganizationRegistry />
      <OrganizationCreationPreview />
    </div>
  );
}
