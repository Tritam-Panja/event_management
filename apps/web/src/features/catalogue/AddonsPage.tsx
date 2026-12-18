import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { formatINR, PERMISSIONS } from '@celebration/shared';
import { ImageUploadField } from '@/components/ImageUploadField';
import { RupeeInput } from '@/components/RupeeInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/features/auth/usePermission';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { catalogueApi, type AddonItem } from './api';

export function AddonsPage() {
  const queryClient = useQueryClient();
  const canEditPrice = usePermission(PERMISSIONS.CATALOGUE_EDIT_PRICE);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AddonItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [pricePaise, setPricePaise] = useState<number | null>(0);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesWarning(dialogOpen && dirty);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'addons'],
    queryFn: () => catalogueApi.listAddons(1, 100),
  });

  const addons = data?.items ?? [];

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setPricePaise(0);
    setImageUrl(null);
    setDirty(false);
    setDialogOpen(true);
  };

  const openEdit = (addon: AddonItem) => {
    setEditing(addon);
    setName(addon.name);
    setDescription(addon.description ?? '');
    setPricePaise(addon.pricePaise);
    setImageUrl(addon.imageUrl);
    setDirty(false);
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        return catalogueApi.updateAddon(editing.id, {
          name: name.trim(),
          description: description.trim() || null,
          imageUrl,
          ...(canEditPrice && pricePaise !== null ? { pricePaise } : {}),
        });
      }
      return catalogueApi.createAddon({
        name: name.trim(),
        description: description.trim() || null,
        pricePaise: pricePaise ?? 0,
        imageUrl,
      });
    },
    onSuccess: () => {
      toast.success(editing ? 'Add-on updated' : 'Add-on created');
      setDirty(false);
      setDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'addons'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save add-on');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (addon: AddonItem) =>
      catalogueApi.updateAddon(addon.id, { isActive: !addon.isActive }),
    onSuccess: () => {
      toast.success('Add-on visibility updated');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'addons'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update visibility');
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Add-ons</CardTitle>
          <CardDescription>Manage optional celebration add-ons across experiences.</CardDescription>
        </div>
        {canEditPrice && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Add-on
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : addons.length === 0 ? (
          <p className="text-sm text-muted-foreground">No add-ons found.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {addons.map((addon) => (
                <TableRow key={addon.id}>
                  <TableCell className="font-medium">{addon.name}</TableCell>
                  <TableCell>{formatINR(addon.pricePaise)}</TableCell>
                  <TableCell>
                    <Badge variant={addon.isActive ? 'default' : 'secondary'}>
                      {addon.isActive ? 'Active' : 'Hidden'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => openEdit(addon)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleActiveMutation.mutate(addon)}
                    >
                      {addon.isActive ? 'Hide' : 'Show'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Add-on' : 'New Add-on'}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="addon-name">Name</Label>
              <Input
                id="addon-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="addon-desc">Description</Label>
              <Textarea
                id="addon-desc"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setDirty(true);
                }}
              />
            </div>

            {canEditPrice && (
              <div className="space-y-2">
                <Label htmlFor="addon-price">Price (INR)</Label>
                <RupeeInput
                  id="addon-price"
                  valuePaise={pricePaise}
                  onChangePaise={(val) => {
                    setPricePaise(val);
                    setDirty(true);
                  }}
                />
              </div>
            )}

            <ImageUploadField
              label="Add-on Image"
              value={imageUrl}
              onUploaded={(res) => {
                setImageUrl(res.thumbUrl);
                setDirty(true);
              }}
              onClear={() => {
                setImageUrl(null);
                setDirty(true);
              }}
            />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
