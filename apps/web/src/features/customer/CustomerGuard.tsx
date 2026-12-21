import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Section } from '@/components/public/Section';
import { Skeleton } from '@/components/ui/skeleton';
import { useCustomer } from './useCustomer';

export function CustomerGuard({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { customer, isLoading } = useCustomer();

  if (isLoading) {
    return (
      <Section>
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      </Section>
    );
  }

  if (!customer) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <>{children}</>;
}
