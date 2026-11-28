import { Metadata } from 'next';
import { CustomerConnectionStudio } from '@/domains/bd-connect/CustomerConnectionStudio';

export const metadata: Metadata = {
  title: 'BD-CONNECT — حوكمة اتصالات أنظمة العميل | Zoon Enterprise AI OS',
  description: 'بوابة تفويض وسحب صلاحيات الوصول للأنظمة المؤسسية (SAP, Workday, Oracle) الحصرية لمالك الأعمال.',
};

export default function CustomerConnectPage() {
  return <CustomerConnectionStudio />;
}
