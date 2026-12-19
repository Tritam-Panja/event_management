import { useQuery } from '@tanstack/react-query';
import {
  publicCmsPageResponseSchema,
  type PublicCmsPageResponse,
  type PublicCmsSlug,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';
import { Section } from '@/components/public/Section';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';

export default function CmsPageView({ slug }: { slug: PublicCmsSlug }) {
  const { data, isLoading, isError } = useQuery<PublicCmsPageResponse>({
    queryKey: ['public', 'cms', slug],
    queryFn: async () => {
      const raw = await apiFetch<PublicCmsPageResponse>(`/api/public/pages/${slug}`);
      return publicCmsPageResponseSchema.parse(raw);
    },
  });

  useDocumentTitle(data ? `${data.title} | ${PUBLIC_COPY.brandName}` : PUBLIC_COPY.brandName);

  return (
    <Section title={data?.title}>
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : isError || !data ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Unable to load this page right now.
          </CardContent>
        </Card>
      ) : (
        <div className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
          {data.content}
        </div>
      )}
    </Section>
  );
}
