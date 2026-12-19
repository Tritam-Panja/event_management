import { useQuery } from '@tanstack/react-query';
import {
  formatINR,
  IST_TIMEZONE,
  publicOffersResponseSchema,
  type PublicOffersResponse,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';
import { Section } from '@/components/public/Section';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';

function formatISTDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    dateStyle: 'medium',
  }).format(new Date(iso));
}

export default function OffersPage() {
  useDocumentTitle(`Offers & Coupons | ${PUBLIC_COPY.brandName}`);

  const { data, isLoading, isError } = useQuery<PublicOffersResponse>({
    queryKey: ['public', 'offers'],
    queryFn: async () => {
      const raw = await apiFetch<PublicOffersResponse>('/api/public/offers');
      return publicOffersResponseSchema.parse(raw);
    },
  });

  const offers = data?.offers ?? [];

  return (
    <Section title="Current Offers">
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : isError ? (
        <p className="text-sm text-destructive">Unable to load offers right now.</p>
      ) : offers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active offers available right now.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => {
            const discountText =
              offer.discountType === 'PERCENT'
                ? `${offer.value}% off${
                    offer.maxDiscountPaise !== null
                      ? ` (up to ${formatINR(offer.maxDiscountPaise)})`
                      : ''
                  }`
                : `${formatINR(offer.value)} flat off`;

            return (
              <Card key={offer.code}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span>{discountText}</span>
                    <Badge variant="secondary">{offer.code}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm text-muted-foreground">
                  <div>Minimum order: {formatINR(offer.minOrderPaise)}</div>
                  {offer.expiresAt && <div>Valid until: {formatISTDate(offer.expiresAt)}</div>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </Section>
  );
}
