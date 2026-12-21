import type { Env } from '../env.js';
import { ConsoleSmsProvider } from './console.js';
import { Msg91SmsProvider } from './msg91.js';
import type { SmsProvider } from './types.js';

export * from './types.js';
export { ConsoleSmsProvider } from './console.js';
export { Msg91SmsProvider, buildMsg91OtpRequest, type Msg91Config } from './msg91.js';

export function createSmsProvider(env: Env, fetchFn: typeof fetch = fetch): SmsProvider {
  if (env.SMS_PROVIDER === 'msg91') {
    if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID || !env.MSG91_SENDER_ID) {
      throw new Error('MSG91 configuration is incomplete');
    }
    return new Msg91SmsProvider(
      {
        authKey: env.MSG91_AUTH_KEY,
        templateId: env.MSG91_TEMPLATE_ID,
        senderId: env.MSG91_SENDER_ID,
        otpExpiryMinutes: 5,
      },
      fetchFn,
    );
  }

  return new ConsoleSmsProvider(env.NODE_ENV);
}
