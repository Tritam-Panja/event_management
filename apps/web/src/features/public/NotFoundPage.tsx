import { Link } from 'react-router-dom';
import { Section } from '@/components/public/Section';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';

export default function NotFoundPage() {
  useDocumentTitle(`Page Not Found | ${PUBLIC_COPY.brandName}`);

  return (
    <Section>
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Page Not Found (404)</CardTitle>
          <CardDescription>
            The page you are looking for does not exist or may have been moved.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Link to="/">
            <Button>Back to Home</Button>
          </Link>
          <Link to="/experiences">
            <Button variant="outline">Browse Experiences</Button>
          </Link>
        </CardContent>
      </Card>
    </Section>
  );
}
