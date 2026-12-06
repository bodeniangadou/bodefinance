'use client';
import { PageHeader } from '@/components/ui';
import { TransactionList } from '@/components/transactions';
export default function Page() {
  return <><PageHeader title="Opérations" sub="Tout ce qui entre, sort et se déplace" /><TransactionList title="Toutes les opérations" storageKey="operations" /></>;
}
