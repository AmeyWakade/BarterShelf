import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSession } from './api';
import type { Listing } from '@/types';

function storageKey() { return `bartershelf.saved-listings.v1.${getSession()?.user.id ?? 'guest'}`; }

async function readSaved(): Promise<Listing[]> {
  const raw = await AsyncStorage.getItem(storageKey());
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  return Array.isArray(value) ? value as Listing[] : [];
}

export async function fetchSavedListings() { return readSaved(); }

export async function isListingSaved(id: string) {
  return (await readSaved()).some(listing => listing.id === id);
}

export async function toggleSavedListing(listing: Listing) {
  const current = await readSaved();
  const exists = current.some(item => item.id === listing.id);
  const next = exists ? current.filter(item => item.id !== listing.id) : [listing, ...current];
  await AsyncStorage.setItem(storageKey(), JSON.stringify(next));
  return !exists;
}

export async function removeSavedListing(id: string) {
  const current = await readSaved();
  await AsyncStorage.setItem(storageKey(), JSON.stringify(current.filter(item => item.id !== id)));
}
