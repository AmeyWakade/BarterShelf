import { User } from '../models/User.js';

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_TOKEN = /^(?:Exponent|Expo)PushToken\[[A-Za-z0-9_-]+\]$/;

/** Best-effort push dispatch. Notifications must never make a marketplace action fail. */
export async function notifyUser(userId, { title, body, data = {} }) {
  if (!userId) return;
  try {
    const user = await User.findById(userId).select('expoPushTokens').lean();
    const tokens = [...new Set((user?.expoPushTokens ?? []).filter(token => EXPO_PUSH_TOKEN.test(token)))];
    if (!tokens.length) return;

    for (let offset = 0; offset < tokens.length; offset += 100) {
      const chunk = tokens.slice(offset, offset + 100);
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate', 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk.map(to => ({ to, title, body, data, sound: 'default', priority: 'high' }))),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error(`Expo push service returned HTTP ${response.status}.`);
      const result = await response.json();
      const tickets = result?.data ?? [];
      const invalidTokens = chunk.filter((_token, index) => tickets[index]?.status === 'error' && tickets[index]?.details?.error === 'DeviceNotRegistered');
      if (invalidTokens.length) await User.updateOne({ _id: userId }, { $pull: { expoPushTokens: { $in: invalidTokens } } });
    }
  } catch (error) {
    console.warn('BarterShelf push notification dispatch failed:', error instanceof Error ? error.message : 'Unknown notification error');
  }
}
