import { Link } from 'react-router-dom';
import { Section } from '@/components/public/Section';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { loadBookingDraft } from './bookingDraft';
import { CustomerLoginForm } from './CustomerLoginForm';
import { useCustomer } from './useCustomer';

export function CheckoutPlaceholderPage() {
  useDocumentTitle(`Checkout | ${PUBLIC_COPY.brandName}`);

  const { customer, isLoading } = useCustomer();
  const draft = loadBookingDraft();

  if (isLoading) {
    return (
      <Section>
        <div className="mx-auto max-w-xl space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-48 w-full" />
        </div>
      </Section>
    );
  }

  return (
    <Section>
      <div className="mx-auto max-w-xl space-y-6">
        <h1 className="text-2xl font-semibold">Checkout</h1>

        {draft ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Selected Experience Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              <p>Pincode: {draft.pincode ?? 'Not set'}</p>
              <p>Add-ons selected: {draft.addonIds.length}</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No active booking selection found.{' '}
              <Link to="/experiences" className="underline">
                Browse experiences
              </Link>
            </CardContent>
          </Card>
        )}

        {!customer ? (
          <Card>
            <CardContent className="p-6">
              <CustomerLoginForm
                title="Verify your mobile number to continue"
                description="Sign in with a 6-digit OTP so we can link this booking to your account."
                onSuccess={() => {
                  // useCustomer query cache updates automatically
                }}
              />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Signed in as +91 {customer.phone}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                Your phone is verified and your booking selection is preserved. Address selection
                and online payment will be enabled in the checkout &amp; payment phase.
              </p>
              <Link to="/experiences">
                <Button variant="outline" size="sm">
                  Back to experiences
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </Section>
  );
}
