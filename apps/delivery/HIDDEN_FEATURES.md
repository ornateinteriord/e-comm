# Temporarily Hidden Delivery App Features

This document tracks all delivery app (`apps/delivery`) features that have been **temporarily hidden** using a centralized feature-flag config, along with the exact files, line numbers, and instructions to re-enable them safely without breaking any flows.

---

## Quick Re-Enable Instructions

All hidden features are controlled from a single file:

- **`apps/delivery/src/config/featureFlags.ts`**

To re-enable any or all features, open `apps/delivery/src/config/featureFlags.ts` and change the flags from `false` to `true`:

```ts
export const DELIVERY_FEATURE_FLAGS = {
  earnings: true,
  support: true,
  pod: true,
} as const;
```

No routes, components, API hooks, or backend endpoints were deleted—everything remains intact behind `DELIVERY_FEATURE_FLAGS`.

---

## 1. Earnings (`DELIVERY_FEATURE_FLAGS.earnings`)

Hides the **Earnings & COD Ledger** page, navigation tab, and payout amount badges across the app.

| File | Original Lines | What Was Hidden / Gated |
| --- | --- | --- |
| `apps/delivery/src/App.tsx` | L81 | `/earnings` route renders `<Navigate to="/" replace />` instead of `<EarningsPage />` when `earnings` is `false`. |
| `apps/delivery/src/layouts/DeliveryLayout.tsx` | L77–L82 | `NAV_ITEMS` filters out `{ label: 'Earnings', path: '/earnings', icon: <EarningsIcon /> }` so it does not appear in the mobile `BottomNavigation` or desktop `Drawer`. |
| `apps/delivery/src/pages/OrdersFeedPage.tsx` | L375–L387 | Available order card payout chip (`Earn ₹...`) is hidden when `earnings` is `false`. |
| `apps/delivery/src/pages/OrdersFeedPage.tsx` | L581 | Active task button label hides `({formatRupeesFromPaise(task.payoutPaise)})` and shows `Open Live Trip` when `earnings` is `false`. |
| `apps/delivery/src/pages/OrdersFeedPage.tsx` | L626–L630 | History tab delivered order payout amount (`+₹...`) is hidden when `earnings` is `false`. |
| `apps/delivery/src/pages/ActiveDeliveryPage.tsx` | L350–L352 | Trip header `Payout ₹...` text is hidden when `earnings` is `false`. |
| `apps/delivery/src/pages/ActiveDeliveryPage.tsx` | L1049–L1050 | Delivered alert hides `• Trip payout ₹... credited!` suffix when `earnings` is `false`. |

**Preserved:** `EarningsPage.tsx`, `useQuery(['delivery-earnings'])` invalidations, and backend `/delivery/earnings` APIs remain untouched.

---

## 2. Help & Support (`DELIVERY_FEATURE_FLAGS.support`)

Hides the **Rider Support & Queries** pages, navigation shortcuts, profile support card/buttons, active delivery dispatch help link, and background polling to `/delivery/support`.

| File | Original Lines | What Was Hidden / Gated |
| --- | --- | --- |
| `apps/delivery/src/App.tsx` | L83–L84 | `/support` and `/support/:id` routes render `<Navigate to="/" replace />` instead of `<SupportPage />` / `<SupportTicketDetailPage />` when `support` is `false`. |
| `apps/delivery/src/layouts/DeliveryLayout.tsx` | L154–L165 | `useQuery(['delivery-support-summary'])` sets `enabled: isAuthenticated && DELIVERY_FEATURE_FLAGS.support` to avoid background polling while hidden. |
| `apps/delivery/src/layouts/DeliveryLayout.tsx` | L451–L485 | Desktop `Drawer` "Support & Queries" `ListItem` is hidden when `support` is `false`. |
| `apps/delivery/src/layouts/DeliveryLayout.tsx` | L612–L634 | Mobile `AppBar` "Rider Support & Queries" `IconButton` + unread badge is hidden when `support` is `false`. |
| `apps/delivery/src/pages/ProfilePage.tsx` | L140–L150 | `useQuery(['delivery-support-summary'])` sets `enabled: DELIVERY_FEATURE_FLAGS.support` to avoid background polling while hidden. |
| `apps/delivery/src/pages/ProfilePage.tsx` | L391–L399 | "Request Change" button in **Vehicle, Contact & Service Zone** is hidden when `support` is `false`. |
| `apps/delivery/src/pages/ProfilePage.tsx` | L557–L569 | "Raise Query" button on the locked profile `Alert` is hidden when `support` is `false`. |
| `apps/delivery/src/pages/ProfilePage.tsx` | L588–L596 | "Need Doc Update?" button in **KYC Document Uploads** is hidden when `support` is `false`. |
| `apps/delivery/src/pages/ProfilePage.tsx` | L699–L735 | **Help & Support Queries** card (`Open Support` button + active/unread ticket summary) is hidden when `support` is `false`. |
| `apps/delivery/src/pages/ActiveDeliveryPage.tsx` | L1020–L1040 | "Dispatch help for #..." button below "Report an issue" is hidden when `support` is `false`. |

**Preserved:** `SupportPage.tsx`, `SupportTicketDetailPage.tsx`, and backend `/delivery/support` APIs remain untouched.

---

## 3. Proof of Delivery / POD (`DELIVERY_FEATURE_FLAGS.pod`)

Hides the **POD capture inputs** (Parcel Photo Proof upload and Customer Signature pad) inside the delivery completion dialog while **preserving Delivery OTP verification and COD cash collection confirmation** so deliveries can still be completed without breaking the order lifecycle.

| File | Original Lines | What Was Hidden / Gated |
| --- | --- | --- |
| `apps/delivery/src/components/delivery/ProofOfDeliveryDialog.tsx` | L443–L473 | **Parcel Photo Proof (Optional)** upload button and preview are hidden when `pod` is `false`. |
| `apps/delivery/src/components/delivery/ProofOfDeliveryDialog.tsx` | L475 | `<SignaturePad onChange={setSignatureDataUrl} />` is hidden when `pod` is `false`. |

**Preserved:**
- `ProofOfDeliveryDialog.tsx` still handles **4-digit Delivery OTP** verification, **COD collection confirmation**, **Received By** name, and **Handover Notes**, submitting `photoUrl: undefined` and `signatureDataUrl: undefined` (both optional on `/delivery/assignments/:id/complete`).
- `SignaturePad.tsx` and `/delivery/upload-pod` remain untouched.
