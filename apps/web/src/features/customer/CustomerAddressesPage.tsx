import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  customerAddressCreateSchema,
  type CustomerAddress,
  type CustomerAddressCreateInput,
} from '@celebration/shared';
import { Section } from '@/components/public/Section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { PUBLIC_COPY } from '@/features/public/content';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCustomerAddresses } from './useCustomer';

export function CustomerAddressesPage() {
  useDocumentTitle(`Saved Addresses | ${PUBLIC_COPY.brandName}`);

  const {
    addresses,
    isLoading,
    createAddress,
    updateAddress,
    deleteAddress,
    isMutating,
  } = useCustomerAddresses(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerAddress | null>(null);

  const form = useForm<CustomerAddressCreateInput>({
    resolver: zodResolver(customerAddressCreateSchema),
    defaultValues: {
      label: 'Home',
      line1: '',
      line2: '',
      landmark: '',
      area: '',
      pincode: '',
      isDefault: false,
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.reset({
      label: 'Home',
      line1: '',
      line2: '',
      landmark: '',
      area: '',
      pincode: '',
      isDefault: addresses.length === 0,
    });
    setDialogOpen(true);
  };

  const openEdit = (addr: CustomerAddress) => {
    setEditing(addr);
    form.reset({
      label: addr.label,
      line1: addr.line1,
      line2: addr.line2 ?? '',
      landmark: addr.landmark ?? '',
      area: addr.area,
      pincode: addr.pincode,
      isDefault: addr.isDefault,
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: CustomerAddressCreateInput) => {
    try {
      if (editing) {
        await updateAddress({ id: editing.id, input: values });
        toast.success('Address updated');
      } else {
        await createAddress(values);
        toast.success('Address saved');
      }
      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save address');
    }
  };

  const handleSetDefault = async (addr: CustomerAddress) => {
    try {
      await updateAddress({ id: addr.id, input: { isDefault: true } });
      toast.success('Default address updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update default address');
    }
  };

  const handleDelete = async (addr: CustomerAddress) => {
    try {
      await deleteAddress(addr.id);
      toast.success('Address deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete address');
    }
  };

  return (
    <Section>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Saved Addresses</h1>
            <p className="text-sm text-muted-foreground">
              {addresses.length} of 10 saved Mumbai addresses
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/account/profile">
              <Button variant="outline" size="sm">
                My Profile
              </Button>
            </Link>
            <Button size="sm" onClick={openCreate} disabled={addresses.length >= 10}>
              Add Address
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : addresses.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No saved addresses yet. Add one for faster checkout.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {addresses.map((addr) => (
              <Card key={addr.id}>
                <CardContent className="space-y-2 p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{addr.label}</span>
                    {addr.isDefault && <Badge variant="secondary">Default</Badge>}
                  </div>
                  <p>{addr.line1}</p>
                  {addr.line2 && <p className="text-muted-foreground">{addr.line2}</p>}
                  {addr.landmark && (
                    <p className="text-xs text-muted-foreground">Landmark: {addr.landmark}</p>
                  )}
                  <p className="text-muted-foreground">
                    {addr.area}, Mumbai - {addr.pincode}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {!addr.isDefault && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleSetDefault(addr)}
                      >
                        Set Default
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => openEdit(addr)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => void handleDelete(addr)}
                    >
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit Address' : 'Add Address'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="addr-label">Label</Label>
                <Input id="addr-label" {...form.register('label')} placeholder="Home / Office" />
                {form.formState.errors.label && (
                  <p className="text-xs text-destructive">{form.formState.errors.label.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-line1">Flat / Building / Street</Label>
                <Input id="addr-line1" {...form.register('line1')} />
                {form.formState.errors.line1 && (
                  <p className="text-xs text-destructive">{form.formState.errors.line1.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-line2">Address line 2 (optional)</Label>
                <Input id="addr-line2" {...form.register('line2')} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-landmark">Landmark (optional)</Label>
                <Input id="addr-landmark" {...form.register('landmark')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="addr-area">Area</Label>
                  <Input id="addr-area" {...form.register('area')} placeholder="Bandra West" />
                  {form.formState.errors.area && (
                    <p className="text-xs text-destructive">{form.formState.errors.area.message}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-pincode">Pincode</Label>
                  <Input id="addr-pincode" maxLength={6} {...form.register('pincode')} />
                  {form.formState.errors.pincode && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.pincode.message}
                    </p>
                  )}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...form.register('isDefault')} />
                Set as default address
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isMutating}>
                  {isMutating ? 'Saving...' : 'Save Address'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </Section>
  );
}
