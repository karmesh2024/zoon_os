import { Metadata } from 'next';
import { UserAIWorkspace } from '@/components/workspace/UserAIWorkspace';

export const metadata: Metadata = {
  title: 'بيئة عمل المستخدم النهائي التشغيلي | Zoon Enterprise AI OS',
  description: 'منصة تفاعل الموظف مع وكلاء الذكاء الاصطناعي والمشاركة في الاعتمادات والمهام اليومية.',
};

export default function WorkspacePage() {
  return <UserAIWorkspace />;
}
