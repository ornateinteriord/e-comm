import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import axios, { AxiosError } from 'axios';
import { createLogger } from '@ornate/logger';

const log = createLogger('whatsapp-service');

export interface WhatsAppConfig {
  token?: string;
  phoneNumberId?: string;
  appId?: string;
  businessAccountId?: string;
  apiVersion: string;
  templateLanguage: string;
}

export interface SendWhatsAppTextOptions {
  to: string;
  message: string;
  previewUrl?: boolean;
}

export interface SendWhatsAppTemplateOptions {
  to: string;
  templateName?: string;
  languageCode?: string;
  components?: any[];
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  recipient: string;
  type: 'text' | 'template';
  data?: any;
  error?: {
    code?: string | number;
    message: string;
    details?: any;
    fbtrace_id?: string;
  };
}

export class WhatsAppService {
  private config: WhatsAppConfig;

  constructor() {
    this.config = this.loadConfig();
  }

  public reloadConfig(): void {
    const candidatePaths = [
      path.resolve(process.cwd(), '../../.env'),
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), 'services/notification-service/.env'),
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        dotenv.config({ path: p, override: true });
      }
    }
    this.config = this.loadConfig();
    log.info({ configured: this.isConfigured(), phoneNumberId: this.config.phoneNumberId }, 'WhatsApp config reloaded');
  }

  private loadConfig(): WhatsAppConfig {
    if (!process.env.WHATSAPP_TOKEN) {
      const candidatePaths = [
        path.resolve(process.cwd(), '../../.env'),
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), 'services/notification-service/.env'),
      ];
      for (const p of candidatePaths) {
        if (fs.existsSync(p)) {
          dotenv.config({ path: p, override: true });
        }
      }
    }

    return {
      token: (process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || '').trim(),
      phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || '1490530494134515').trim(),
      appId: (process.env.WHATSAPP_APP_ID || '2719957848437443').trim(),
      businessAccountId: (
        process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ||
        process.env.WHATSAPP_MESSAGING_ACCOUNT_ID ||
        '1861063598359054'
      ).trim(),
      apiVersion: (process.env.WHATSAPP_API_VERSION || 'v21.0').trim(),
      templateLanguage: (process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en').trim(),
    };
  }

  public isConfigured(): boolean {
    return Boolean(this.config.token && this.config.phoneNumberId);
  }

  public getPublicConfig() {
    return {
      configured: this.isConfigured(),
      phoneNumberId: this.config.phoneNumberId || null,
      appId: this.config.appId || null,
      businessAccountId: this.config.businessAccountId || null,
      apiVersion: this.config.apiVersion,
      hasToken: Boolean(this.config.token),
      webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || null,
    };
  }

  /**
   * Normalizes incoming phone numbers to international E.164 digits format (without '+').
   * Examples:
   *  "+91 98765 43210" -> "919876543210"
   *  "9876543210"      -> "919876543210" (default Indian country code 91)
   *  "09876543210"     -> "919876543210"
   */
  public normalizePhoneNumber(phone: string, defaultCountryCode = '91'): string {
    if (!phone) return '';
    // Strip everything except digits
    let cleaned = phone.replace(/\D/g, '');

    // If starts with 0 and 11 digits (e.g. 09876543210 in India), drop the leading 0
    if (cleaned.startsWith('0') && cleaned.length === 11) {
      cleaned = cleaned.substring(1);
    }

    // Standard 10-digit mobile number: prepend default country code (91)
    if (cleaned.length === 10) {
      cleaned = `${defaultCountryCode}${cleaned}`;
    }

    return cleaned;
  }

  /**
   * Send a freeform text message (valid within 24hr service window or to whitelisted test numbers in sandbox)
   */
  public async sendTextMessage(options: SendWhatsAppTextOptions): Promise<WhatsAppSendResult> {
    const recipient = this.normalizePhoneNumber(options.to);
    if (!recipient) {
      return {
        success: false,
        recipient: options.to,
        type: 'text',
        error: { code: 'INVALID_PHONE_NUMBER', message: 'Recipient phone number is invalid or empty.' },
      };
    }

    if (!options.message || !options.message.trim()) {
      return {
        success: false,
        recipient,
        type: 'text',
        error: { code: 'EMPTY_MESSAGE', message: 'Message text cannot be empty.' },
      };
    }

    if (!this.isConfigured()) {
      return {
        success: false,
        recipient,
        type: 'text',
        error: {
          code: 'WHATSAPP_NOT_CONFIGURED',
          message: 'WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing from environment.',
        },
      };
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'text',
      text: {
        preview_url: Boolean(options.previewUrl ?? true),
        body: options.message,
      },
    };

    return this.dispatchMetaRequest(recipient, payload, 'text');
  }

  /**
   * Send an official WhatsApp pre-approved Template message (e.g. hello_world for testing, or order_confirmation)
   */
  public async sendTemplateMessage(options: SendWhatsAppTemplateOptions): Promise<WhatsAppSendResult> {
    const recipient = this.normalizePhoneNumber(options.to);
    if (!recipient) {
      return {
        success: false,
        recipient: options.to,
        type: 'template',
        error: { code: 'INVALID_PHONE_NUMBER', message: 'Recipient phone number is invalid or empty.' },
      };
    }

    if (!this.isConfigured()) {
      return {
        success: false,
        recipient,
        type: 'template',
        error: {
          code: 'WHATSAPP_NOT_CONFIGURED',
          message: 'WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing from environment.',
        },
      };
    }

    const templateName = options.templateName || 'hello_world';
    const languageCode = options.languageCode || 'en_US';

    const payload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'template',
      template: {
        name: templateName,
        language: {
          code: languageCode,
        },
      },
    };

    if (options.components && Array.isArray(options.components) && options.components.length > 0) {
      payload.template.components = options.components;
    }

    return this.dispatchMetaRequest(recipient, payload, 'template');
  }

  /**
   * Sanitizes a Meta template variable value (cannot be empty or contain newlines/tabs/4+ spaces).
   */
  private sanitizeTemplateParam(value: unknown, fallback = 'N/A'): string {
    const cleaned = String(value ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{4,}/g, ' ')
      .trim();
    return cleaned || fallback;
  }

  /**
   * Uploads a media file (e.g. PDF invoice) to Meta WhatsApp Media API and returns the media ID.
   */
  public async uploadMedia(
    buffer: Buffer,
    filename: string,
    mimeType = 'application/pdf',
  ): Promise<string | null> {
    if (!this.isConfigured() || !buffer || buffer.length === 0) {
      return null;
    }

    try {
      const form = new FormData();
      form.append('messaging_product', 'whatsapp');
      form.append('type', mimeType);
      form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), filename);

      const url = `https://graph.facebook.com/${this.config.apiVersion}/${this.config.phoneNumberId}/media`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.token}`,
        },
        body: form,
      });

      const data = (await resp.json()) as { id?: string; error?: unknown };
      if (!resp.ok || !data?.id) {
        log.warn({ status: resp.status, data, filename }, 'Failed to upload media to Meta WhatsApp API');
        return null;
      }

      log.info({ mediaId: data.id, filename }, 'Uploaded media to Meta WhatsApp API');
      return data.id;
    } catch (err: any) {
      log.warn({ err: err?.message, filename }, 'Error uploading media to Meta WhatsApp API');
      return null;
    }
  }

  /**
   * Sends a pre-approved Meta template first, falling back to freeform text if the template
   * is not yet approved/available in Meta (e.g. error codes 132001 / 132000 / 132015).
   */
  private async sendTemplateWithFallback(options: {
    to: string;
    templateName: string;
    bodyParams: unknown[];
    headerComponents?: any[];
    buttonComponents?: any[];
    fallbackText: string;
    previewUrl?: boolean;
  }): Promise<WhatsAppSendResult> {
    const components: any[] = [...(options.headerComponents || [])];
    if (options.bodyParams.length > 0) {
      components.push({
        type: 'body',
        parameters: options.bodyParams.map((param) => ({
          type: 'text',
          text: this.sanitizeTemplateParam(param),
        })),
      });
    }
    if (options.buttonComponents && options.buttonComponents.length > 0) {
      components.push(...options.buttonComponents);
    }

    const templateRes = await this.sendTemplateMessage({
      to: options.to,
      templateName: options.templateName,
      languageCode: this.config.templateLanguage,
      components: components.length > 0 ? components : undefined,
    });

    if (templateRes.success) {
      return templateRes;
    }

    const errCode = Number(templateRes.error?.code);
    const shouldFallback = [132000, 132001, 132012, 132015, 132016].includes(errCode);
    if (!shouldFallback) {
      return templateRes;
    }

    log.warn(
      { templateName: options.templateName, errCode, recipient: templateRes.recipient },
      'WhatsApp template unavailable/unapproved yet; falling back to freeform text',
    );

    return this.sendTextMessage({
      to: options.to,
      message: options.fallbackText,
      previewUrl: options.previewUrl,
    });
  }

  private buildOrderUrlButtonComponent(orderNumber: string) {
    return [
      {
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [
          {
            type: 'text',
            text: this.sanitizeTemplateParam(orderNumber),
          },
        ],
      },
    ];
  }

  /**
   * 1. Send Welcome WhatsApp Message
   */
  public async sendWelcomeWhatsApp(data: {
    to: string;
    name: string;
    customerId?: string;
    loginUrl?: string;
  }): Promise<WhatsAppSendResult> {
    const safeName = data.name || 'Shopper';
    const loginUrl = data.loginUrl || 'https://eshopy.biz/login';

    const message = [
      `🎉 *Welcome to E-Shopy, ${safeName}!*`,
      '',
      `Thank you for creating your account with us. We are delighted to have you as part of our shopping community!`,
      '',
      data.customerId ? `🆔 *Customer ID:* ${data.customerId}` : null,
      `🌐 *Shop / Login Online:* ${loginUrl}`,
      '',
      `Explore thousands of verified products with fast doorstep delivery and unbeatable prices across India.`,
      '',
      `Need assistance?`,
      `📞 Helpline: +91 7676518566`,
      `✉️ Email: eshopy650@gmail.com`,
      '',
      `_Team E-Shopy • www.eshopy.biz_`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    return this.sendTemplateWithFallback({
      to: data.to,
      templateName: 'eshopy_welcome',
      bodyParams: [safeName, data.customerId || 'N/A', loginUrl],
      fallbackText: message,
      previewUrl: true,
    });
  }

  /**
   * 2. Send Order Confirmed & Paid WhatsApp Message
   */
  public async sendOrderConfirmedWhatsApp(data: {
    to: string;
    name: string;
    orderNumber: string;
    grandTotal: number; // in paise
    itemCount?: number;
    paymentMethod?: string;
    invoiceNumber?: string;
    pdfBuffer?: Buffer;
  }): Promise<WhatsAppSendResult> {
    const safeName = data.name || 'Valued Customer';
    const totalRupees = ((data.grandTotal || 0) / 100).toFixed(2);
    const orderNum = data.orderNumber;
    const paymentMethodText = data.paymentMethod ? ` (${data.paymentMethod.toUpperCase()})` : '';
    const invoiceFilename = `Tax-Invoice-${data.invoiceNumber || orderNum}.pdf`;

    let headerComponents: any[] | undefined;
    if (data.pdfBuffer && data.pdfBuffer.length > 0) {
      const mediaId = await this.uploadMedia(data.pdfBuffer, invoiceFilename, 'application/pdf');
      if (mediaId) {
        headerComponents = [
          {
            type: 'header',
            parameters: [
              {
                type: 'document',
                document: {
                  id: mediaId,
                  filename: invoiceFilename,
                },
              },
            ],
          },
        ];
      }
    }

    const message = [
      `🛍️ *Order Confirmed!*`,
      '',
      `Dear ${safeName}, your order *#${orderNum}* has been successfully placed and payment is verified! ✓`,
      '',
      `📦 *Items:* ${data.itemCount ?? 1} item(s)`,
      `💰 *Total Amount:* ₹${totalRupees}${paymentMethodText}`,
      `📑 *Tax Invoice:* We have generated your GST tax invoice and sent a copy to your registered email.`,
      '',
      `Track your order status live anytime:`,
      `👉 https://www.eshopy.biz/orders/${orderNum}`,
      '',
      `We are preparing your package for dispatch. You will receive courier tracking details once your shipment leaves our warehouse.`,
      '',
      `Support: +91 7676518566 | eshopy650@gmail.com`,
      `_E-Shopy Retail (Pvt Ltd)_`,
    ].join('\n');

    return this.sendTemplateWithFallback({
      to: data.to,
      templateName: 'eshopy_product_order_confirmed',
      headerComponents,
      bodyParams: [safeName, orderNum, String(data.itemCount ?? 1), totalRupees],
      buttonComponents: this.buildOrderUrlButtonComponent(orderNum),
      fallbackText: message,
      previewUrl: true,
    });
  }

  /**
   * 3. Send Order Dispatched WhatsApp Message
   */
  public async sendOrderDispatchedWhatsApp(data: {
    to: string;
    name: string;
    orderNumber: string;
    courierName?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    deliveryOtp?: string;
  }): Promise<WhatsAppSendResult> {
    const safeName = data.name || 'Customer';
    const courier = data.courierName || 'Our Trusted Courier Partner';

    const message = [
      `🚚 *Your Order is on the Way!*`,
      '',
      `Dear ${safeName}, great news! Order *#${data.orderNumber}* has been dispatched from our facility.`,
      '',
      `📦 *Courier Partner:* ${courier}`,
      data.trackingNumber ? `🔢 *Tracking (AWB):* ${data.trackingNumber}` : null,
      data.deliveryOtp ? `🔑 *Delivery Confirmation OTP:* *${data.deliveryOtp}*` : null,
      data.trackingUrl ? `🔗 *Track Live:* ${data.trackingUrl}` : `🔗 *Track Live:* https://www.eshopy.biz/orders/${data.orderNumber}`,
      '',
      data.deliveryOtp
        ? `Share this 4-digit OTP with your E-Shopy rider only after inspecting and receiving your parcel.`
        : `Please ensure someone is available at the delivery address to receive the parcel.`,
      '',
      `Helpline: +91 7676518566 | help@eshopy.biz`,
      `_E-Shopy Fast Fulfillment_`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    return this.sendTemplateWithFallback({
      to: data.to,
      templateName: 'eshopy_product_order_dispatched',
      bodyParams: [
        safeName,
        data.orderNumber,
        courier,
        data.trackingNumber || 'N/A',
      ],
      buttonComponents: this.buildOrderUrlButtonComponent(data.orderNumber),
      fallbackText: message,
      previewUrl: true,
    });
  }

  /**
   * 4. Send Order Delivered WhatsApp Message
   */
  public async sendOrderDeliveredWhatsApp(data: {
    to: string;
    name: string;
    orderNumber: string;
  }): Promise<WhatsAppSendResult> {
    const safeName = data.name || 'Customer';

    const message = [
      `📦 *Order Delivered Successfully!*`,
      '',
      `Dear ${safeName}, your order *#${data.orderNumber}* has been delivered.`,
      '',
      `We hope you love your purchase! If you have any feedback or concerns, our customer support is always here for you.`,
      '',
      `Rate your experience:`,
      `👉 https://www.eshopy.biz/orders/${data.orderNumber}`,
      '',
      `Thank you for shopping with E-Shopy! ✨`,
      `Support: +91 7676518566 | eshopy650@gmail.com`,
    ].join('\n');

    return this.sendTemplateWithFallback({
      to: data.to,
      templateName: 'eshopy_delivery_success',
      bodyParams: [safeName, data.orderNumber],
      buttonComponents: this.buildOrderUrlButtonComponent(data.orderNumber),
      fallbackText: message,
      previewUrl: true,
    });
  }

  /**
   * 5. Send Order Cancelled WhatsApp Message
   */
  public async sendOrderCancelledWhatsApp(data: {
    to: string;
    name: string;
    orderNumber: string;
    refundRupees?: string | number;
    reason?: string;
  }): Promise<WhatsAppSendResult> {
    const safeName = data.name || 'Customer';

    const message = [
      `⚠️ *Order Cancelled - #${data.orderNumber}*`,
      '',
      `Dear ${safeName}, your order *#${data.orderNumber}* has been cancelled.`,
      data.reason ? `📝 *Reason:* ${data.reason}` : null,
      data.refundRupees
        ? `💳 *Refund Amount:* ₹${data.refundRupees} (processed to your original payment method / E-Shopy Wallet)`
        : null,
      '',
      `For any queries or assistance regarding refunds, please reach out to our support team:`,
      `📞 +91 7676518566`,
      `✉️ eshopy650@gmail.com`,
      '',
      `_E-Shopy Customer Support_`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    return this.sendTemplateWithFallback({
      to: data.to,
      templateName: 'eshopy_product_order_cancelled',
      bodyParams: [
        safeName,
        data.orderNumber,
        data.reason || 'Requested by customer',
        data.refundRupees ?? '0.00',
      ],
      fallbackText: message,
      previewUrl: false,
    });
  }

  /**
   * 6. Send / Resend Delivery Confirmation OTP WhatsApp Message
   */
  public async sendDeliveryOtpWhatsApp(data: {
    to: string;
    name: string;
    orderNumber: string;
    otp: string;
    partnerName?: string;
  }): Promise<WhatsAppSendResult> {
    const safeName = data.name || 'Customer';
    const riderLabel = data.partnerName || 'your E-Shopy rider';

    const message = [
      `🔑 *Delivery Confirmation OTP: ${data.otp}*`,
      '',
      `Hello ${safeName}, use OTP *${data.otp}* to confirm handover of your order *#${data.orderNumber}*.`,
      '',
      `Share this 4-digit code with ${riderLabel} only after receiving your parcel. Any previous OTP is now replaced.`,
      '',
      `Support: +91 7676518566 | eshopy650@gmail.com`,
      `_E-Shopy Express Delivery_`,
    ].join('\n');

    return this.sendTextMessage({
      to: data.to,
      message,
      previewUrl: false,
    });
  }

  private async dispatchMetaRequest(
    recipient: string,
    payload: any,
    type: 'text' | 'template',
  ): Promise<WhatsAppSendResult> {
    const url = `https://graph.facebook.com/${this.config.apiVersion}/${this.config.phoneNumberId}/messages`;

    try {
      log.info({ recipient, type, phoneNumberId: this.config.phoneNumberId }, 'Dispatching WhatsApp message to Meta');

      const response = await axios.post(url, payload, {
        headers: {
          Authorization: `Bearer ${this.config.token}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      });

      const responseData = response.data;
      const messageId = responseData?.messages?.[0]?.id;

      log.info({ recipient, messageId, status: response.status }, 'WhatsApp message accepted by Meta API');

      return {
        success: true,
        messageId,
        recipient,
        type,
        data: responseData,
      };
    } catch (err: any) {
      const axiosErr = err as AxiosError<any>;
      const metaError = axiosErr.response?.data?.error;

      log.error(
        {
          recipient,
          type,
          status: axiosErr.response?.status,
          metaError,
          rawError: axiosErr.message,
        },
        'WhatsApp dispatch failed',
      );

      let friendlyMessage =
        metaError?.message ||
        (axiosErr.response?.status === 401
          ? 'Invalid or expired WhatsApp Access Token.'
          : axiosErr.response?.status === 400
            ? 'Bad Request: Check recipient phone number or message format.'
            : axiosErr.message || 'Failed to dispatch WhatsApp message.');

      if (metaError?.code === 190 || axiosErr.response?.status === 401) {
        friendlyMessage =
          `Authentication Error (Code 190): WhatsApp token is expired, invalid, or unauthorized for Phone Number ID ${this.config.phoneNumberId}. Ensure the token is updated in .env and the service reloaded.`;
      }

      return {
        success: false,
        recipient,
        type,
        error: {
          code: metaError?.code || axiosErr.response?.status || 'META_API_ERROR',
          message: friendlyMessage,
          details: metaError || axiosErr.response?.data || axiosErr.message,
          fbtrace_id: metaError?.fbtrace_id,
        },
      };
    }
  }
}

export const whatsappService = new WhatsAppService();

