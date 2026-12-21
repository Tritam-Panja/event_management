import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  otpSendSchema,
  otpVerifySchema,
  type AuthUser,
  type OtpSendInput,
  type OtpVerifyInput,
} from '@celebration/shared';
import { ApiClientError } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCustomer } from './useCustomer';

interface CustomerLoginFormProps {
  onSuccess: (user: AuthUser) => void;
  title?: string;
  description?: string;
}

export function CustomerLoginForm({
  onSuccess,
  title = 'Sign in with your mobile number',
  description = 'We will send a 6-digit OTP via SMS to verify your number.',
}: CustomerLoginFormProps) {
  const { sendOtp, isSendingOtp, verifyOtp, isVerifyingOtp } = useCustomer();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);

  const phoneForm = useForm<OtpSendInput>({
    resolver: zodResolver(otpSendSchema),
    defaultValues: { phone: '' },
  });

  const otpForm = useForm<OtpVerifyInput>({
    resolver: zodResolver(otpVerifySchema),
    defaultValues: { phone: '', code: '' },
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSendOtp = async (values: OtpSendInput) => {
    setServerError(null);
    try {
      const res = await sendOtp({ phone: values.phone });
      setPhone(values.phone);
      otpForm.reset({ phone: values.phone, code: '' });
      setCooldown(res.cooldownSeconds);
      setStep('otp');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setServerError(err.message || 'Too many OTP requests. Please try again later.');
      } else {
        setServerError(err instanceof Error ? err.message : 'Could not send OTP.');
      }
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !phone) return;
    setServerError(null);
    try {
      const res = await sendOtp({ phone });
      setCooldown(res.cooldownSeconds);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setServerError(err.message || 'Please wait before requesting another OTP.');
      } else {
        setServerError(err instanceof Error ? err.message : 'Could not resend OTP.');
      }
    }
  };

  const handleVerifyOtp = async (values: OtpVerifyInput) => {
    setServerError(null);
    try {
      const res = await verifyOtp({ phone, code: values.code });
      onSuccess(res.user);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setServerError('Too many failed attempts. Please try again in 15 minutes.');
      } else {
        setServerError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {serverError}
        </div>
      )}

      {step === 'phone' ? (
        <form onSubmit={phoneForm.handleSubmit(handleSendOtp)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="customer-phone">Mobile number</Label>
            <Input
              id="customer-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="e.g. 9876543210"
              {...phoneForm.register('phone')}
            />
            {phoneForm.formState.errors.phone && (
              <p className="text-xs text-destructive">
                {phoneForm.formState.errors.phone.message}
              </p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={isSendingOtp}>
            {isSendingOtp ? 'Sending OTP...' : 'Send OTP'}
          </Button>
        </form>
      ) : (
        <form onSubmit={otpForm.handleSubmit(handleVerifyOtp)} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>OTP sent to +91 {phone}</span>
            <button
              type="button"
              onClick={() => {
                setServerError(null);
                setStep('phone');
              }}
              className="underline hover:text-foreground"
            >
              Change number
            </button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="customer-otp">6-digit OTP</Label>
            <Input
              id="customer-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="Enter 6-digit code"
              {...otpForm.register('code')}
            />
            {otpForm.formState.errors.code && (
              <p className="text-xs text-destructive">{otpForm.formState.errors.code.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isVerifyingOtp}>
            {isVerifyingOtp ? 'Verifying...' : 'Verify & Continue'}
          </Button>

          <div className="text-center text-xs text-muted-foreground">
            {cooldown > 0 ? (
              <span>Resend OTP in {cooldown}s</span>
            ) : (
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={isSendingOtp}
                className="font-medium text-foreground underline"
              >
                {isSendingOtp ? 'Resending...' : 'Resend OTP'}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
