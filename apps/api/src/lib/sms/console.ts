import { maskPhone } from '@celebration/shared';
import { logger } from '../logger.js';
import type { SmsProvider } from './types.js';

export class ConsoleSmsProvider implements SmsProvider {
  private readonly nodeEnv: 'development' | 'test' | 'production';

  constructor(nodeEnv: 'development' | 'test' | 'production') {
    this.nodeEnv = nodeEnv;
  }

  async sendOtp(phone: string, code: string): Promise<void> {
    if (this.nodeEnv === 'production') {
      throw new Error('ConsoleSmsProvider cannot be used in production');
    }
    if (this.nodeEnv === 'development') {
      // eslint-disable-next-line no-console
      console.info(`[SMS:console] OTP for ${maskPhone(phone)} (${phone}): ${code}`);
    }
    logger.debug({ maskedPhone: maskPhone(phone) }, 'ConsoleSmsProvider dispatched OTP');
  }
}
