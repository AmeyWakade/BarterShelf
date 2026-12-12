import Constants from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

export const VENDOR_ENTITLEMENT_ID = 'vendor_access';
let configuredUserId: string | null = null;

function platformApiKey() {
  const keys = Constants.expoConfig?.extra?.revenueCat as { androidApiKey?: string; iosApiKey?: string } | undefined;
  return Platform.OS === 'ios' ? keys?.iosApiKey : Platform.OS === 'android' ? keys?.androidApiKey : undefined;
}

export async function configurePurchases(appUserId: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const apiKey = platformApiKey();
  if (!apiKey) return false;
  if (configuredUserId === appUserId) return true;
  if (configuredUserId) await Purchases.logIn(appUserId);
  else Purchases.configure({ apiKey, appUserID: appUserId });
  configuredUserId = appUserId;
  return true;
}

export async function getAnnualVendorPackage(): Promise<PurchasesPackage | null> {
  const offerings = await Purchases.getOfferings();
  const current = offerings.current;
  return current?.availablePackages.find(item => item.product.identifier === 'vendor_annual') ?? null;
}

export async function purchaseVendorPackage(vendorPackage: PurchasesPackage): Promise<CustomerInfo> {
  const result = await Purchases.purchasePackage(vendorPackage);
  return result.customerInfo;
}

export async function restoreStorePurchases(): Promise<CustomerInfo> {
  return Purchases.restorePurchases();
}

export function hasVendorEntitlement(customerInfo: CustomerInfo) {
  return Boolean(customerInfo.entitlements.active[VENDOR_ENTITLEMENT_ID]);
}

export async function logOutPurchases() {
  if (!configuredUserId) return;
  await Purchases.logOut();
  configuredUserId = null;
}
