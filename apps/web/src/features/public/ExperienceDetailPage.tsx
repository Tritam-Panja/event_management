import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  bookingSelectionSchema,
  buildCustomisationAnswersSchema,
  formatINR,
  publicExperienceDetailResponseSchema,
  serviceAreaCheckQuerySchema,
  type BookingSelection,
  type PricingQuoteResponse,
  type PublicExperienceDetailResponse,
  type ServiceAreaCheckResponse,
} from '@celebration/shared';
import { apiFetch, buildApiUrl } from '@/api/client';
import { buildWhatsAppHref } from '@/components/public/CategoryTileGrid';
import { Section } from '@/components/public/Section';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';
import { getEarliestBookableDateIST, isDateDisabledIST, toISTDateString } from './istDate';
import { USE_BOOKING_STUBS } from './stubs/config';
import { checkServiceAreaPincode } from './stubs/pincodeStub';
import { fetchPricingQuote } from './stubs/quoteStub';
import { fetchExperienceSlots } from './stubs/slotsStub';

export function ExperienceDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const bookingPanelRef = useRef<HTMLDivElement | null>(null);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [packageId, setPackageId] = useState('');
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [pincodeInput, setPincodeInput] = useState('');
  const [pincodeResult, setPincodeResult] = useState<ServiceAreaCheckResponse | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [checkingPincode, setCheckingPincode] = useState(false);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [slotId, setSlotId] = useState('');
  const [customisationAnswers, setCustomisationAnswers] = useState<Record<string, string>>({});

  const {
    data: exp,
    isLoading,
    isError,
    refetch,
  } = useQuery<PublicExperienceDetailResponse>({
    queryKey: ['public', 'experience', slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const raw = await apiFetch<PublicExperienceDetailResponse>(
        `/api/public/experience/${encodeURIComponent(slug)}`,
      );
      return publicExperienceDetailResponseSchema.parse(raw);
    },
  });

  useDocumentTitle(
    exp ? exp.seoTitle || `${exp.title} | ${PUBLIC_COPY.brandName}` : PUBLIC_COPY.brandName,
  );

  // Initialize default package & customisation keys when experience loads
  useEffect(() => {
    if (!exp) return;
    setSelectedImageIdx(0);
    setPackageId(exp.packages[0]?.id ?? '');
    setAddonIds([]);
    setSlotId('');
    const initialAnswers: Record<string, string> = {};
    for (const field of exp.customisationFields) {
      initialAnswers[field.key] = '';
    }
    setCustomisationAnswers(initialAnswers);
  }, [exp]);

  const earliestDateIST = useMemo(
    () => getEarliestBookableDateIST(exp?.effectiveMinLeadHours ?? 6),
    [exp?.effectiveMinLeadHours],
  );

  const selectedDateStr = selectedDate ? toISTDateString(selectedDate) : '';

  const slotsEndStr = useMemo(() => {
    const d = new Date(`${earliestDateIST}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 30);
    return d.toISOString().slice(0, 10);
  }, [earliestDateIST]);

  const { data: slotsData } = useQuery({
    queryKey: ['public', 'slots', exp?.id, earliestDateIST, slotsEndStr],
    enabled: Boolean(exp?.id) && USE_BOOKING_STUBS,
    queryFn: () => fetchExperienceSlots(exp!.id, earliestDateIST, slotsEndStr),
  });

  const daySlots = useMemo(() => {
    if (!slotsData || !selectedDateStr) return [];
    return slotsData.slots.filter((s) => s.slotDate === selectedDateStr && !s.isBlocked);
  }, [slotsData, selectedDateStr]);

  const selectedPackage = useMemo(
    () => exp?.packages.find((p) => p.id === packageId) ?? null,
    [exp, packageId],
  );

  const selectedAddonPrices = useMemo(() => {
    if (!exp) return [];
    return exp.addons.filter((a) => addonIds.includes(a.id)).map((a) => a.pricePaise);
  }, [exp, addonIds]);

  const { data: quote } = useQuery<PricingQuoteResponse>({
    queryKey: [
      'public',
      'quote',
      exp?.id,
      packageId,
      addonIds,
      pincodeResult?.serviceable ? pincodeResult.travelChargePaise : 0,
    ],
    enabled: Boolean(exp && selectedPackage) && USE_BOOKING_STUBS,
    queryFn: () =>
      fetchPricingQuote({
        packagePricePaise: selectedPackage!.pricePaise,
        addonPricesPaise: selectedAddonPrices,
        travelChargePaise: pincodeResult?.serviceable ? (pincodeResult.travelChargePaise ?? 0) : 0,
      }),
  });

  const customisationSchema = useMemo(
    () => buildCustomisationAnswersSchema(exp?.customisationFields ?? []),
    [exp?.customisationFields],
  );

  const customisationValidation = useMemo(
    () => customisationSchema.safeParse(customisationAnswers),
    [customisationSchema, customisationAnswers],
  );

  const missingItems = useMemo(() => {
    const missing: string[] = [];
    if (!selectedPackage) missing.push('a package');
    if (!pincodeResult || !pincodeResult.serviceable) missing.push('a serviceable pincode');
    if (!slotId) missing.push('a date and time slot');
    if (!customisationValidation.success) missing.push('required customisation details');
    return missing;
  }, [selectedPackage, pincodeResult, slotId, customisationValidation.success]);

  const canBookNow = USE_BOOKING_STUBS && missingItems.length === 0;

  const handlePincodeCheck = async () => {
    setPincodeError(null);
    const parsed = serviceAreaCheckQuerySchema.safeParse({ pincode: pincodeInput });
    if (!parsed.success) {
      setPincodeResult(null);
      setPincodeError(parsed.error.issues[0]?.message ?? 'Enter a valid 6-digit pincode');
      return;
    }

    setCheckingPincode(true);
    try {
      const res = await checkServiceAreaPincode(parsed.data.pincode);
      setPincodeResult(res);
    } catch (err) {
      setPincodeError(err instanceof Error ? err.message : 'Pincode check failed');
    } finally {
      setCheckingPincode(false);
    }
  };

  const handleBookNow = () => {
    if (!exp || !canBookNow || !pincodeResult) return;
    const selection: BookingSelection = bookingSelectionSchema.parse({
      experienceId: exp.id,
      packageId,
      addonIds,
      slotId,
      pincode: pincodeResult.pincode,
      customisationAnswers: customisationValidation.success ? customisationValidation.data : {},
    });
    navigate('/checkout', { state: { selection, experienceTitle: exp.title, quote } });
  };

  if (isLoading) {
    return (
      <Section>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Skeleton className="aspect-[4/3] w-full" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </Section>
    );
  }

  if (isError || !exp) {
    return (
      <Section>
        <Card>
          <CardContent className="flex items-center justify-between p-6 text-sm">
            <span>Unable to load this experience.</span>
            <div className="space-x-2">
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
              <Link to="/experiences">
                <Button size="sm">Browse experiences</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </Section>
    );
  }

  const mainImage = exp.images[selectedImageIdx] ?? exp.images[0] ?? null;
  const currentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${location.pathname}`
      : `/experience/${exp.slug}`;
  const whatsappHref = exp.goodToKnow.whatsappNumber
    ? buildWhatsAppHref(
        exp.goodToKnow.whatsappNumber,
        currentUrl,
        `Hi! I want to enquire about "${exp.title}"`,
      )
    : null;

  const badgeLabel =
    exp.badge === 'HOT_SELLER'
      ? 'Hot Seller'
      : exp.badge === 'EXCLUSIVE'
        ? 'Exclusive'
        : null;

  const displayPricePaise = quote?.totalPaise ?? selectedPackage?.pricePaise ?? exp.basePricePaise;

  return (
    <div className="pb-20 md:pb-0">
      <Section>
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted-foreground">
          <Link to="/" className="hover:underline">
            Home
          </Link>
          {exp.categories[0] && (
            <>
              {' / '}
              <Link to={`/experiences/${exp.categories[0].slug}`} className="hover:underline">
                {exp.categories[0].name}
              </Link>
            </>
          )}
          {' / '}
          <span className="text-foreground">{exp.title}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left column: Gallery + Info + Content sections */}
          <div className="space-y-8 lg:col-span-7">
            {/* Gallery: main image + row of thumbnails */}
            <div className="space-y-3">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border bg-muted">
                {mainImage ? (
                  <img
                    src={buildApiUrl(mainImage.url)}
                    srcSet={
                      mainImage.thumbUrl
                        ? `${buildApiUrl(mainImage.thumbUrl)} 400w, ${buildApiUrl(mainImage.url)} 1600w`
                        : undefined
                    }
                    sizes="(max-width: 1024px) 100vw, 58vw"
                    alt={mainImage.altText || exp.title}
                    width={800}
                    height={600}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                    No image available
                  </div>
                )}
              </div>

              {exp.images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Gallery thumbnails">
                  {exp.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      aria-label={`View image ${idx + 1}`}
                      className={`shrink-0 overflow-hidden rounded border ${
                        idx === selectedImageIdx ? 'ring-2 ring-primary' : 'opacity-80'
                      }`}
                    >
                      <img
                        src={buildApiUrl(img.thumbUrl || img.url)}
                        alt={img.altText || `${exp.title} thumbnail ${idx + 1}`}
                        width={96}
                        height={72}
                        loading="lazy"
                        className="h-18 w-24 object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Header Info */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{exp.locationLabel}</Badge>
                {badgeLabel && <Badge variant="secondary">{badgeLabel}</Badge>}
              </div>
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{exp.title}</h1>
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-xl font-bold">{formatINR(exp.basePricePaise)}</span>
                {exp.compareAtPricePaise !== null &&
                  exp.compareAtPricePaise > exp.basePricePaise && (
                    <span className="text-sm text-muted-foreground line-through">
                      {formatINR(exp.compareAtPricePaise)}
                    </span>
                  )}
                {exp.ratingCount > 0 && (
                  <span className="text-sm text-muted-foreground">
                    {exp.ratingAvg.toFixed(1)} ★ ({exp.ratingCount} reviews)
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{exp.shortDescription}</p>
            </div>

            {/* Description */}
            <div className="space-y-2 border-t pt-6">
              <h2 className="text-lg font-semibold">{PUBLIC_COPY.detail.descriptionTitle}</h2>
              <p className="whitespace-pre-line text-sm text-muted-foreground">{exp.description}</p>
            </div>

            {/* What's included */}
            {exp.packages.length > 0 && (
              <div className="space-y-3 border-t pt-6">
                <h2 className="text-lg font-semibold">{PUBLIC_COPY.detail.includedTitle}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {exp.packages.map((pkg) => (
                    <Card key={pkg.id}>
                      <CardHeader className="pb-2">
                        <CardTitle className="flex items-center justify-between text-base">
                          <span>{pkg.name}</span>
                          <span>{formatINR(pkg.pricePaise)}</span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                          {pkg.inclusions.map((inc, idx) => (
                            <li key={idx}>{inc}</li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Good to know */}
            <div className="space-y-2 border-t pt-6">
              <h2 className="text-lg font-semibold">{PUBLIC_COPY.detail.goodToKnowTitle}</h2>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                <li>
                  <strong>Setup duration:</strong> ~{exp.durationMinutes} minutes
                </li>
                <li>
                  <strong>Minimum lead time:</strong> {exp.effectiveMinLeadHours} hours before slot
                </li>
                {exp.goodToKnow.cancellationSummary && (
                  <li className="whitespace-pre-line">
                    <strong>Cancellation &amp; rescheduling:</strong>{' '}
                    {exp.goodToKnow.cancellationSummary}
                  </li>
                )}
              </ul>
            </div>

            {/* Reviews */}
            {exp.reviews.length > 0 && (
              <div className="space-y-3 border-t pt-6">
                <h2 className="text-lg font-semibold">{PUBLIC_COPY.detail.reviewsTitle}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {exp.reviews.map((rev, idx) => (
                    <Card key={idx}>
                      <CardContent className="space-y-1.5 p-4">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium">{rev.reviewerName}</span>
                          <span>{rev.rating} / 5 ★</span>
                        </div>
                        <p className="text-sm text-muted-foreground">{rev.comment}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* FAQs */}
            {exp.faqs.length > 0 && (
              <div className="space-y-3 border-t pt-6">
                <h2 className="text-lg font-semibold">{PUBLIC_COPY.detail.faqsTitle}</h2>
                <Accordion className="w-full">
                  {exp.faqs.map((faq, idx) => (
                    <AccordionItem key={idx} value={`exp-faq-${idx}`}>
                      <AccordionTrigger>{faq.question}</AccordionTrigger>
                      <AccordionContent>
                        <p className="whitespace-pre-line text-sm text-muted-foreground">
                          {faq.answer}
                        </p>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>
            )}
          </div>

          {/* Right column: Sticky Booking Panel */}
          <div ref={bookingPanelRef} className="lg:col-span-5">
            <Card className="lg:sticky lg:top-4">
              <CardHeader>
                <CardTitle className="text-lg">Book this experience</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {!USE_BOOKING_STUBS ? (
                  <div className="space-y-3">
                    <p className="text-sm font-medium">{PUBLIC_COPY.detail.bookingOpensSoon}</p>
                    <p className="text-sm text-muted-foreground">
                      {PUBLIC_COPY.detail.bookingOpensSoonSubtext}
                    </p>
                    {whatsappHref && (
                      <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                        <Button className="w-full">Enquire on WhatsApp</Button>
                      </a>
                    )}
                  </div>
                ) : (
                  <>
                    {/* 1. Package selector */}
                    <div className="space-y-2">
                      <Label>1. Choose package</Label>
                      <div className="space-y-2">
                        {exp.packages.map((pkg) => (
                          <label
                            key={pkg.id}
                            className={`flex cursor-pointer items-center justify-between rounded-md border p-3 text-sm ${
                              packageId === pkg.id ? 'border-primary bg-muted/40' : ''
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="packageId"
                                checked={packageId === pkg.id}
                                onChange={() => setPackageId(pkg.id)}
                              />
                              <span className="font-medium">{pkg.name}</span>
                            </span>
                            <span className="font-semibold">{formatINR(pkg.pricePaise)}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* 2. Add-ons */}
                    {exp.addons.length > 0 && (
                      <div className="space-y-2">
                        <Label>2. Optional add-ons</Label>
                        <div className="space-y-2">
                          {exp.addons.map((addon) => (
                            <label
                              key={addon.id}
                              className="flex cursor-pointer items-center justify-between rounded-md border p-2.5 text-sm"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={addonIds.includes(addon.id)}
                                  onChange={(e) =>
                                    setAddonIds((prev) =>
                                      e.target.checked
                                        ? [...prev, addon.id]
                                        : prev.filter((id) => id !== addon.id),
                                    )
                                  }
                                />
                                <span>{addon.name}</span>
                              </span>
                              <span className="font-medium">+{formatINR(addon.pricePaise)}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3. Pincode check */}
                    <div className="space-y-2">
                      <Label htmlFor="detail-pincode">3. Check Mumbai pincode</Label>
                      <div className="flex gap-2">
                        <Input
                          id="detail-pincode"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="e.g. 400050"
                          value={pincodeInput}
                          onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, ''))}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={checkingPincode}
                          onClick={() => void handlePincodeCheck()}
                        >
                          {checkingPincode ? 'Checking...' : 'Check'}
                        </Button>
                      </div>
                      {pincodeError && <p className="text-xs text-destructive">{pincodeError}</p>}
                      {pincodeResult && (
                        <p className="text-xs">
                          {pincodeResult.serviceable ? (
                            <span>
                              Serving <strong>{pincodeResult.areaName}</strong> —{' '}
                              {pincodeResult.travelChargePaise === 0
                                ? 'Free travel'
                                : `Travel ${formatINR(pincodeResult.travelChargePaise ?? 0)}`}
                            </span>
                          ) : (
                            <span className="text-destructive">
                              Not serviceable at {pincodeResult.pincode}.
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    {/* 4. Date & Time slot picker */}
                    <div className="space-y-2">
                      <Label>4. Pick date &amp; time slot (IST)</Label>
                      <div className="rounded-md border p-2">
                        <Calendar
                          mode="single"
                          selected={selectedDate}
                          onSelect={(d) => {
                            setSelectedDate(d);
                            setSlotId('');
                          }}
                          disabled={(d) => isDateDisabledIST(d, earliestDateIST)}
                        />
                      </div>

                      {selectedDateStr && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-xs text-muted-foreground">
                            Slots for {selectedDateStr}:
                          </div>
                          {daySlots.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No slots available.</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {daySlots.map((slot) => (
                                <Button
                                  key={slot.id}
                                  type="button"
                                  size="sm"
                                  variant={slotId === slot.id ? 'default' : 'outline'}
                                  disabled={slot.remaining <= 0}
                                  onClick={() => setSlotId(slot.id)}
                                >
                                  {slot.startTime}–{slot.endTime} ({slot.remaining} left)
                                </Button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 5. Customisation fields */}
                    {exp.customisationFields.length > 0 && (
                      <div className="space-y-3">
                        <Label>5. Customise your setup</Label>
                        {exp.customisationFields.map((field) => (
                          <div key={field.key} className="space-y-1">
                            <Label htmlFor={`cust-${field.key}`} className="text-xs font-normal">
                              {field.label} {field.required && <span className="text-destructive">*</span>}
                            </Label>
                            {field.type === 'select' && field.options ? (
                              <select
                                id={`cust-${field.key}`}
                                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                                value={customisationAnswers[field.key] ?? ''}
                                onChange={(e) =>
                                  setCustomisationAnswers((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value,
                                  }))
                                }
                              >
                                <option value="">Select...</option>
                                {field.options.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <Input
                                id={`cust-${field.key}`}
                                inputMode={field.type === 'number' ? 'numeric' : 'text'}
                                value={customisationAnswers[field.key] ?? ''}
                                onChange={(e) =>
                                  setCustomisationAnswers((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value,
                                  }))
                                }
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 6. Live Price Summary */}
                    {quote && (
                      <div className="space-y-1 rounded-md bg-muted/50 p-3 text-sm">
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
                        {quote.travelChargePaise > 0 && (
                          <div className="flex justify-between">
                            <span>Travel charge</span>
                            <span>{formatINR(quote.travelChargePaise)}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t pt-1 font-semibold">
                          <span>Total</span>
                          <span>{formatINR(quote.totalPaise)}</span>
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>Advance due now (50%)</span>
                          <span>{formatINR(quote.advanceDuePaise)}</span>
                        </div>
                      </div>
                    )}

                    {missingItems.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        To continue, please provide: {missingItems.join(', ')}.
                      </p>
                    )}

                    <Button
                      type="button"
                      className="w-full"
                      disabled={!canBookNow}
                      onClick={handleBookNow}
                    >
                      {PUBLIC_COPY.detail.bookNowLabel}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </Section>

      {/* Mobile fixed bottom bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between border-t bg-background px-4 py-3 md:hidden">
        <div>
          <div className="text-xs text-muted-foreground">Total</div>
          <div className="text-base font-bold">{formatINR(displayPricePaise)}</div>
        </div>
        {USE_BOOKING_STUBS ? (
          <Button
            onClick={() => {
              if (canBookNow) {
                handleBookNow();
              } else {
                bookingPanelRef.current?.scrollIntoView({ behavior: 'auto' });
              }
            }}
          >
            {PUBLIC_COPY.detail.bookNowLabel}
          </Button>
        ) : (
          whatsappHref && (
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
              <Button>WhatsApp</Button>
            </a>
          )
        )}
      </div>
    </div>
  );
}
