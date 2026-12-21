import { Link } from 'react-router-dom';
import { Section } from '@/components/public/Section';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function CustomerBookingsPage() {
  useDocumentTitle(`My Bookings | ${PUBLIC_COPY.brandName}`);

  return (
    <Section>
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">My Bookings</h1>
          <Link to="/account/profile">
            <Button variant="outline" size="sm">
              My Profile
            </Button>
          </Link>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bookings coming soon</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              Your confirmed celebration bookings will appear here once the booking and payment
              checkout flow is enabled.
            </p>
            <Link to="/experiences">
              <Button size="sm">Browse experiences</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
