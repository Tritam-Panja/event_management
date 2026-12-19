import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatINR,
  serviceAreaCheckQuerySchema,
  type ServiceAreaCheckResponse,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';
import {
  buildWhatsAppHref,
  CategoryTileGrid,
} from '@/components/public/CategoryTileGrid';
import { ExperienceCard } from '@/components/public/ExperienceCard';
import { Section } from '@/components/public/Section';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { PUBLIC_COPY } from './content';
import { usePublicHomeQuery } from './PublicLayout';

type PincodeFormValues = { pincode: string };

export function HomePage() {
  const location = useLocation();
  const { data, isLoading, isError, refetch } = usePublicHomeQuery();
  const [pincodeResult, setPincodeResult] = useState<ServiceAreaCheckResponse | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PincodeFormValues>({
    resolver: zodResolver(serviceAreaCheckQuerySchema),
    defaultValues: { pincode: '' },
  });

  const onCheckPincode = async (values: PincodeFormValues) => {
    setPincodeError(null);
    setPincodeResult(null);
    try {
      const result = await apiFetch<ServiceAreaCheckResponse>(
        `/api/service-areas/check?pincode=${encodeURIComponent(values.pincode)}`,
      );
      setPincodeResult(result);
    } catch (err) {
      setPincodeError(err instanceof Error ? err.message : 'Unable to check pincode');
    }
  };

  const currentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${location.pathname}${location.search}`
      : '/';

  const whatsappHref = data?.settings.whatsappNumber
    ? buildWhatsAppHref(data.settings.whatsappNumber, currentUrl, PUBLIC_COPY.whatsappPrefill)
    : null;

  const trustEntries = data
    ? [
        { label: 'Celebrations Completed', value: data.settings.trustStats.celebrationsCompleted },
        { label: 'Areas Covered', value: data.settings.trustStats.citiesServed },
        { label: 'Average Rating', value: data.settings.trustStats.averageRating },
        { label: 'On-Time Setup', value: data.settings.trustStats.onTimeSetup },
      ].filter((stat) => stat.value.trim().length > 0)
    : [];

  return (
    <div>
      {/* 1. Hero (text only) */}
      <Section>
        <div className="max-w-2xl space-y-5">
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            {PUBLIC_COPY.hero.headline}
          </h1>
          <p className="text-base text-muted-foreground">{PUBLIC_COPY.hero.subtext}</p>

          <form
            onSubmit={handleSubmit(onCheckPincode)}
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            noValidate
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="hero-pincode">{PUBLIC_COPY.hero.pincodeLabel}</Label>
              <Input
                id="hero-pincode"
                inputMode="numeric"
                maxLength={6}
                placeholder={PUBLIC_COPY.hero.pincodePlaceholder}
                {...register('pincode')}
              />
            </div>
            <Button type="submit" variant="outline" disabled={isSubmitting}>
              {isSubmitting ? 'Checking...' : PUBLIC_COPY.hero.pincodeButton}
            </Button>
            <Link to="/experiences">
              <Button type="button">{PUBLIC_COPY.hero.browseCta}</Button>
            </Link>
          </form>

          {errors.pincode && (
            <p className="text-xs text-destructive">{errors.pincode.message}</p>
          )}
          {pincodeError && <p className="text-xs text-destructive">{pincodeError}</p>}
          {pincodeResult && (
            <p className="text-sm">
              {pincodeResult.serviceable ? (
                <span>
                  We serve <strong>{pincodeResult.areaName}</strong> ({pincodeResult.pincode}) —{' '}
                  {pincodeResult.travelChargePaise === 0
                    ? 'Free travel'
                    : `Travel charge ${formatINR(pincodeResult.travelChargePaise ?? 0)}`}
                  .
                </span>
              ) : (
                <span className="text-destructive">
                  Sorry, pincode {pincodeResult.pincode} is not currently in our Mumbai service area.
                </span>
              )}
            </p>
          )}
        </div>
      </Section>

      {isError && (
        <Section>
          <Card>
            <CardContent className="flex items-center justify-between gap-4 p-4 text-sm">
              <span>Unable to load experiences right now.</span>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
            </CardContent>
          </Card>
        </Section>
      )}

      {/* 2. What are you celebrating? */}
      <Section title={PUBLIC_COPY.sections.categoriesTitle}>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        ) : data && data.homeCategories.length > 0 ? (
          <CategoryTileGrid
            categories={data.homeCategories}
            whatsappHref={whatsappHref}
            somethingElseTitle={PUBLIC_COPY.sections.somethingElseTitle}
            somethingElseSubtitle={PUBLIC_COPY.sections.somethingElseSubtitle}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No categories available yet.</p>
        )}
      </Section>

      {/* 3. Featured experiences */}
      <Section
        title={PUBLIC_COPY.sections.featuredTitle}
        action={
          <Link to="/experiences" className="text-sm font-medium hover:underline">
            {PUBLIC_COPY.sections.featuredViewAll}
          </Link>
        }
      >
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full" />
            ))}
          </div>
        ) : data && data.featuredExperiences.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.featuredExperiences.map((exp) => (
              <ExperienceCard key={exp.id} experience={exp} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No featured experiences available yet.</p>
        )}
      </Section>

      {/* 4. How it works */}
      <Section title={PUBLIC_COPY.sections.howItWorksTitle}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PUBLIC_COPY.howItWorksSteps.map((item) => (
            <Card key={item.step}>
              <CardContent className="space-y-1.5 p-4">
                <div className="text-xs font-semibold text-muted-foreground">Step {item.step}</div>
                <h3 className="text-sm font-semibold">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      {/* 5. Why choose us */}
      {data && data.settings.whyChooseUs.length > 0 && (
        <Section title={PUBLIC_COPY.sections.whyChooseUsTitle}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.settings.whyChooseUs.map((point, idx) => (
              <li key={idx} className="rounded-md border p-3 text-sm">
                {point}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 6. Reviews (only rendered if >= 3 visible reviews) */}
      {data && data.reviews.length >= 3 && (
        <Section title={PUBLIC_COPY.sections.reviewsTitle}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.reviews.map((rev, idx) => (
              <Card key={idx}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{rev.reviewerName}</span>
                    <span>{rev.rating} / 5 ★</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{rev.comment}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {/* 7. Trust strip (hide each stat if empty) */}
      {trustEntries.length > 0 && (
        <Section title={PUBLIC_COPY.sections.trustTitle}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {trustEntries.map((stat) => (
              <Card key={stat.label}>
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold">{stat.value}</div>
                  <div className="text-xs text-muted-foreground">{stat.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {/* 8. FAQ Accordion + Final CTA band */}
      {data && data.settings.faqItems.length > 0 && (
        <Section title={PUBLIC_COPY.sections.faqTitle}>
          <Accordion className="w-full max-w-3xl">
            {data.settings.faqItems.map((faq, idx) => (
              <AccordionItem key={idx} value={`faq-${idx}`}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent>
                  <p className="whitespace-pre-line text-sm text-muted-foreground">{faq.answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Section>
      )}

      <Section>
        <Card>
          <CardContent className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">{PUBLIC_COPY.ctaBand.title}</h2>
              <p className="text-sm text-muted-foreground">{PUBLIC_COPY.ctaBand.subtitle}</p>
            </div>
            <Link to="/experiences">
              <Button>{PUBLIC_COPY.ctaBand.buttonLabel}</Button>
            </Link>
          </CardContent>
        </Card>
      </Section>
    </div>
  );
}
