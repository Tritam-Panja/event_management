import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { leadCreateSchema, type LeadCreateInput } from '@celebration/shared';
import { toast } from 'sonner';
import { apiFetch } from '@/api/client';
import { buildWhatsAppHref } from '@/components/public/CategoryTileGrid';
import { Section } from '@/components/public/Section';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PUBLIC_COPY } from './content';
import { usePublicHomeQuery } from './PublicLayout';

export default function ContactPage() {
  useDocumentTitle(`Contact Us | ${PUBLIC_COPY.brandName}`);
  const location = useLocation();
  const { data: homeData } = usePublicHomeQuery();
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LeadCreateInput>({
    resolver: zodResolver(leadCreateSchema),
    defaultValues: { name: '', phone: '', email: '', message: '', website: '' },
  });

  const onSubmit = async (values: LeadCreateInput) => {
    try {
      await apiFetch<{ received: true }>('/api/public/leads', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSubmitted(true);
      reset();
      toast.success('Enquiry submitted. Our Mumbai team will reach out shortly.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit enquiry');
    }
  };

  const currentUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${location.pathname}` : '/contact';
  const whatsappHref = homeData?.settings.whatsappNumber
    ? buildWhatsAppHref(homeData.settings.whatsappNumber, currentUrl, PUBLIC_COPY.whatsappPrefill)
    : null;

  return (
    <Section title="Contact Us">
      <div className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Send an enquiry</CardTitle>
              <CardDescription>
                Planning a custom setup in Mumbai? Leave your details and we will get back to you.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {submitted ? (
                <div className="space-y-3 text-sm">
                  <p>Thank you for reaching out. We have received your message.</p>
                  <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
                    Send another message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                  {/* Hidden honeypot */}
                  <div className="hidden" aria-hidden="true">
                    <Label htmlFor="contact-website">Website</Label>
                    <Input id="contact-website" tabIndex={-1} autoComplete="off" {...register('website')} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name">Name</Label>
                    <Input id="contact-name" {...register('name')} />
                    {errors.name && (
                      <p className="text-xs text-destructive">{errors.name.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-phone">Phone (10-digit Indian mobile)</Label>
                    <Input id="contact-phone" inputMode="tel" {...register('phone')} />
                    {errors.phone && (
                      <p className="text-xs text-destructive">{errors.phone.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-email">Email (optional)</Label>
                    <Input id="contact-email" type="email" {...register('email')} />
                    {errors.email && (
                      <p className="text-xs text-destructive">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-message">Message</Label>
                    <Textarea id="contact-message" rows={4} {...register('message')} />
                    {errors.message && (
                      <p className="text-xs text-destructive">{errors.message.message}</p>
                    )}
                  </div>

                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Submitting...' : 'Submit Enquiry'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 md:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Direct Support</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {homeData?.settings.supportPhone && (
                <div>
                  <span className="font-medium">Phone:</span>{' '}
                  <a
                    href={`tel:${homeData.settings.supportPhone.replace(/[^\d+]/g, '')}`}
                    className="hover:underline"
                  >
                    {homeData.settings.supportPhone}
                  </a>
                </div>
              )}
              {whatsappHref && (
                <div>
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                    <Button variant="outline" size="sm">
                      Chat on WhatsApp
                    </Button>
                  </a>
                </div>
              )}
              <p className="text-muted-foreground">Serving Mumbai neighbourhoods daily.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </Section>
  );
}
