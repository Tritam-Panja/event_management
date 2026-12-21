import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AuthUser,
  CustomerAddress,
  CustomerAddressCreateInput,
  CustomerAddressUpdateInput,
  CustomerProfileUpdateInput,
  OtpSendInput,
  OtpSendResponse,
  OtpVerifyInput,
} from '@celebration/shared';
import { ApiClientError, apiFetch } from '@/api/client';
import { clearBookingDraft } from './bookingDraft';

export const CUSTOMER_ME_KEY = ['customer', 'me'] as const;
export const CUSTOMER_ADDRESSES_KEY = ['customer', 'addresses'] as const;

async function fetchCustomerMe(): Promise<AuthUser | null> {
  try {
    const data = await apiFetch<{ user: AuthUser }>('/api/me');
    if (data.user.role !== 'CUSTOMER') {
      return null;
    }
    return data.user;
  } catch (err) {
    if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
      return null;
    }
    throw err;
  }
}

export function useCustomer() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: CUSTOMER_ME_KEY,
    queryFn: fetchCustomerMe,
    retry: false,
    staleTime: 60_000,
  });

  const sendOtpMutation = useMutation({
    mutationFn: (input: OtpSendInput) =>
      apiFetch<OtpSendResponse>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: (input: OtpVerifyInput) =>
      apiFetch<{ user: AuthUser }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(CUSTOMER_ME_KEY, data.user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ loggedOut: true }>('/api/auth/logout', {
        method: 'POST',
      }),
    onSuccess: () => {
      clearBookingDraft();
      queryClient.setQueryData(CUSTOMER_ME_KEY, null);
      queryClient.removeQueries({ queryKey: CUSTOMER_ADDRESSES_KEY });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (input: CustomerProfileUpdateInput) =>
      apiFetch<{ user: AuthUser }>('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(CUSTOMER_ME_KEY, data.user);
    },
  });

  return {
    customer: query.data ?? null,
    isLoading: query.isLoading,
    sendOtp: sendOtpMutation.mutateAsync,
    isSendingOtp: sendOtpMutation.isPending,
    verifyOtp: verifyOtpMutation.mutateAsync,
    isVerifyingOtp: verifyOtpMutation.isPending,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
    updateProfile: updateProfileMutation.mutateAsync,
    isUpdatingProfile: updateProfileMutation.isPending,
  };
}

export function useCustomerAddresses(enabled: boolean) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: CUSTOMER_ADDRESSES_KEY,
    enabled,
    queryFn: async () => {
      const data = await apiFetch<{ addresses: CustomerAddress[] }>('/api/me/addresses');
      return data.addresses;
    },
  });

  const createMutation = useMutation({
    mutationFn: (input: CustomerAddressCreateInput) =>
      apiFetch<{ address: CustomerAddress }>('/api/me/addresses', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_ADDRESSES_KEY });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: CustomerAddressUpdateInput }) =>
      apiFetch<{ address: CustomerAddress }>(`/api/me/addresses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_ADDRESSES_KEY });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deleted: true }>(`/api/me/addresses/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_ADDRESSES_KEY });
    },
  });

  return {
    addresses: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    createAddress: createMutation.mutateAsync,
    updateAddress: updateMutation.mutateAsync,
    deleteAddress: deleteMutation.mutateAsync,
    isMutating:
      createMutation.isPending || updateMutation.isPending || deleteMutation.isPending,
  };
}
