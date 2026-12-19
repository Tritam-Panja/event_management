import { Link } from 'react-router-dom';
import type { PublicCategory } from '@celebration/shared';
import { buildApiUrl } from '@/api/client';
import { Card, CardContent } from '@/components/ui/card';

export function buildWhatsAppHref(whatsappNumber: string, pageUrl: string, message: string): string | null {
  const digits = whatsappNumber.replace(/\D/g, '');
  if (!digits) return null;
  const fullMessage = `${message} (${pageUrl})`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(fullMessage)}`;
}

export function CategoryTileGrid({
  categories,
  whatsappHref,
  somethingElseTitle,
  somethingElseSubtitle,
}: {
  categories: PublicCategory[];
  whatsappHref: string | null;
  somethingElseTitle: string;
  somethingElseSubtitle: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {categories.map((cat) => {
        const imgSrc = cat.iconUrl || cat.imageUrl;
        return (
          <Link key={cat.id} to={`/experiences/${cat.slug}`} className="block">
            <Card className="h-full">
              <CardContent className="flex flex-col items-center gap-2 p-3 text-center">
                {imgSrc ? (
                  <img
                    src={buildApiUrl(imgSrc)}
                    alt={cat.name}
                    width={96}
                    height={72}
                    loading="lazy"
                    className="h-18 w-24 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-18 w-24 items-center justify-center rounded bg-muted text-xs text-muted-foreground">
                    {cat.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span className="text-sm font-medium">{cat.name}</span>
              </CardContent>
            </Card>
          </Link>
        );
      })}

      {whatsappHref && (
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="block">
          <Card className="h-full border-dashed">
            <CardContent className="flex h-full flex-col items-center justify-center gap-1 p-3 text-center">
              <span className="text-sm font-medium">{somethingElseTitle}</span>
              <span className="text-xs text-muted-foreground">{somethingElseSubtitle}</span>
            </CardContent>
          </Card>
        </a>
      )}
    </div>
  );
}
