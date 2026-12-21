import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  customerProfileUpdateSchema,
  type CustomerProfileUpdateInput,
} from '@celebration/shared';
import { ApiClientError } from '@/api/client';
import { Section } from '@/components/public/Section';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCustomer } from './useCustomer';

export function CustomerProfilePage() {
  const { customer, updateProfile, isUpdatingProfile } = useCustomer();

  useDocumentTitle(`My Profile | ${PUBLIC_COPY.brandName}`);

  const form = useForm<CustomerProfileUpdateInput>({
    resolver: zodResolver(customerProfileUpdateSchema),
    defaultValues: {
      name: customer?.name ?? '',
      email: customer?.email ?? '',
    },
  });

  useEffect(() => {
    if (!customer) return;
    form.reset({
      name: customer.name ?? '',
      email: customer.email ?? '',
    });
  }, [customer, form]);

  const onSubmit = async (values: CustomerProfileUpdateInput) => {
    try {
      await updateProfile(values);
      toast.success('Profile updated');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        form.setError('email', { message: err.message });
      } else {
        toast.error(err instanceof Error ? err.message : 'Failed to update profile');
      }
    }
  };

  return (
    <Section>
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">My Account</h1>
          <div className="flex gap-2 text-sm">
            <Link to="/account/addresses">
              <Button variant="outline" size="sm">
                Saved Addresses
              </Button>
            </Link>
            <Link to="/account/bookings">
              <Button variant="outline" size="sm">
                My Bookings
              </Button>
            </Link>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Profile Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-phone">Mobile number</Label>
                <Input
                  id="profile-phone"
                  value={customer?.phone ? `+91 ${customer.phone}` : ''}
                  disabled
                  readOnly
                />
                <p className="text-xs text-muted-foreground">
                  Mobile number cannot be changed.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full name</Label>
                <Input id="profile-name" {...form.register('name')} placeholder="Your name" />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-email">Email (optional)</Label>
                <Input
                  id="profile-email"
                  type="email"
                  {...form.register('email')}
                  placeholder="you@example.com"
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>

              <Button type="submit" disabled={isUpdatingProfile}>
                {isUpdatingProfile ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
