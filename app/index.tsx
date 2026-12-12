import { Redirect } from 'expo-router';
import { getSession } from '@/services/api';

export default function Index() {
  const user = getSession()?.user;
  if (!user) return <Redirect href="/auth" />;
  if (user.role === 'vendor' && !user.vendorSubscriptionActive) return <Redirect href="/vendor/subscription" />;
  return <Redirect href="/(tabs)" />;
}
