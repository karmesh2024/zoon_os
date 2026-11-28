import { Metadata } from 'next';
import { UserAIWorkspace } from '@/components/workspace/UserAIWorkspace';

export const metadata: Metadata = {
  title: 'مساحة عمل الموظف التشغيلي | Zoon Operational Workspace',
  description: 'منصة Ask Zoon للموظف التشغيلي لتنفيذ الطلبات اليومية ومتابعة نتائج الأعمال.',
};

export default function SpecializationWorkspacePage({ params }: { params: { specialization: string } }) {
  return <UserAIWorkspace />;
}
