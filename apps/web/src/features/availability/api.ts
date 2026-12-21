import type { AdminSettingsUpdateInput } from '@celebration/shared';
import { apiFetch } from '@/api/client';

export interface SlotTemplateItem {
  id: string;
  experienceId: string;
  startTime: string;
  endTime: string;
  defaultCapacity: number;
  isActive: boolean;
}

export interface AdminSlotItem {
  id: string;
  experienceId: string;
  templateId: string | null;
  slotDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  isBlocked: boolean;
}

export interface AffectedBookingWarning {
  message: string;
  affectedBookings: Array<{
    bookingCode: string;
    eventDate: string;
    startTime: string;
    status: string;
  }>;
}

export interface ServiceAreaItem {
  id: string;
  pincode: string;
  areaName: string;
  travelChargePaise: number;
  isActive: boolean;
}

export const availabilityApi = {
  listTemplates: (experienceId: string) =>
    apiFetch<SlotTemplateItem[]>(
      `/api/admin/availability/templates?experienceId=${encodeURIComponent(experienceId)}`,
    ),
  createTemplate: (input: {
    experienceId: string;
    startTime: string;
    endTime: string;
    defaultCapacity: number;
  }) =>
    apiFetch<{ template: SlotTemplateItem; warning: string | null }>(
      '/api/admin/availability/templates',
      { method: 'POST', body: JSON.stringify(input) },
    ),
  updateTemplate: (
    id: string,
    input: {
      startTime?: string;
      endTime?: string;
      defaultCapacity?: number;
      isActive?: boolean;
    },
  ) =>
    apiFetch<{
      template: SlotTemplateItem;
      slotsUpdated: number;
      slotsSkipped: number;
      warning: string | null;
    }>(`/api/admin/availability/templates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  listSlots: (experienceId: string, from: string, to: string) =>
    apiFetch<AdminSlotItem[]>(
      `/api/admin/availability/slots?experienceId=${encodeURIComponent(experienceId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
  generateSlots: (input: { days?: number; experienceId?: string }) =>
    apiFetch<{ createdCount: number }>('/api/admin/availability/slots/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateSlotCapacity: (slotId: string, capacity: number) =>
    apiFetch<AdminSlotItem>(`/api/admin/availability/slots/${slotId}/capacity`, {
      method: 'PATCH',
      body: JSON.stringify({ capacity }),
    }),
  blockSlot: (slotId: string, isBlocked: boolean) =>
    apiFetch<{ slot: AdminSlotItem; warning: AffectedBookingWarning | null }>(
      `/api/admin/availability/slots/${slotId}/block`,
      { method: 'PATCH', body: JSON.stringify({ isBlocked }) },
    ),
  blockDate: (experienceId: string, slotDate: string, isBlocked: boolean) =>
    apiFetch<{ updatedCount: number; warning: AffectedBookingWarning | null }>(
      '/api/admin/availability/slots/block-date',
      { method: 'POST', body: JSON.stringify({ experienceId, slotDate, isBlocked }) },
    ),

  listServiceAreas: () => apiFetch<ServiceAreaItem[]>('/api/admin/availability/service-areas'),
  createServiceArea: (input: {
    pincode: string;
    areaName: string;
    travelChargePaise: number;
    isActive?: boolean;
  }) =>
    apiFetch<ServiceAreaItem>('/api/admin/availability/service-areas', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateServiceArea: (
    id: string,
    input: { pincode?: string; areaName?: string; travelChargePaise?: number; isActive?: boolean },
  ) =>
    apiFetch<ServiceAreaItem>(`/api/admin/availability/service-areas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  getSettings: () => apiFetch<Record<string, unknown>>('/api/admin/settings'),
  updateSettings: (input: AdminSettingsUpdateInput) =>
    apiFetch<Record<string, unknown>>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
};
