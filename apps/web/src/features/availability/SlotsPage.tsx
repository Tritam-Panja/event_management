import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { addDaysToYmd, getTodayIST } from '@celebration/shared';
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
import { catalogueApi } from '@/features/catalogue/api';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import {
  availabilityApi,
  type AdminSlotItem,
  type AffectedBookingWarning,
  type SlotTemplateItem,
} from './api';

export function SlotsPage() {
  const queryClient = useQueryClient();
  const todayIST = useMemo(() => getTodayIST(), []);

  const [experienceId, setExperienceId] = useState('');
  const [fromDate, setFromDate] = useState(todayIST);
  const [toDate, setToDate] = useState(() => addDaysToYmd(todayIST, 14));
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, string>>({});
  const [blockWarning, setBlockWarning] = useState<AffectedBookingWarning | null>(null);

  // Template dialog state
  const [tplOpen, setTplOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<SlotTemplateItem | null>(null);
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('13:00');
  const [defaultCapacity, setDefaultCapacity] = useState('1');
  const [tplDirty, setTplDirty] = useState(false);

  useUnsavedChangesWarning(tplOpen && tplDirty);

  const { data: expData } = useQuery({
    queryKey: ['admin', 'experiences', 'for-slots'],
    queryFn: () => catalogueApi.listExperiences({ page: 1, limit: 48 }),
  });

  const experiences = expData?.items ?? [];

  useEffect(() => {
    if (!experienceId && experiences.length > 0 && experiences[0]) {
      setExperienceId(experiences[0].id);
    }
  }, [experienceId, experiences]);

  const { data: templates = [], isLoading: loadingTemplates } = useQuery({
    queryKey: ['admin', 'slot-templates', experienceId],
    enabled: Boolean(experienceId),
    queryFn: () => availabilityApi.listTemplates(experienceId),
  });

  const { data: slots = [], isLoading: loadingSlots } = useQuery({
    queryKey: ['admin', 'slots', experienceId, fromDate, toDate],
    enabled: Boolean(experienceId && fromDate && toDate),
    queryFn: () => availabilityApi.listSlots(experienceId, fromDate, toDate),
  });

  useEffect(() => {
    const drafts: Record<string, string> = {};
    for (const s of slots) {
      drafts[s.id] = String(s.capacity);
    }
    setCapacityDrafts(drafts);
  }, [slots]);

  const invalidateAvailability = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'slot-templates', experienceId] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'slots', experienceId] });
  };

  const openCreateTpl = () => {
    setEditingTpl(null);
    setStartTime('11:00');
    setEndTime('13:00');
    setDefaultCapacity('1');
    setTplDirty(false);
    setTplOpen(true);
  };

  const openEditTpl = (tpl: SlotTemplateItem) => {
    setEditingTpl(tpl);
    setStartTime(tpl.startTime);
    setEndTime(tpl.endTime);
    setDefaultCapacity(String(tpl.defaultCapacity));
    setTplDirty(false);
    setTplOpen(true);
  };

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      const cap = Number(defaultCapacity);
      if (editingTpl) {
        return availabilityApi.updateTemplate(editingTpl.id, {
          startTime: startTime.trim(),
          endTime: endTime.trim(),
          defaultCapacity: cap,
        });
      }
      return availabilityApi.createTemplate({
        experienceId,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        defaultCapacity: cap,
      });
    },
    onSuccess: (res) => {
      if (res.warning) {
        toast.warning(res.warning);
      } else {
        toast.success(editingTpl ? 'Template updated' : 'Template created');
      }
      setTplDirty(false);
      setTplOpen(false);
      invalidateAvailability();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save template');
    },
  });

  const toggleTplActiveMutation = useMutation({
    mutationFn: (tpl: SlotTemplateItem) =>
      availabilityApi.updateTemplate(tpl.id, { isActive: !tpl.isActive }),
    onSuccess: (res) => {
      toast.success(
        `Template ${res.template.isActive ? 'activated' : 'deactivated'} (${res.slotsUpdated} slots updated, ${res.slotsSkipped} skipped)`,
      );
      invalidateAvailability();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update template');
    },
  });

  const generateMutation = useMutation({
    mutationFn: () => availabilityApi.generateSlots({ experienceId, days: 60 }),
    onSuccess: (res) => {
      toast.success(`Generated ${res.createdCount} new dated slot(s)`);
      invalidateAvailability();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Generation failed');
    },
  });

  const capacityMutation = useMutation({
    mutationFn: ({ slotId, capacity }: { slotId: string; capacity: number }) =>
      availabilityApi.updateSlotCapacity(slotId, capacity),
    onSuccess: () => {
      toast.success('Slot capacity updated');
      invalidateAvailability();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update capacity');
    },
  });

  const blockSlotMutation = useMutation({
    mutationFn: ({ slotId, isBlocked }: { slotId: string; isBlocked: boolean }) =>
      availabilityApi.blockSlot(slotId, isBlocked),
    onSuccess: (res) => {
      setBlockWarning(res.warning);
      toast.success(res.slot.isBlocked ? 'Slot blocked' : 'Slot unblocked');
      invalidateAvailability();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update slot');
    },
  });

  const blockDateMutation = useMutation({
    mutationFn: ({ slotDate, isBlocked }: { slotDate: string; isBlocked: boolean }) =>
      availabilityApi.blockDate(experienceId, slotDate, isBlocked),
    onSuccess: (res) => {
      setBlockWarning(res.warning);
      toast.success(`Updated ${res.updatedCount} slot(s) for date`);
      invalidateAvailability();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update date');
    },
  });

  const slotsByDate = useMemo(() => {
    const map = new Map<string, AdminSlotItem[]>();
    for (const s of slots) {
      const list = map.get(s.slotDate) ?? [];
      list.push(s);
      map.set(s.slotDate, list);
    }
    return [...map.entries()];
  }, [slots]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Availability &amp; Slots</CardTitle>
            <CardDescription>
              Manage recurring daily slot templates and per-date capacities/blocks (IST).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select experience"
              className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              value={experienceId}
              onChange={(e) => setExperienceId(e.target.value)}
            >
              {experiences.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.title}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              disabled={!experienceId || generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              {generateMutation.isPending ? 'Generating...' : 'Generate Next 60 Days'}
            </Button>
          </div>
        </CardHeader>
      </Card>

      {blockWarning && (
        <Card className="border-destructive/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Availability Notice</CardTitle>
            <CardDescription>{blockWarning.message}</CardDescription>
          </CardHeader>
          {blockWarning.affectedBookings.length > 0 && (
            <CardContent className="space-y-1 text-xs">
              <div className="font-medium">Affected existing bookings:</div>
              {blockWarning.affectedBookings.map((b) => (
                <div key={b.bookingCode}>
                  {b.bookingCode} · {b.eventDate} {b.startTime} ({b.status})
                </div>
              ))}
            </CardContent>
          )}
        </Card>
      )}

      {/* Slot Templates */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Slot Templates</CardTitle>
            <CardDescription>
              Deactivating or editing templates affects only future unbooked slots.
            </CardDescription>
          </div>
          <Button size="sm" onClick={openCreateTpl} disabled={!experienceId}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Template
          </Button>
        </CardHeader>
        <CardContent>
          {loadingTemplates ? (
            <Skeleton className="h-16 w-full" />
          ) : templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">No slot templates configured.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => (
                <div key={tpl.id} className="rounded-md border p-3 text-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {tpl.startTime} – {tpl.endTime}
                    </span>
                    <Badge variant={tpl.isActive ? 'default' : 'secondary'}>
                      {tpl.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Default capacity: {tpl.defaultCapacity}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => openEditTpl(tpl)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleTplActiveMutation.mutate(tpl)}
                    >
                      {tpl.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dated Slots Calendar / Window */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dated Slots (Max 31-day window)</CardTitle>
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <div className="space-y-1">
              <Label htmlFor="slots-from" className="text-xs">
                From
              </Label>
              <Input
                id="slots-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="slots-to" className="text-xs">
                To
              </Label>
              <Input
                id="slots-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadingSlots ? (
            <Skeleton className="h-32 w-full" />
          ) : slotsByDate.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No dated slots in this range. Click &quot;Generate Next 60 Days&quot; above.
            </p>
          ) : (
            <div className="space-y-4">
              {slotsByDate.map(([dateStr, daySlots]) => {
                const allBlocked = daySlots.every((s) => s.isBlocked);
                return (
                  <div key={dateStr} className="rounded-md border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">{dateStr}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={dateStr < todayIST || blockDateMutation.isPending}
                        onClick={() =>
                          blockDateMutation.mutate({ slotDate: dateStr, isBlocked: !allBlocked })
                        }
                      >
                        {allBlocked ? 'Unblock Date' : 'Block Date'}
                      </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {daySlots.map((slot) => (
                        <div
                          key={slot.id}
                          className="flex flex-col gap-2 rounded border p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">
                              {slot.startTime}–{slot.endTime}
                            </span>
                            <Badge variant={slot.isBlocked ? 'destructive' : 'secondary'}>
                              {slot.isBlocked ? 'Blocked' : `${slot.bookedCount}/${slot.capacity}`}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Input
                              aria-label={`Capacity for ${dateStr} ${slot.startTime}`}
                              type="number"
                              min={slot.bookedCount}
                              className="h-7 w-20 text-xs"
                              value={capacityDrafts[slot.id] ?? String(slot.capacity)}
                              onChange={(e) =>
                                setCapacityDrafts((prev) => ({
                                  ...prev,
                                  [slot.id]: e.target.value,
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() =>
                                capacityMutation.mutate({
                                  slotId: slot.id,
                                  capacity: Number(capacityDrafts[slot.id] ?? slot.capacity),
                                })
                              }
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() =>
                                blockSlotMutation.mutate({
                                  slotId: slot.id,
                                  isBlocked: !slot.isBlocked,
                                })
                              }
                            >
                              {slot.isBlocked ? 'Unblock' : 'Block'}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={tplOpen} onOpenChange={setTplOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingTpl ? 'Edit Slot Template' : 'New Slot Template'}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveTemplateMutation.mutate();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="tpl-start">Start (HH:MM)</Label>
                <Input
                  id="tpl-start"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setTplDirty(true);
                  }}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tpl-end">End (HH:MM)</Label>
                <Input
                  id="tpl-end"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    setTplDirty(true);
                  }}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-cap">Default Capacity</Label>
              <Input
                id="tpl-cap"
                type="number"
                min={0}
                value={defaultCapacity}
                onChange={(e) => {
                  setDefaultCapacity(e.target.value);
                  setTplDirty(true);
                }}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTplOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveTemplateMutation.isPending}>
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
