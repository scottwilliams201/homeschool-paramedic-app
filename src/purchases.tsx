import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import Purchases, { CustomerInfo, PurchasesPackage } from 'react-native-purchases';
import { CONFIG } from './config';

interface PState {
  pro: boolean;                    // has paid access
  available: boolean;              // store is set up and reachable
  pkg: PurchasesPackage | null;    // what we sell (current offering's first package)
  busy: boolean;
  buy: () => Promise<string | null>;      // returns an error message, or null on success/cancel
  restore: () => Promise<string>;         // returns a message for the user
}
const Ctx = createContext<PState | null>(null);
export const usePurchases = () => useContext(Ctx)!;

const hasPro = (i: CustomerInfo | null) => !!i?.entitlements.active[CONFIG.entitlement];

export function PurchasesProvider({ children }: { children: React.ReactNode }) {
  const key = Platform.OS === 'ios' ? CONFIG.revenueCatIosKey : Platform.OS === 'android' ? CONFIG.revenueCatAndroidKey : '';
  // Until the store keys exist, development builds and the browser preview act unlocked so the app can be tested end to end.
  const [pro, setPro] = useState(!key && (__DEV__ || Platform.OS === 'web'));
  const [pkg, setPkg] = useState<PurchasesPackage | null>(null);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!key) return;
    try { Purchases.configure({ apiKey: key }); } catch { return; }
    Purchases.addCustomerInfoUpdateListener(i => setPro(hasPro(i)));
    Purchases.getCustomerInfo().then(i => setPro(hasPro(i))).catch(() => {});
    Purchases.getOfferings().then(o => {
      const p = o.current?.availablePackages[0] ?? null;
      setPkg(p); setAvailable(!!p);
    }).catch(() => setAvailable(false));
  }, [key]);

  const buy = useCallback(async () => {
    if (!pkg) return 'The App Store is not reachable right now. Please try again in a moment.';
    setBusy(true);
    try { const r = await Purchases.purchasePackage(pkg); setPro(hasPro(r.customerInfo)); return null; }
    catch (e: any) { return e?.userCancelled ? null : (e?.message || 'The purchase did not go through.'); }
    finally { setBusy(false); }
  }, [pkg]);

  const restore = useCallback(async () => {
    if (!key) return 'Purchases are not set up in this test build.';
    setBusy(true);
    try { const i = await Purchases.restorePurchases(); const ok = hasPro(i); setPro(ok); return ok ? 'Your access is restored.' : 'No previous purchase was found for this Apple Account.'; }
    catch { return 'Could not reach the App Store. Please try again.'; }
    finally { setBusy(false); }
  }, [key]);

  return <Ctx.Provider value={{ pro, available, pkg, busy, buy, restore }}>{children}</Ctx.Provider>;
}
