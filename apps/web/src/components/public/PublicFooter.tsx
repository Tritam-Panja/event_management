import { Link } from 'react-router-dom';
import type { PublicCategory, PublicSettings } from '@celebration/shared';
import { PUBLIC_COPY } from '@/features/public/content';
import { buildWhatsAppHref } from './CategoryTileGrid';

export function PublicFooter({
  categories,
  settings,
  currentUrl,
}: {
  categories: PublicCategory[];
  settings?: PublicSettings;
  currentUrl: string;
}) {
  const whatsappHref = settings?.whatsappNumber
    ? buildWhatsAppHref(settings.whatsappNumber, currentUrl, PUBLIC_COPY.whatsappPrefill)
    : null;

  const supportDigits = settings?.supportPhone.replace(/[^\d+]/g, '') ?? '';

  const socialEntries = [
    { label: 'Instagram', url: settings?.socialLinks.instagram ?? '' },
    { label: 'Facebook', url: settings?.socialLinks.facebook ?? '' },
    { label: 'YouTube', url: settings?.socialLinks.youtube ?? '' },
  ].filter((item) => item.url.startsWith('https://'));

  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <h3 className="mb-3 text-sm font-semibold">{PUBLIC_COPY.footer.celebrateHeading}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {categories.slice(0, 6).map((cat) => (
              <li key={cat.id}>
                <Link to={`/experiences/${cat.slug}`} className="hover:underline">
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold">{PUBLIC_COPY.footer.companyHeading}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>
              <Link to="/about" className="hover:underline">
                About
              </Link>
            </li>
            <li>
              <Link to="/offers" className="hover:underline">
                Offers
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:underline">
                Contact
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold">{PUBLIC_COPY.footer.helpHeading}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {whatsappHref && (
              <li>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  WhatsApp
                </a>
              </li>
            )}
            {supportDigits && (
              <li>
                <a href={`tel:${supportDigits}`} className="hover:underline">
                  Call {settings?.supportPhone}
                </a>
              </li>
            )}
            <li>
              <Link to="/help" className="hover:underline">
                Help Centre
              </Link>
            </li>
            <li>
              <Link to="/account/bookings" className="hover:underline">
                Track Order
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold">{PUBLIC_COPY.footer.legalHeading}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>
              <Link to="/terms" className="hover:underline">
                Terms
              </Link>
            </li>
            <li>
              <Link to="/privacy" className="hover:underline">
                Privacy
              </Link>
            </li>
            <li>
              <Link to="/refund-policy" className="hover:underline">
                Refund Policy
              </Link>
            </li>
          </ul>

          {socialEntries.length > 0 && (
            <div className="mt-4">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide">
                {PUBLIC_COPY.footer.socialHeading}
              </h4>
              <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                {socialEntries.map((item) => (
                  <a
                    key={item.label}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="border-t py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {PUBLIC_COPY.brandName}. Mumbai celebrations &amp; surprises.
      </div>
    </footer>
  );
}
