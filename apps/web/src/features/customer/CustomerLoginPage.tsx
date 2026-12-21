import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Section } from '@/components/public/Section';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { CustomerLoginForm } from './CustomerLoginForm';
import { getSafeRedirectPath } from './redirectSafe';
import { useCustomer } from './useCustomer';

export function CustomerLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { customer, isLoading } = useCustomer();

  useDocumentTitle(`Sign In | ${PUBLIC_COPY.brandName}`);

  const rawFrom = (location.state as { from?: unknown } | null)?.from;
  const redirectTo = getSafeRedirectPath(rawFrom);

  useEffect(() => {
    if (!isLoading && customer) {
      navigate(redirectTo, { replace: true });
    }
  }, [customer, isLoading, navigate, redirectTo]);

  return (
    <Section>
      <div className="mx-auto max-w-md py-8">
        <Card>
          <CardContent className="p-6">
            <CustomerLoginForm
              onSuccess={() => {
                navigate(redirectTo, { replace: true });
              }}
            />
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
