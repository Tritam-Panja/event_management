import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { publicHomeResponseSchema, type PublicHomeResponse } from '@celebration/shared';
import { apiFetch } from '@/api/client';
import { FloatingWhatsAppButton } from '@/components/public/FloatingWhatsAppButton';
import { buildWhatsAppHref } from '@/components/public/CategoryTileGrid';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PublicHeader } from '@/components/public/PublicHeader';
import { PUBLIC_COPY } from '@/features/public/content';

export function usePublicHomeQuery() {
  return useQuery<PublicHomeResponse>({
    queryKey: ['public', 'home'],
    staleTime: 60_000,
    queryFn: async () => {
      const data = await apiFetch<PublicHomeResponse>('/api/public/home');
      return publicHomeResponseSchema.parse(data);
    },
  });
}

export function PublicLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { data } = usePublicHomeQuery();

  const currentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${location.pathname}${location.search}`
      : location.pathname;

  const whatsappHref = data?.settings.whatsappNumber
    ? buildWhatsAppHref(data.settings.whatsappNumber, currentUrl, PUBLIC_COPY.whatsappPrefill)
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader navCategories={data?.navCategories ?? []} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <PublicFooter
        categories={data?.navCategories ?? []}
        settings={data?.settings}
        currentUrl={currentUrl}
      />
      <FloatingWhatsAppButton href={whatsappHref} />
    </div>
  );
}
