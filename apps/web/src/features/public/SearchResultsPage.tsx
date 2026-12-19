import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';

export default function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = (searchParams.get('q') ?? '').trim();
  const sortParam = searchParams.get('sort') as ListingSort | null;
  const sort: ListingSort =
    sortParam && LISTING_SORT_VALUES.includes(sortParam) ? sortParam : 'recommended';
  const minPriceRupees = searchParams.get('minPrice') ?? '';
  const maxPriceRupees = searchParams.get('maxPrice') ?? '';
  const minRating = searchParams.get('minRating') ?? '';

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PublicExperienceCard[]>([]);

  useDocumentTitle(q ? `Search: ${q} | ${PUBLIC_COPY.brandName}` : `Search | ${PUBLIC_COPY.brandName}`);

  useEffect(() => {
    setPage(1);
    setItems([]);
  }, [q, sort, minPriceRupees, maxPriceRupees, minRating]);

  const queryString = (() => {
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', '24');
    qs.set('sort', sort);
    if (q.length >= 2) qs.set('q', q);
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

  const { data, isLoading, isError, isFetching } = useQuery<PublicListingResponse>({
    queryKey: ['public', 'search-results', queryString],
    enabled: q.length === 0 || q.length >= 2,
    queryFn: async () => {
      const raw = await apiFetch<PublicListingResponse>(`/api/public/experiences?${queryString}`);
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

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  const hasMore = data ? items.length < data.total : false;

  return (
    <Section title={q ? `Search results for "${q}"` : 'Search Experiences'}>
      <div className="space-y-6">
        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="search-sort">Sort by</Label>
            <select
              id="search-sort"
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
            <Label htmlFor="search-min">Min price (₹)</Label>
            <Input
              id="search-min"
              inputMode="numeric"
              value={minPriceRupees}
              onChange={(e) => updateParam('minPrice', e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="search-max">Max price (₹)</Label>
            <Input
              id="search-max"
              inputMode="numeric"
              value={maxPriceRupees}
              onChange={(e) => updateParam('maxPrice', e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="search-rating">Minimum rating</Label>
            <select
              id="search-rating"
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

        {q.length === 1 ? (
          <p className="text-sm text-muted-foreground">Enter at least 2 characters to search.</p>
        ) : isError ? (
          <p className="text-sm text-destructive">Unable to load search results right now.</p>
        ) : isLoading && page === 1 ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No matching experiences found.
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
                <Button variant="outline" disabled={isFetching} onClick={() => setPage((p) => p + 1)}>
                  {isFetching ? 'Loading...' : PUBLIC_COPY.listing.showMoreLabel}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}
