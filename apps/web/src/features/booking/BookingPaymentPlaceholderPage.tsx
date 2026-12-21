import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatINR, type BookingDetailResponse } from '@celebration/shared';
import { Section } from '@/components/public/Section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { fetchBookingDetail } from './api';

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function BookingPaymentPlaceholderPage() {
  const { id = '' } = useParams<{ id: string }>();
  useDocumentTitle(`Booking Hold | ${PUBLIC_COPY.brandName}`);

  const {
    data: booking,
    isLoading,
    isError,
  } = useQuery<BookingDetailResponse>({
    queryKey: ['booking', 'detail', id],
    enabled: Boolean(id),
    queryFn: () => fetchBookingDetail(id),
  });

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!booking?.holdExpiresAt || booking.status !== 'PENDING_PAYMENT') return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [booking?.holdExpiresAt, booking?.status]);

  if (isLoading) {
    return (
      <Section>
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-48 w-full" />
        </div>
      </Section>
    );
  }

  if (isError || !booking) {
    return (
      <Section>
        <div className="mx-auto max-w-xl">
          <Card>
            <CardContent className="space-y-4 p-6 text-sm">
              <p className="text-muted-foreground">Booking not found.</p>
              <Link to="/experiences">
                <Button size="sm">Browse experiences</Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </Section>
    );
  }

  const expiresAtMs = booking.holdExpiresAt ? new Date(booking.holdExpiresAt).getTime() : 0;
  const remainingMs = expiresAtMs - nowMs;
  const isHoldExpired =
    booking.status === 'EXPIRED' ||
    (booking.status === 'PENDING_PAYMENT' && expiresAtMs > 0 && remainingMs <= 0);

  return (
    <Section>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold">Booking {booking.bookingCode}</h1>
            <p className="text-sm text-muted-foreground">{booking.experienceTitle}</p>
          </div>
          <Badge variant={isHoldExpired ? 'destructive' : 'secondary'}>
            {isHoldExpired ? 'EXPIRED' : booking.status}
          </Badge>
        </div>

        {isHoldExpired ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Hold expired</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                Your slot hold has expired and the slot has been released. Please pick a slot again
                to rebook.
              </p>
              <Link to={`/experience/${booking.experienceSlug}`}>
                <Button size="sm">Rebook this experience</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Slot Hold Active</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {booking.status === 'PENDING_PAYMENT' && booking.holdExpiresAt && (
                <div className="rounded-md border bg-muted/50 p-3">
                  <span className="text-muted-foreground">Hold expires in: </span>
                  <strong className="font-mono">{formatCountdown(remainingMs)}</strong>
                </div>
              )}

              <div className="space-y-1 text-muted-foreground">
                <p>
                  <strong>Date &amp; Time:</strong> {booking.eventDate} at {booking.startTime} IST
                </p>
                <p>
                  <strong>Package:</strong> {booking.packageNameSnapshot} (
                  {formatINR(booking.packagePricePaise)})
                </p>
                {booking.addons.length > 0 && (
                  <p>
                    <strong>Add-ons:</strong>{' '}
                    {booking.addons.map((a) => `${a.nameSnapshot} x${a.quantity}`).join(', ')}
                  </p>
                )}
                <p>
                  <strong>Address:</strong> {booking.addressLine}, {booking.area} -{' '}
                  {booking.pincode}
                </p>
              </div>

              <div className="space-y-1 border-t pt-3">
                <div className="flex justify-between">
                  <span>Total</span>
                  <span>{formatINR(booking.totalPaise)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Advance due</span>
                  <span>{formatINR(booking.advanceDuePaise)}</span>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Online payment gateway integration will be enabled in the next phase.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </Section>
  );
}
