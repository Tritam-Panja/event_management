import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  formatINR,
  type BookingCreateInput,
  type BookingSelection,
  type PricingQuoteResponse,
} from '@celebration/shared';
import { ApiClientError } from '@/api/client';
import { Section } from '@/components/public/Section';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { CustomerLoginForm } from '@/features/customer/CustomerLoginForm';
import { clearBookingDraft, loadBookingDraft } from '@/features/customer/bookingDraft';
import { useCustomer, useCustomerAddresses } from '@/features/customer/useCustomer';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { createBooking, fetchPricingQuote, validateCoupon } from './api';

interface CheckoutLocationState {
  selection?: BookingSelection;
  experienceTitle?: string;
  experienceSlug?: string;
}

export function CheckoutPage() {
  useDocumentTitle(`Checkout | ${PUBLIC_COPY.brandName}`);
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as CheckoutLocationState | null) ?? null;

  const selection = useMemo<BookingSelection | null>(
    () => state?.selection ?? loadBookingDraft(),
    [state?.selection],
  );

  const { customer, isLoading: loadingCustomer } = useCustomer();
  const { addresses, isLoading: loadingAddresses } = useCustomerAddresses(Boolean(customer));

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  // Regenerate idempotency key if the underlying booking selection changes
  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, [selection?.experienceId, selection?.packageId, selection?.slotId, selection?.pincode]);

  const [addressMode, setAddressMode] = useState<'saved' | 'new'>('new');
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState(selection?.pincode ?? '');

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [occasion, setOccasion] = useState('');
  const [specialNote, setSpecialNote] = useState('');

  const [couponInput, setCouponInput] = useState(selection?.couponCode ?? '');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [slotTakenError, setSlotTakenError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!customer) return;
    if (!contactName && customer.name) setContactName(customer.name);
    if (!contactEmail && customer.email) setContactEmail(customer.email);
  }, [customer, contactName, contactEmail]);

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      const matching = addresses.find((a) => a.pincode === selection?.pincode && a.isDefault)
        ?? addresses.find((a) => a.isDefault)
        ?? addresses[0];
      if (matching) {
        setAddressMode('saved');
        setSelectedAddressId(matching.id);
        setPincode(matching.pincode);
      }
    }
  }, [addresses, selectedAddressId, selection?.pincode]);

  const effectivePincode = useMemo(() => {
    if (addressMode === 'saved' && selectedAddressId) {
      return addresses.find((a) => a.id === selectedAddressId)?.pincode ?? pincode;
    }
    return pincode;
  }, [addressMode, selectedAddressId, addresses, pincode]);

  const {
    data: quote,
    isLoading: loadingQuote,
    error: quoteError,
    refetch: refetchQuote,
  } = useQuery<PricingQuoteResponse>({
    queryKey: [
      'checkout',
      'quote',
      selection?.experienceId,
      selection?.packageId,
      selection?.addonIds,
      effectivePincode,
      appliedCoupon,
    ],
    enabled: Boolean(selection && /^\d{6}$/.test(effectivePincode)),
    queryFn: () =>
      fetchPricingQuote({
        experienceId: selection!.experienceId,
        packageId: selection!.packageId,
        addonIds: selection!.addonIds,
        pincode: effectivePincode,
        ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
      }),
  });

  if (loadingCustomer) {
    return (
      <Section>
        <div className="mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-64 w-full" />
        </div>
      </Section>
    );
  }

  if (!selection) {
    return (
      <Section>
        <div className="mx-auto max-w-xl">
          <Card>
            <CardContent className="space-y-4 p-6 text-sm">
              <p className="text-muted-foreground">
                No active booking selection found. Please pick an experience, package, and time
                slot first.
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

  const handleApplyCoupon = async () => {
    setCouponError(null);
    const trimmed = couponInput.trim();
    if (!trimmed) {
      setAppliedCoupon(null);
      return;
    }
    setCheckingCoupon(true);
    try {
      const res = await validateCoupon({
        experienceId: selection.experienceId,
        packageId: selection.packageId,
        addonIds: selection.addonIds,
        couponCode: trimmed,
      });
      setAppliedCoupon(res.code);
      setCouponInput(res.code);
      toast.success(res.message);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Coupon is invalid or not applicable');
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSlotTakenError(false);

    if (!customer) {
      setSubmitError('Please verify your mobile number to continue.');
      return;
    }

    if (!/^\d{6}$/.test(effectivePincode)) {
      setSubmitError('Please enter a valid 6-digit Mumbai pincode.');
      return;
    }

    const payload: BookingCreateInput = {
      experienceId: selection.experienceId,
      packageId: selection.packageId,
      slotId: selection.slotId,
      addonIds: selection.addonIds,
      ...(addressMode === 'saved' && selectedAddressId
        ? { addressId: selectedAddressId }
        : {
            addressLine: addressLine.trim(),
            area: area.trim(),
            ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
          }),
      pincode: effectivePincode,
      contactName: contactName.trim(),
      ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
      ...(recipientName.trim() ? { recipientName: recipientName.trim() } : {}),
      ...(occasion.trim() ? { occasion: occasion.trim() } : {}),
      ...(specialNote.trim() ? { specialNote: specialNote.trim() } : {}),
      customisationAnswers: selection.customisationAnswers,
      ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
      ...(quote ? { expectedTotalPaise: quote.totalPaise } : {}),
    };

    setIsSubmitting(true);
    try {
      const { booking } = await createBooking(payload, idempotencyKey);
      clearBookingDraft();
      navigate(`/bookings/${booking.id}/pay`, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          const details = err.details as { quote?: PricingQuoteResponse } | undefined;
          if (details?.quote) {
            void refetchQuote();
            setSubmitError('The price has been updated. Please review the new total and try again.');
          } else if (err.message.toLowerCase().includes('slot')) {
            setSlotTakenError(true);
            setSubmitError(err.message);
          } else {
            setSubmitError(err.message);
          }
        } else {
          setSubmitError(err.message);
        }
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Unable to create booking.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Section>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">
            {state?.experienceTitle ? `Checkout — ${state.experienceTitle}` : 'Checkout'}
          </h1>
          {state?.experienceSlug && (
            <Link to={`/experience/${state.experienceSlug}`} className="text-sm underline">
              Change slot or package
            </Link>
          )}
        </div>

        {!customer ? (
          <Card>
            <CardContent className="max-w-md p-6">
              <CustomerLoginForm
                title="Verify your mobile number to continue"
                description="Sign in with a 6-digit OTP so we can hold your slot and link this booking to your account."
                onSuccess={() => {
                  toast.success('Mobile number verified');
                }}
              />
            </CardContent>
          </Card>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {submitError && (
                <div
                  role="alert"
                  className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  <p>{submitError}</p>
                  {slotTakenError && (
                    <Link
                      to={
                        state?.experienceSlug
                          ? `/experience/${state.experienceSlug}`
                          : '/experiences'
                      }
                    >
                      <Button type="button" variant="outline" size="sm">
                        Pick another time slot
                      </Button>
                    </Link>
                  )}
                </div>
              )}

              {/* Address */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Event Address (Mumbai)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!loadingAddresses && addresses.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex gap-3 text-sm">
                        <label className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="addressMode"
                            checked={addressMode === 'saved'}
                            onChange={() => setAddressMode('saved')}
                          />
                          Saved address
                        </label>
                        <label className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="addressMode"
                            checked={addressMode === 'new'}
                            onChange={() => setAddressMode('new')}
                          />
                          New address
                        </label>
                      </div>

                      {addressMode === 'saved' && (
                        <div className="space-y-2">
                          {addresses.map((addr) => (
                            <label
                              key={addr.id}
                              className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm"
                            >
                              <input
                                type="radio"
                                name="savedAddressId"
                                checked={selectedAddressId === addr.id}
                                onChange={() => setSelectedAddressId(addr.id)}
                              />
                              <div>
                                <div className="font-medium">{addr.label}</div>
                                <div className="text-muted-foreground">
                                  {addr.line1}
                                  {addr.line2 ? `, ${addr.line2}` : ''}, {addr.area} -{' '}
                                  {addr.pincode}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {addressMode === 'new' && (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label htmlFor="chk-address-line">Flat / Building / Street</Label>
                        <Input
                          id="chk-address-line"
                          required
                          value={addressLine}
                          onChange={(e) => setAddressLine(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="chk-landmark">Landmark (optional)</Label>
                        <Input
                          id="chk-landmark"
                          value={landmark}
                          onChange={(e) => setLandmark(e.target.value)}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label htmlFor="chk-area">Area</Label>
                          <Input
                            id="chk-area"
                            required
                            value={area}
                            onChange={(e) => setArea(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="chk-pincode">Pincode</Label>
                          <Input
                            id="chk-pincode"
                            required
                            maxLength={6}
                            inputMode="numeric"
                            value={pincode}
                            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Contact & Celebration Details */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Contact &amp; Celebration Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="chk-contact-name">Your Name</Label>
                      <Input
                        id="chk-contact-name"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="chk-contact-email">Email (optional)</Label>
                      <Input
                        id="chk-contact-email"
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="chk-recipient">Recipient Name (optional)</Label>
                      <Input
                        id="chk-recipient"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="chk-occasion">Occasion (optional)</Label>
                      <Input
                        id="chk-occasion"
                        placeholder="e.g. Birthday, Anniversary"
                        value={occasion}
                        onChange={(e) => setOccasion(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="chk-note">Special Note (optional)</Label>
                    <Textarea
                      id="chk-note"
                      rows={3}
                      value={specialNote}
                      onChange={(e) => setSpecialNote(e.target.value)}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Summary & Coupon */}
            <div className="space-y-4 lg:col-span-5">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Coupon &amp; Price Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="space-y-2">
                    <Label htmlFor="chk-coupon">Promo code</Label>
                    <div className="flex gap-2">
                      <Input
                        id="chk-coupon"
                        placeholder="Enter coupon code"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={checkingCoupon}
                        onClick={() => void handleApplyCoupon()}
                      >
                        {checkingCoupon ? 'Applying...' : 'Apply'}
                      </Button>
                    </div>
                    {appliedCoupon && (
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Applied: {appliedCoupon}</span>
                        <button
                          type="button"
                          className="underline"
                          onClick={() => {
                            setAppliedCoupon(null);
                            setCouponInput('');
                            setCouponError(null);
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    {couponError && <p className="text-xs text-destructive">{couponError}</p>}
                  </div>

                  {quoteError && (
                    <p className="text-xs text-destructive">
                      {quoteError instanceof Error ? quoteError.message : 'Unable to calculate quote'}
                    </p>
                  )}

                  {loadingQuote ? (
                    <Skeleton className="h-28 w-full" />
                  ) : quote ? (
                    <div className="space-y-2 border-t pt-3">
                      <div className="flex justify-between">
                        <span>Package</span>
                        <span>{formatINR(quote.packagePricePaise)}</span>
                      </div>
                      {quote.addonsTotalPaise > 0 && (
                        <div className="flex justify-between">
                          <span>Add-ons</span>
                          <span>{formatINR(quote.addonsTotalPaise)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Travel charge</span>
                        <span>
                          {quote.travelChargePaise === 0
                            ? 'Free'
                            : formatINR(quote.travelChargePaise)}
                        </span>
                      </div>
                      {quote.discountPaise > 0 && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Coupon discount</span>
                          <span>-{formatINR(quote.discountPaise)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t pt-2 font-semibold">
                        <span>Total</span>
                        <span>{formatINR(quote.totalPaise)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Advance payable now</span>
                        <span>{formatINR(quote.advanceDuePaise)}</span>
                      </div>
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isSubmitting || loadingQuote || !quote || Boolean(quoteError)}
                  >
                    {isSubmitting ? 'Reserving slot...' : 'Confirm & Hold Slot'}
                  </Button>
                </CardContent>
              </Card>
            </div>
          </form>
        )}
      </div>
    </Section>
  );
}
