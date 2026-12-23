import axios from 'axios';
import { createLogger } from '@ornate/logger';

const log = createLogger('sms-service');

export interface SmsSendResult {
  success: boolean;
  simulated: boolean;
  provider: 'fast2sms' | 'msg91' | 'twilio' | 'none';
  recipient: string;
  message: string;
  messageId?: string;
  error?: string;
}

function normalizeIndianDigits(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

class SmsService {
  async sendSms(params: { to: string; message: string }): Promise<SmsSendResult> {
    const clean10 = normalizeIndianDigits(params.to);
    if (clean10.length !== 10) {
      return {
        success: false,
        simulated: false,
        provider: 'none',
        recipient: String(params.to || ''),
        message: params.message,
        error: 'Invalid 10-digit Indian mobile number for SMS.',
      };
    }

    const fast2smsKey = (process.env.FAST2SMS_API_KEY || '').trim();
    if (fast2smsKey) {
      try {
        const res = await axios.post(
          'https://www.fast2sms.com/dev/bulkV2',
          {
            route: (process.env.FAST2SMS_ROUTE || 'q').trim(),
            message: params.message,
            language: 'english',
            flash: 0,
            numbers: clean10,
          },
          {
            headers: {
              authorization: fast2smsKey,
              'Content-Type': 'application/json',
            },
            timeout: 8000,
          },
        );
        return {
          success: Boolean(res.data?.return),
          simulated: false,
          provider: 'fast2sms',
          recipient: `+91${clean10}`,
          message: params.message,
          messageId: String(res.data?.request_id || ''),
        };
      } catch (err: any) {
        log.warn({ err: err?.response?.data || err?.message, recipient: clean10 }, 'Fast2SMS dispatch failed');
        return {
          success: false,
          simulated: false,
          provider: 'fast2sms',
          recipient: `+91${clean10}`,
          message: params.message,
          error: err?.response?.data?.message || err?.message || 'Fast2SMS error',
        };
      }
    }

    const msg91Key = (process.env.MSG91_AUTH_KEY || '').trim();
    const msg91Sender = (process.env.MSG91_SENDER_ID || 'ESHOPY').trim();
    if (msg91Key) {
      try {
        const res = await axios.post(
          'https://api.msg91.com/api/v2/sendsms',
          {
            sender: msg91Sender,
            route: '4',
            country: '91',
            sms: [{ message: params.message, to: [clean10] }],
          },
          {
            headers: {
              authkey: msg91Key,
              'Content-Type': 'application/json',
            },
            timeout: 8000,
          },
        );
        return {
          success: true,
          simulated: false,
          provider: 'msg91',
          recipient: `+91${clean10}`,
          message: params.message,
          messageId: String(res.data?.message || ''),
        };
      } catch (err: any) {
        log.warn({ err: err?.response?.data || err?.message, recipient: clean10 }, 'MSG91 SMS dispatch failed');
        return {
          success: false,
          simulated: false,
          provider: 'msg91',
          recipient: `+91${clean10}`,
          message: params.message,
          error: err?.message || 'MSG91 error',
        };
      }
    }

    const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
    if (twilioSid && twilioToken && twilioFrom) {
      try {
        const body = new URLSearchParams({
          To: `+91${clean10}`,
          From: twilioFrom,
          Body: params.message,
        });
        const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
        const res = await axios.post(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          body.toString(),
          {
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            timeout: 8000,
          },
        );
        return {
          success: true,
          simulated: false,
          provider: 'twilio',
          recipient: `+91${clean10}`,
          message: params.message,
          messageId: String(res.data?.sid || ''),
        };
      } catch (err: any) {
        log.warn({ err: err?.response?.data || err?.message, recipient: clean10 }, 'Twilio SMS dispatch failed');
        return {
          success: false,
          simulated: false,
          provider: 'twilio',
          recipient: `+91${clean10}`,
          message: params.message,
          error: err?.message || 'Twilio error',
        };
      }
    }

    log.info({ recipient: `+91${clean10}`, message: params.message }, 'SMS simulated (no FAST2SMS/MSG91/TWILIO key configured)');
    return {
      success: true,
      simulated: true,
      provider: 'none',
      recipient: `+91${clean10}`,
      message: params.message,
    };
  }

  async sendDeliveryOtpSms(params: {
    to: string;
    name?: string;
    orderNumber: string;
    otp: string;
    partnerName?: string;
  }): Promise<SmsSendResult> {
    const partnerSuffix = params.partnerName ? ` with ${params.partnerName}` : '';
    const msg = `VayGo Delivery PIN for #${params.orderNumber} is ${params.otp}. Share this 4-digit PIN${partnerSuffix} only when checking cargo at drop.`;
    return this.sendSms({ to: params.to, message: msg });
  }
}

export const smsService = new SmsService();
