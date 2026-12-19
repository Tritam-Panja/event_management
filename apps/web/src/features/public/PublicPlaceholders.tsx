import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/public/Section';

export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <Section>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/">
            <Button variant="outline">Back to Home</Button>
          </Link>
        </CardContent>
      </Card>
    </Section>
  );
}

export function CategoryListingPlaceholder() {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  return (
    <PlaceholderPage
      title={categorySlug ? `Category: ${categorySlug}` : 'All Experiences'}
      description="Category listing with filters and sorting will be implemented in the next phase."
    />
  );
}

export function ExperienceDetailPlaceholder() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <PlaceholderPage
      title={`Experience: ${slug ?? ''}`}
      description="Experience detail page with packages, add-ons, customisation, and slot picker will be implemented in the next phase."
    />
  );
}
