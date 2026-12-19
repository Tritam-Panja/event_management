import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LISTING_SORT_VALUES,
  publicListingResponseSchema,
  rupeesToPaise,
  type ListingSort,
  type PublicExperienceCard,
  type PublicListingResponse,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';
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
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';

export function CategoryListingPage() {
  const { categorySlug } = useParams<{ categorySlug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const sortParam = searchParams.get('sort') as ListingSort | null;
  const sort: ListingSort =
    sortParam && LISTING_SORT_VALUES.includes(sortParam) ? sortParam : 'recommended';
  const childSlug = searchParams.get('childSlug') ?? '';
  const minPriceRupees = searchParams.get('minPrice') ?? '';
  const maxPriceRupees = searchParams.get('maxPrice') ?? '';
  const minRating = searchParams.get('minRating') ?? '';

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PublicExperienceCard[]>([]);

  // Reset pagination whenever category or URL filters change
  useEffect(() => {
    setPage(1);
    setItems([]);
  }, [categorySlug, sort, childSlug, minPriceRupees, maxPriceRupees, minRating]);

  const queryString = (() => {
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', '24');
    qs.set('sort', sort);
    if (childSlug) qs.set('childSlug', childSlug);
    if (minPriceRupees && /^\d+$/.test(minPriceRupees)) {
      qs.set('minPricePaise', String(rupeesToPaise(minPriceRupees)));
    }
    if (maxPriceRupees && /^\d+$/.test(maxPriceRupees)) {
      qs.set('maxPricePaise', String(rupeesToPaise(maxPriceRupees)));
    }
    if (minRating && /^\d(\.\d)?$/.test(minRating)) {
      qs.set('minRating', minRating);
    }
    return qs.toString();
  })();

  const endpoint = categorySlug
    ? `/api/public/experiences/${encodeURIComponent(categorySlug)}?${queryString}`
    : `/api/public/experiences?${queryString}`;

  const { data, isLoading, isError, isFetching, refetch } = useQuery<PublicListingResponse>({
    queryKey: ['public', 'listing', categorySlug ?? 'all', queryString],
    queryFn: async () => {
      const raw = await apiFetch<PublicListingResponse>(endpoint);
      return publicListingResponseSchema.parse(raw);
    },
  });

  useEffect(() => {
    if (!data) return;
    if (page === 1) {
      setItems(data.items);
    } else {
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const next = data.items.filter((item) => !seen.has(item.id));
        return [...prev, ...next];
      });
    }
  }, [data, page]);

  const pageTitle = data?.category
    ? data.category.seoTitle || `${data.category.name} in Mumbai | ${PUBLIC_COPY.brandName}`
    : `${PUBLIC_COPY.listing.allExperiencesTitle} | ${PUBLIC_COPY.brandName}`;
  useDocumentTitle(pageTitle);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchParams({});
  };

  const hasMore = data ? items.length < data.total : false;

  return (
    <div>
      <Section>
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-3 text-xs text-muted-foreground">
          <Link to="/" className="hover:underline">
            Home
          </Link>
          {data?.category?.parent && (
            <>
              {' / '}
              <Link to={`/experiences/${data.category.parent.slug}`} className="hover:underline">
                {data.category.parent.name}
              </Link>
            </>
          )}
          {' / '}
          <span className="text-foreground">
            {data?.category ? data.category.name : PUBLIC_COPY.listing.allExperiencesTitle}
          </span>
        </nav>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {data?.category ? data.category.name : PUBLIC_COPY.listing.allExperiencesTitle}
          </h1>

          {data && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>{data.total} experiences</span>
              {data.aggregateRating.ratingCount > 0 && (
                <span>
                  {data.aggregateRating.ratingAvg.toFixed(1)} ★ ({data.aggregateRating.ratingCount}{' '}
                  reviews)
                </span>
              )}
            </div>
          )}

          <p className="max-w-3xl text-sm text-muted-foreground">
            {data?.category?.description || PUBLIC_COPY.listing.allExperiencesIntro}
          </p>
        </div>

        {/* Child category chips */}
        {data?.category && data.category.children.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Subcategories">
            <Button
              size="sm"
              variant={childSlug === '' ? 'default' : 'outline'}
              onClick={() => updateParam('childSlug', '')}
            >
              {PUBLIC_COPY.listing.allChipLabel}
            </Button>
            {data.category.children.map((child) => (
              <Button
                key={child.id}
                size="sm"
                variant={childSlug === child.slug ? 'default' : 'outline'}
                onClick={() => updateParam('childSlug', child.slug)}
              >
                {child.name}
              </Button>
            ))}
          </div>
        )}

        {/* Sort & Filters */}
        <div className="mt-5 grid gap-3 rounded-md border p-3 sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="listing-sort">Sort by</Label>
            <select
              id="listing-sort"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
            >
              <option value="recommended">Recommended</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="listing-min-price">Min price (₹)</Label>
            <Input
              id="listing-min-price"
              inputMode="numeric"
              placeholder="e.g. 1500"
              value={minPriceRupees}
              onChange={(e) => updateParam('minPrice', e.target.value.replace(/\D/g, ''))}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="listing-max-price">Max price (₹)</Label>
            <Input
              id="listing-max-price"
              inputMode="numeric"
              placeholder="e.g. 6000"
              value={maxPriceRupees}
              onChange={(e) => updateParam('maxPrice', e.target.value.replace(/\D/g, ''))}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="listing-min-rating">Minimum rating</Label>
            <select
              id="listing-min-rating"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              value={minRating}
              onChange={(e) => updateParam('minRating', e.target.value)}
            >
              <option value="">Any rating</option>
              <option value="4">4.0 ★ &amp; above</option>
              <option value="4.5">4.5 ★ &amp; above</option>
            </select>
          </div>
        </div>
      </Section>

      {/* Grid */}
      <Section>
        {isError ? (
          <Card>
            <CardContent className="flex items-center justify-between p-4 text-sm">
              <span>Unable to load this listing right now.</span>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : isLoading && page === 1 ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-3 p-6 text-sm">
              <p className="text-muted-foreground">{PUBLIC_COPY.listing.emptyMessage}</p>
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Clear filters
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {items.map((exp) => (
                <ExperienceCard key={exp.id} experience={exp} />
              ))}
            </div>

            {hasMore && (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  disabled={isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {isFetching ? 'Loading...' : PUBLIC_COPY.listing.showMoreLabel}
                </Button>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* SEO Description */}
      {data?.category?.description && (
        <Section title={data.category.name}>
          <p className="max-w-4xl whitespace-pre-line text-sm text-muted-foreground">
            {data.category.description}
          </p>
        </Section>
      )}

      {/* Book in 4 steps */}
      <Section title={PUBLIC_COPY.sections.howItWorksTitle}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PUBLIC_COPY.howItWorksSteps.map((step) => (
            <Card key={step.step}>
              <CardContent className="space-y-1 p-4">
                <div className="text-xs font-semibold text-muted-foreground">Step {step.step}</div>
                <h3 className="text-sm font-semibold">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      {/* FAQ Accordion */}
      {data && data.faqItems.length > 0 && (
        <Section title={PUBLIC_COPY.sections.faqTitle}>
          <Accordion className="w-full max-w-3xl">
            {data.faqItems.map((faq, idx) => (
              <AccordionItem key={idx} value={`cat-faq-${idx}`}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent>
                  <p className="whitespace-pre-line text-sm text-muted-foreground">{faq.answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Section>
      )}

      {/* Related categories */}
      {data && data.relatedCategories.length > 0 && (
        <Section title={PUBLIC_COPY.listing.relatedCategoriesTitle}>
          <div className="flex flex-wrap gap-2">
            {data.relatedCategories.map((rel) => (
              <Link key={rel.id} to={`/experiences/${rel.slug}`}>
                <Button variant="outline" size="sm">
                  {rel.name}
                </Button>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
