/**
 * Temporary Delivery App Feature Flags
 *
 * Set any flag to `true` to re-enable the feature immediately.
 * Full details, file paths, and line numbers are documented in:
 * `apps/delivery/HIDDEN_FEATURES.md`
 */
export const DELIVERY_FEATURE_FLAGS = {
  /** Earnings & COD Ledger page, navigation tab, and payout chips */
  earnings: false,
  /** Rider Help & Support pages, navigation links, profile card, and dispatch help shortcut */
  support: false,
  /** Proof of Delivery (POD) capture fields: Parcel Photo Proof & SignaturePad */
  pod: false,
} as const;
