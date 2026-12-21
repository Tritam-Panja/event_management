import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { availabilityApi } from './api';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [siteName, setSiteName] = useState('Celebration Mumbai');
  const [advancePercentage, setAdvancePercentage] = useState('50');
  const [holdMinutes, setHoldMinutes] = useState('10');
  const [minLeadHours, setMinLeadHours] = useState('6');
  const [slotGenerationDays, setSlotGenerationDays] = useState('60');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [cancellationSummary, setCancellationSummary] = useState('');
  const [whyChooseUs, setWhyChooseUs] = useState('');
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesWarning(dirty);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: availabilityApi.getSettings,
  });

  useEffect(() => {
    if (!data) return;
    setSiteName(String(data.site_name ?? 'Celebration Mumbai'));
    setAdvancePercentage(String(data.advance_percentage ?? 50));
    setHoldMinutes(String(data.hold_minutes ?? 10));
    setMinLeadHours(String(data.min_lead_hours ?? 6));
    setSlotGenerationDays(String(data.slot_generation_days ?? 60));
    setWhatsappNumber(String(data.whatsapp_number ?? '').replace(/\D/g, ''));
    setSupportPhone(String(data.support_phone ?? ''));
    setOwnerEmail(String(data.owner_email ?? ''));
    setCancellationSummary(String(data.cancellation_summary ?? ''));
    setWhyChooseUs(Array.isArray(data.why_choose_us) ? data.why_choose_us.join('\n') : '');
    setDirty(false);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      availabilityApi.updateSettings({
        site_name: siteName.trim(),
        advance_percentage: Number(advancePercentage),
        hold_minutes: Number(holdMinutes),
        min_lead_hours: Number(minLeadHours),
        slot_generation_days: Number(slotGenerationDays),
        whatsapp_number: whatsappNumber.replace(/\D/g, ''),
        support_phone: supportPhone.trim(),
        owner_email: ownerEmail.trim(),
        cancellation_summary: cancellationSummary.trim(),
        why_choose_us: whyChooseUs
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success('Settings saved');
      setDirty(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    },
  });

  if (isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Platform Settings</CardTitle>
        <CardDescription>
          Booking rules, slot generation horizon, contact details, and public copy.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4 max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="set-site-name">Site Name</Label>
            <Input
              id="set-site-name"
              value={siteName}
              onChange={(e) => {
                setSiteName(e.target.value);
                setDirty(true);
              }}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="set-adv">Advance Percentage (1–100)</Label>
              <Input
                id="set-adv"
                type="number"
                min={1}
                max={100}
                value={advancePercentage}
                onChange={(e) => {
                  setAdvancePercentage(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="set-hold">Hold Minutes (5–60)</Label>
              <Input
                id="set-hold"
                type="number"
                min={5}
                max={60}
                value={holdMinutes}
                onChange={(e) => {
                  setHoldMinutes(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="set-lead">Min Lead Hours (0–168)</Label>
              <Input
                id="set-lead"
                type="number"
                min={0}
                max={168}
                value={minLeadHours}
                onChange={(e) => {
                  setMinLeadHours(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="set-gen">Slot Generation Days (7–180)</Label>
              <Input
                id="set-gen"
                type="number"
                min={7}
                max={180}
                value={slotGenerationDays}
                onChange={(e) => {
                  setSlotGenerationDays(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="set-wa">WhatsApp Number (digits only)</Label>
              <Input
                id="set-wa"
                value={whatsappNumber}
                onChange={(e) => {
                  setWhatsappNumber(e.target.value.replace(/\D/g, ''));
                  setDirty(true);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="set-phone">Support Phone</Label>
              <Input
                id="set-phone"
                value={supportPhone}
                onChange={(e) => {
                  setSupportPhone(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="set-email">Owner Email (internal only)</Label>
            <Input
              id="set-email"
              type="email"
              value={ownerEmail}
              onChange={(e) => {
                setOwnerEmail(e.target.value);
                setDirty(true);
              }}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="set-cancel">Cancellation Summary</Label>
            <Textarea
              id="set-cancel"
              rows={2}
              value={cancellationSummary}
              onChange={(e) => {
                setCancellationSummary(e.target.value);
                setDirty(true);
              }}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="set-why">Why Choose Us (one per line)</Label>
            <Textarea
              id="set-why"
              rows={4}
              value={whyChooseUs}
              onChange={(e) => {
                setWhyChooseUs(e.target.value);
                setDirty(true);
              }}
            />
          </div>

          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
