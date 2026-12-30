import { getPayzoConfig } from '../config/env.js';
import { IA1PlanProvider, IA1TopupProvider } from './a1.types.js';
import { A1PlanHttpProvider } from './a1plan.client.js';
import { A1TopupHttpProvider } from './a1topup.client.js';
import { LocalA1SandboxProvider, LocalWebhookDispatcher } from './local-sandbox.provider.js';

const sharedLocalSandbox = new LocalA1SandboxProvider();

export function registerLocalSandboxWebhookDispatcher(fn: LocalWebhookDispatcher): void {
  sharedLocalSandbox.setWebhookDispatcher(fn);
}

export function getA1TopupProvider(): IA1TopupProvider {
  const cfg = getPayzoConfig();
  if (cfg.a1Topup.isConfigured) {
    return new A1TopupHttpProvider(cfg);
  }
  return sharedLocalSandbox;
}

export function getA1PlanProvider(): IA1PlanProvider {
  const cfg = getPayzoConfig();
  if (cfg.a1Plan.isConfigured || cfg.a1Plan.useRemoteSandbox) {
    return new A1PlanHttpProvider(cfg);
  }
  return sharedLocalSandbox;
}

export function getProviderConfigSummary() {
  const cfg = getPayzoConfig();
  const topupMode = cfg.a1Topup.isConfigured
    ? cfg.a1Topup.env === 'live'
      ? 'a1_live'
      : 'a1_sandbox'
    : 'local_sandbox';

  const planMode = cfg.a1Plan.isConfigured
    ? 'a1_live'
    : cfg.a1Plan.useRemoteSandbox
      ? 'a1_sandbox'
      : 'local_sandbox';

  return {
    a1TopupMode: topupMode,
    a1PlanMode: planMode,
    a1TopupConfigured: cfg.a1Topup.isConfigured,
    a1PlanConfigured: cfg.a1Plan.isConfigured,
    razorpayConfigured: cfg.razorpay.isConfigured,
  };
}
