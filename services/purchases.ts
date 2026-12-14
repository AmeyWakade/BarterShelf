import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type Purchases from 'react-native-purchases';
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';

export const VENDOR_ENTITLEMENT_ID = 'vendor_access';
let configuredUserId: string | null = null;
type PurchasesSdk = typeof Purchases;
let purchasesSdk: PurchasesSdk | null | undefined;

function getPurchasesSdk(): PurchasesSdk | null {
  if (purchasesSdk !== undefined) return purchasesSdk;
  try {
    const module = require('react-native-purchases') as { default?: PurchasesSdk } & Partial<PurchasesSdk>;
    purchasesSdk = module.default ?? module as PurchasesSdk;
  } catch {
    // Expo Go does not contain BarterShelf's native StoreKit/Play Billing module.
    purchasesSdk = null;
  }
  return purchasesSdk;
}

function platformApiKey() {
  const keys = Constants.expoConfig?.extra?.revenueCat as { androidApiKey?: string; iosApiKey?: string } | undefined;
  return Platform.OS === 'ios' ? keys?.iosApiKey : Platform.OS === 'android' ? keys?.androidApiKey : undefined;
}

export async function configurePurchases(appUserId: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const Purchases = getPurchasesSdk();
  if (!Purchases) return false;
  const apiKey = platformApiKey();
  if (!apiKey) return false;
  if (configuredUserId === appUserId) return true;
  if (configuredUserId) await Purchases.logIn(appUserId);
  else Purchases.configure({ apiKey, appUserID: appUserId });
  configuredUserId = appUserId;
  return true;
}

export async function getAnnualVendorPackage(): Promise<PurchasesPackage | null> {
  const Purchases = getPurchasesSdk();
  if (!Purchases) return null;
  const offerings = await Purchases.getOfferings();
  const current = offerings.current;
  return current?.availablePackages.find(item => item.product.identifier === 'vendor_annual') ?? null;
}

export async function purchaseVendorPackage(vendorPackage: PurchasesPackage): Promise<CustomerInfo> {
  const Purchases = getPurchasesSdk();
  if (!Purchases) throw new Error('Vendor purchases require the BarterShelf iOS or Android development build.');
  const result = await Purchases.purchasePackage(vendorPackage);
  return result.customerInfo;
}

export async function restoreStorePurchases(): Promise<CustomerInfo> {
  const Purchases = getPurchasesSdk();
  if (!Purchases) throw new Error('Purchase restore requires the BarterShelf iOS or Android development build.');
  return Purchases.restorePurchases();
}

export function hasVendorEntitlement(customerInfo: CustomerInfo) {
  return Boolean(customerInfo.entitlements.active[VENDOR_ENTITLEMENT_ID]);
}

export async function logOutPurchases() {
  const Purchases = getPurchasesSdk();
  if (!configuredUserId || !Purchases) return;
  await Purchases.logOut();
  configuredUserId = null;
}
