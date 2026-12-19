import { Link } from 'react-router-dom';
import { formatINR, type PublicExperienceCard } from '@celebration/shared';
import { buildApiUrl } from '@/api/client';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function ExperienceCard({ experience }: { experience: PublicExperienceCard }) {
  const badgeLabel =
    experience.badge === 'HOT_SELLER'
      ? 'Hot Seller'
      : experience.badge === 'EXCLUSIVE'
        ? 'Exclusive'
        : null;

  return (
    <Link to={`/experience/${experience.slug}`} className="block focus:outline-none">
      <Card className="h-full overflow-hidden">
        <div className="relative aspect-[4/3] w-full bg-muted">
          {experience.thumbUrl ? (
            <img
              src={buildApiUrl(experience.thumbUrl)}
              srcSet={`${buildApiUrl(experience.thumbUrl)} 400w`}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              alt={experience.title}
              width={400}
              height={300}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
              No image
            </div>
          )}
          {badgeLabel && (
            <Badge className="absolute left-2 top-2" variant="secondary">
              {badgeLabel}
            </Badge>
          )}
        </div>
        <CardContent className="space-y-1.5 p-3">
          <div className="text-xs text-muted-foreground">{experience.locationLabel}</div>
          <h3 className="line-clamp-2 text-sm font-medium leading-snug">{experience.title}</h3>
          <div className="flex items-baseline gap-2 pt-1">
            <span className="text-sm font-semibold">{formatINR(experience.basePricePaise)}</span>
            {experience.compareAtPricePaise !== null &&
              experience.compareAtPricePaise > experience.basePricePaise && (
                <span className="text-xs text-muted-foreground line-through">
                  {formatINR(experience.compareAtPricePaise)}
                </span>
              )}
          </div>
          {experience.ratingCount > 0 && (
            <div className="text-xs text-muted-foreground">
              {experience.ratingAvg.toFixed(1)} ★ ({experience.ratingCount})
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
