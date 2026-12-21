import { maskPhone } from '@celebration/shared';
import { logger } from '../logger.js';
import { SmsDeliveryError, type SmsProvider } from './types.js';

export interface Msg91Config {
  authKey: string;
  templateId: string;
  senderId: string;
  otpExpiryMinutes?: number;
}

const MSG91_OTP_ENDPOINT = 'https://control.msg91.com/api/v5/otp';
const MSG91_TIMEOUT_MS = 10_000;

/**
 * Builds the MSG91 v5 Send OTP HTTP request per MSG91's official Send OTP API v5 docs
 * (https://control.msg91.com/api/v5/otp).
 */
export function buildMsg91OtpRequest(
  phone: string,
  code: string,
  config: Msg91Config,
): { url: string; init: RequestInit } {
  const params = new URLSearchParams({
    template_id: config.templateId,
    mobile: `91${phone}`,
    otp: code,
    otp_length: '6',
    otp_expiry: String(config.otpExpiryMinutes ?? 5),
    sender: config.senderId,
  });

  return {
    url: `${MSG91_OTP_ENDPOINT}?${params.toString()}`,
    init: {
      method: 'POST',
      headers: {
        authkey: config.authKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(MSG91_TIMEOUT_MS),
    },
  };
}

export class Msg91SmsProvider implements SmsProvider {
  private readonly config: Msg91Config;
  private readonly fetchFn: typeof fetch;

  constructor(config: Msg91Config, fetchFn: typeof fetch = fetch) {
    this.config = config;
    this.fetchFn = fetchFn;
  }

  async sendOtp(phone: string, code: string): Promise<void> {
    const { url, init } = buildMsg91OtpRequest(phone, code, this.config);

    let response: Response;
    try {
      // Single attempt only; no retries to avoid sending duplicate OTPs.
      response = await this.fetchFn(url, init);
    } catch {
      logger.warn({ maskedPhone: maskPhone(phone) }, 'MSG91 OTP request failed or timed out');
      throw new SmsDeliveryError();
    }

    if (!response.ok) {
      logger.warn(
        { maskedPhone: maskPhone(phone), status: response.status },
        'MSG91 OTP request returned non-OK status',
      );
      throw new SmsDeliveryError();
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      logger.warn({ maskedPhone: maskPhone(phone) }, 'MSG91 OTP response was not valid JSON');
      throw new SmsDeliveryError();
    }

    const type =
      typeof payload === 'object' && payload !== null && 'type' in payload
        ? (payload as { type?: unknown }).type
        : undefined;

    if (type !== 'success') {
      logger.warn({ maskedPhone: maskPhone(phone) }, 'MSG91 OTP response did not indicate success');
      throw new SmsDeliveryError();
    }
  }
}
