import { Link } from 'react-router-dom';
import { Section } from '@/components/public/Section';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';
import { usePublicHomeQuery } from './PublicLayout';

export default function HelpPage() {
  useDocumentTitle(`Help & FAQs | ${PUBLIC_COPY.brandName}`);
  const { data } = usePublicHomeQuery();
  const faqItems = data?.settings.faqItems ?? [];

  return (
    <Section title="Help Centre & FAQs">
      <div className="space-y-6">
        {faqItems.length > 0 ? (
          <Accordion className="w-full max-w-3xl">
            {faqItems.map((faq, idx) => (
              <AccordionItem key={idx} value={`help-faq-${idx}`}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent>
                  <p className="whitespace-pre-line text-sm text-muted-foreground">{faq.answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        ) : (
          <p className="text-sm text-muted-foreground">No FAQs available right now.</p>
        )}

        <Card className="max-w-3xl">
          <CardContent className="flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="text-sm">
              Still have questions? Reach out to our Mumbai support team.
            </div>
            <Link to="/contact">
              <Button variant="outline" size="sm">
                Contact Us
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
