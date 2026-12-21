export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<void>;
}

export class SmsDeliveryError extends Error {
  constructor(message = 'Could not send OTP. Please try again.') {
    super(message);
    this.name = 'SmsDeliveryError';
  }
}
