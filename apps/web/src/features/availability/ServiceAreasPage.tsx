import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { formatINR } from '@celebration/shared';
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
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { availabilityApi, type ServiceAreaItem } from './api';

export function ServiceAreasPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceAreaItem | null>(null);
  const [pincode, setPincode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [travelChargePaise, setTravelChargePaise] = useState<number | null>(0);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesWarning(open && dirty);

  const { data: areas = [], isLoading } = useQuery({
    queryKey: ['admin', 'service-areas'],
    queryFn: availabilityApi.listServiceAreas,
  });

  const openCreate = () => {
    setEditing(null);
    setPincode('');
    setAreaName('');
    setTravelChargePaise(0);
    setDirty(false);
    setOpen(true);
  };

  const openEdit = (item: ServiceAreaItem) => {
    setEditing(item);
    setPincode(item.pincode);
    setAreaName(item.areaName);
    setTravelChargePaise(item.travelChargePaise);
    setDirty(false);
    setOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        pincode: pincode.trim(),
        areaName: areaName.trim(),
        travelChargePaise: travelChargePaise ?? 0,
      };
      if (editing) {
        return availabilityApi.updateServiceArea(editing.id, payload);
      }
      return availabilityApi.createServiceArea(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Service area updated' : 'Service area created');
      setDirty(false);
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'service-areas'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save service area');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (item: ServiceAreaItem) =>
      availabilityApi.updateServiceArea(item.id, { isActive: !item.isActive }),
    onSuccess: () => {
      toast.success('Service area visibility updated');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'service-areas'] });
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Mumbai Service Areas</CardTitle>
          <CardDescription>
            Control serviceable pincodes and travel charges (never affects slot capacity).
          </CardDescription>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Add Pincode
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : areas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No service areas configured.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pincode</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Travel Charge</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {areas.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{a.pincode}</TableCell>
                  <TableCell>{a.areaName}</TableCell>
                  <TableCell>
                    {a.travelChargePaise === 0 ? 'Free' : formatINR(a.travelChargePaise)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={a.isActive ? 'default' : 'secondary'}>
                      {a.isActive ? 'Active' : 'Hidden'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => openEdit(a)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => toggleMutation.mutate(a)}>
                      {a.isActive ? 'Hide' : 'Show'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Service Area' : 'New Service Area'}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="sa-pin">Pincode (6 digits)</Label>
              <Input
                id="sa-pin"
                maxLength={6}
                value={pincode}
                onChange={(e) => {
                  setPincode(e.target.value.replace(/\D/g, ''));
                  setDirty(true);
                }}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sa-area">Area Name</Label>
              <Input
                id="sa-area"
                value={areaName}
                onChange={(e) => {
                  setAreaName(e.target.value);
                  setDirty(true);
                }}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sa-charge">Travel Charge (INR)</Label>
              <RupeeInput
                id="sa-charge"
                valuePaise={travelChargePaise}
                onChangePaise={(val) => {
                  setTravelChargePaise(val);
                  setDirty(true);
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
