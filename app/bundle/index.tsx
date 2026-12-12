import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useSegments, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { SmartImage } from '@/components/SmartImage';
import { UserAvatar } from '@/components/UserAvatar';
import { createChat, findBundles, getSession, updateNeighborhood } from '@/services/api';
import { getCurrentLocation } from '@/services/location';
import { formatCurrency, formatDistance, formatLabel } from '@/utils/formatters';
import type { BundleMatch, NeighborhoodLocation, RequestedBundleItem } from '@/types';

const PALETTE = {
  obsidian: '#060B08',
  card: '#101914',
  inset: '#0A110D',
  elevated: '#142019',
  badgeBg: '#13291D',
  badgeBorder: 'rgba(155, 240, 184, 0.22)',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.12)',
  dashedBorder: 'rgba(155, 240, 184, 0.26)',
  mint: '#9BF0B8',
  mintGlow: '#22C55E',
  mintSoft: 'rgba(155, 240, 184, 0.12)',
  ink: '#EDF5EF',
  muted: '#99AAA0',
  mutedDim: '#6F8277',
  alertBg: '#2B1D19',
  alertBorder: 'rgba(255, 173, 131, 0.28)',
  alertText: '#FFC2A7',
} as const;

const QUICK_SUGGESTIONS = ['Laptop', 'Chair', 'Books', 'Monitor'] as const;
const MAX_BUNDLE_ITEMS = 30;
const RADIUS_STOPS = new Set([1, 3, 5, 7, 10]);

const HERO_STEPS: readonly {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle: string;
}[] = [
  { icon: 'layers-outline', title: 'Add items', subtitle: 'Create your bundle' },
  { icon: 'locate-outline', title: 'Find matches', subtitle: 'Nearby sellers' },
  { icon: 'flash-outline', title: 'Get deals', subtitle: 'Buy, rent or exchange' },
];

export interface BundleBuilderProps {
  embeddedInTab?: boolean;
}

function normalizeTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function sameItemTitle(a: string, b: string): boolean {
  return normalizeTitle(a).toLocaleLowerCase() === normalizeTitle(b).toLocaleLowerCase();
}

function hapticLight() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

function hapticMedium() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

function hapticSelection() {
  Haptics.selectionAsync().catch(() => {});
}

function hapticNotify(type: Haptics.NotificationFeedbackType) {
  Haptics.notificationAsync(type).catch(() => {});
}

export function BundleBuilderScreen({ embeddedInTab }: BundleBuilderProps) {
  const { requested } = useLocalSearchParams<{ requested?: string }>();
  const segments = useSegments();
  const isInsideTab = embeddedInTab ?? segments[0] === '(tabs)';

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const resultsAnchorY = useRef(0);

  const [title, setTitle] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [inputError, setInputError] = useState('');
  const [items, setItems] = useState<RequestedBundleItem[]>([]);
  const [bundleExpanded, setBundleExpanded] = useState(true);

  const [radius, setRadius] = useState(() => {
    const pref = getSession()?.user.radiusPreference ?? 3;
    return Math.min(10, Math.max(1, Math.round(pref)));
  });

  const [matches, setMatches] = useState<BundleMatch[]>([]);
  const [searchedRadius, setSearchedRadius] = useState<number | null>(null);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [chatBusySellerId, setChatBusySellerId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof requested !== 'string' || !requested.trim()) return;
    try {
      const parsed: unknown = JSON.parse(requested);
      if (!Array.isArray(parsed)) return;
      const cleaned: RequestedBundleItem[] = [];
      for (const entry of parsed) {
        if (typeof entry !== 'string') continue;
        const normalized = normalizeTitle(entry);
        if (!normalized || cleaned.some(existing => sameItemTitle(existing.title, normalized))) continue;
        cleaned.push({ title: normalized });
        if (cleaned.length >= MAX_BUNDLE_ITEMS) break;
      }
      if (cleaned.length > 0) {
        setItems(cleaned);
        setMatches([]);
        setSearched(false);
        setSearchError('');
      }
    } catch {
      // Ignore malformed route query parameters.
    }
  }, [requested]);

  const resetSearchResults = useCallback(() => {
    setMatches([]);
    setSearched(false);
    setSearchedRadius(null);
    setSearchError('');
  }, []);

  const addRequestedItem = useCallback(
    (rawTitle?: string) => {
      const candidate = normalizeTitle(rawTitle ?? title);
      if (!candidate) {
        setInputError('Enter an item name before adding it to your bundle.');
        hapticNotify(Haptics.NotificationFeedbackType.Warning);
        return;
      }
      if (items.length >= MAX_BUNDLE_ITEMS) {
        setInputError(`You can request up to ${MAX_BUNDLE_ITEMS} items per bundle.`);
        hapticNotify(Haptics.NotificationFeedbackType.Warning);
        return;
      }
      if (items.some(existing => sameItemTitle(existing.title, candidate))) {
        setInputError(`"${candidate}" is already in your bundle.`);
        hapticSelection();
        return;
      }

      setItems(previous => [...previous, { title: candidate }]);
      if (!rawTitle) setTitle('');
      setInputError('');
      setBundleExpanded(true);
      resetSearchResults();
      hapticLight();
    },
    [items, resetSearchResults, title]
  );

  const toggleSuggestionChip = useCallback(
    (label: string) => {
      const existingIndex = items.findIndex(item => sameItemTitle(item.title, label));
      if (existingIndex >= 0) {
        setItems(previous => previous.filter((_, index) => index !== existingIndex));
        setInputError('');
        resetSearchResults();
        hapticSelection();
        return;
      }
      addRequestedItem(label);
    },
    [addRequestedItem, items, resetSearchResults]
  );

  const removeItem = useCallback(
    (indexToRemove: number) => {
      setItems(previous => previous.filter((_, index) => index !== indexToRemove));
      setInputError('');
      resetSearchResults();
      hapticSelection();
    },
    [resetSearchResults]
  );

  const clearAllItems = useCallback(() => {
    setItems([]);
    setInputError('');
    resetSearchResults();
    hapticSelection();
  }, [resetSearchResults]);

  const handleRadiusChange = useCallback(
    (nextKm: number) => {
      const clamped = Math.min(10, Math.max(1, Math.round(nextKm)));
      if (clamped !== radius) {
        setRadius(clamped);
        hapticSelection();
      }
    },
    [radius]
  );

  const resolveLocation = useCallback(async (): Promise<NeighborhoodLocation> => {
    const savedLocation = getSession()?.user.location;
    if (
      savedLocation &&
      Number.isFinite(savedLocation.latitude) &&
      Number.isFinite(savedLocation.longitude)
    ) {
      return savedLocation;
    }
    const detected = await getCurrentLocation();
    await updateNeighborhood(detected).catch(() => {
      // Non-fatal: still pass coordinates directly to bundle-match.
    });
    return detected;
  }, []);

  const openVisualRadar = useCallback(async () => {
    hapticLight();
    try {
      const loc = await resolveLocation();
      router.push({
        pathname: '/radar',
        params: {
          radius: String(radius),
          lat: String(loc.latitude),
          lng: String(loc.longitude),
          locality: loc.localityName,
          q: normalizeTitle(title),
        },
      } as unknown as Href);
    } catch (error) {
      setSearchError(
        error instanceof Error
          ? error.message
          : 'Enable location services to scan nearby items with AR Radar.'
      );
    }
  }, [radius, resolveLocation, title]);

  const searchBundles = useCallback(async () => {
    if (items.length === 0) {
      setInputError('Add at least one item above before searching for bundle matches.');
      hapticNotify(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    setBusy(true);
    setSearchError('');
    setInputError('');
    hapticMedium();

    try {
      const location = await resolveLocation();
      const response = await findBundles(items, location, radius);
      setMatches(response.matches);
      setSearchedRadius(response.radiusKm);
      setSearched(true);
      hapticNotify(
        response.matches.length > 0
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      );
      setTimeout(() => {
        if (resultsAnchorY.current > 0) {
          scrollRef.current?.scrollTo({
            y: Math.max(0, resultsAnchorY.current - 16),
            animated: true,
          });
        }
      }, 120);
    } catch (error) {
      setSearchError(
        error instanceof Error ? error.message : 'Could not find bundle matches. Please try again.'
      );
      hapticNotify(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
    }
  }, [items, radius, resolveLocation]);

  const handleMessageSeller = useCallback(async (match: BundleMatch) => {
    const firstListing = match.matchedItems[0]?.listing;
    if (!firstListing) return;
    if (firstListing.ownerId === getSession()?.user.id) {
      setSearchError('This bundle contains your own listing.');
      return;
    }
    setChatBusySellerId(match.seller.id);
    setSearchError('');
    try {
      const chat = await createChat(firstListing.id);
      router.push(`/chat/${chat.id}`);
    } catch (error) {
      setSearchError(
        error instanceof Error ? error.message : 'Could not start chat with this seller.'
      );
    } finally {
      setChatBusySellerId(null);
    }
  }, []);

  const handleBack = useCallback(() => {
    hapticSelection();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, []);

  const itemsCountLabel = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;

  return (
    <View style={styles.root}>
      {/* Top-right curved emerald ambient glow */}
      <View pointerEvents="none" style={styles.ambientGlow} />

      <SafeAreaView edges={['top']} style={styles.safeHeader}>
        <View style={styles.headerBar}>
          {!isInsideTab ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              onPress={handleBack}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressedSoft]}
            >
              <Ionicons name="arrow-back" size={19} color={PALETTE.ink} />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}

          <Text numberOfLines={1} style={styles.headerTitle}>
            Find a set nearby
          </Text>

          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: isInsideTab ? 116 : 44 },
          ]}
        >
          {/* Hero Section */}
          <View style={styles.heroSection}>
            <Text style={styles.overline}>SMART NEIGHBORHOOD SEARCH</Text>

            <View style={styles.headlineRow}>
              <Text style={styles.headline}>Build your </Text>
              <View style={styles.underlinedWordWrap}>
                <Text style={styles.headlineAccent}>bundle</Text>
                <View style={styles.headlineUnderline} />
              </View>
            </View>

            <Text style={styles.heroSubtitle}>
              Tell us what you need. We’ll find nearby sellers with the closest match.
            </Text>

            {/* 3-Step Horizontal Strip */}
            <View style={styles.stepsStrip}>
              {HERO_STEPS.map((step, index) => (
                <React.Fragment key={step.title}>
                  {index > 0 && <View style={styles.stepDivider} />}
                  <View style={styles.stepColumn}>
                    <View style={styles.stepIconBadge}>
                      <Ionicons name={step.icon} size={15} color={PALETTE.mint} />
                    </View>
                    <Text numberOfLines={1} style={styles.stepTitle}>
                      {step.title}
                    </Text>
                    <Text numberOfLines={2} style={styles.stepSubtitle}>
                      {step.subtitle}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </View>

          {/* Card 1: Item you need */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBadge}>
                <Ionicons name="bag-handle-outline" size={19} color={PALETTE.mint} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle}>Item you need</Text>
                <Text style={styles.cardSubtitle}>Add an item to your bundle</Text>
              </View>
            </View>

            <View
              style={[
                styles.inputPill,
                inputFocused && styles.inputPillFocused,
                !!inputError && styles.inputPillError,
              ]}
            >
              <Ionicons name="search-outline" size={18} color={PALETTE.muted} />
              <TextInput
                value={title}
                onChangeText={value => {
                  setTitle(value);
                  if (inputError) setInputError('');
                }}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder="e.g. Picture frame, Desk lamp..."
                placeholderTextColor={PALETTE.mutedDim}
                maxLength={100}
                returnKeyType="done"
                onSubmitEditing={() => addRequestedItem()}
                accessibilityLabel="Item you need"
                style={styles.textInput}
              />
              {title.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear item text"
                  hitSlop={6}
                  onPress={() => {
                    setTitle('');
                    setInputError('');
                  }}
                  style={styles.clearTextBtn}
                >
                  <Ionicons name="close-circle" size={17} color={PALETTE.muted} />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open AR Radar scan"
                onPress={() => void openVisualRadar()}
                style={({ pressed }) => [styles.scanButton, pressed && styles.pressedSoft]}
              >
                <Ionicons name="scan-outline" size={18} color={PALETTE.mint} />
              </Pressable>
            </View>

            {!!inputError && (
              <View style={styles.inlineErrorRow}>
                <Ionicons name="alert-circle-outline" size={14} color={PALETTE.alertText} />
                <Text style={styles.inlineErrorText}>{inputError}</Text>
              </View>
            )}

            {/* Quick-Add Suggestion Chips */}
            <View style={styles.chipsRow}>
              {QUICK_SUGGESTIONS.map(suggestion => {
                const alreadyAdded = items.some(item => sameItemTitle(item.title, suggestion));
                return (
                  <Pressable
                    key={suggestion}
                    accessibilityRole="button"
                    accessibilityState={{ selected: alreadyAdded }}
                    accessibilityLabel={
                      alreadyAdded ? `Remove ${suggestion}` : `Quick add ${suggestion}`
                    }
                    onPress={() => toggleSuggestionChip(suggestion)}
                    style={({ pressed }) => [
                      styles.suggestionChip,
                      alreadyAdded && styles.suggestionChipActive,
                      pressed && styles.pressedSoft,
                    ]}
                  >
                    <Ionicons
                      name={alreadyAdded ? 'checkmark' : 'add'}
                      size={13}
                      color={alreadyAdded ? PALETTE.obsidian : PALETTE.mint}
                    />
                    <Text
                      style={[
                        styles.suggestionChipText,
                        alreadyAdded && styles.suggestionChipTextActive,
                      ]}
                    >
                      {suggestion}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add requested item"
              onPress={() => addRequestedItem()}
              style={({ pressed }) => [styles.mintPrimaryButton, pressed && styles.pressedMint]}
            >
              <Ionicons name="add" size={19} color={PALETTE.obsidian} />
              <Text style={styles.mintPrimaryButtonText}>Add requested item</Text>
            </Pressable>
          </View>

          {/* Card 2: Your bundle preview */}
          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={bundleExpanded ? 'Collapse your bundle' : 'Expand your bundle'}
              onPress={() => {
                setBundleExpanded(prev => !prev);
                hapticSelection();
              }}
              style={styles.cardHeaderRowInteractive}
            >
              <View style={styles.iconBadge}>
                <Ionicons name="layers-outline" size={19} color={PALETTE.mint} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle}>Your bundle • {itemsCountLabel}</Text>
                <Text style={styles.cardSubtitle}>
                  Add the items you need, then find the best match near you.
                </Text>
              </View>
              <Ionicons
                name={bundleExpanded ? 'chevron-down' : 'chevron-forward'}
                size={18}
                color={PALETTE.muted}
              />
            </Pressable>

            {bundleExpanded && (
              <View style={styles.dashedDropBox}>
                {items.length === 0 ? (
                  <View style={styles.emptyBundleState}>
                    <View style={styles.emptyBoxBadge}>
                      <Ionicons name="cube-outline" size={22} color={PALETTE.mint} />
                    </View>
                    <Text style={styles.emptyBoxTitle}>No items added yet</Text>
                    <Text style={styles.emptyBoxSubtitle}>Start by adding an item above.</Text>
                  </View>
                ) : (
                  <View style={styles.bundleItemsWrap}>
                    <View style={styles.bundleItemsList}>
                      {items.map((item, index) => (
                        <View key={`${item.title}-${index}`} style={styles.bundleItemChip}>
                          <View style={styles.bundleItemDot} />
                          <Text numberOfLines={1} style={styles.bundleItemTitle}>
                            {item.title}
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${item.title}`}
                            hitSlop={8}
                            onPress={() => removeItem(index)}
                            style={({ pressed }) => [
                              styles.removeItemBtn,
                              pressed && styles.pressedSoft,
                            ]}
                          >
                            <Ionicons name="close" size={15} color={PALETTE.muted} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                    {items.length > 1 && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={clearAllItems}
                        style={styles.clearAllBtn}
                      >
                        <Text style={styles.clearAllText}>Clear all items</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Card 3: Search Radius */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBadge}>
                <Ionicons name="location-outline" size={19} color={PALETTE.mint} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle}>Search Radius</Text>
                <Text style={styles.cardSubtitle}>Set how far to look for matches.</Text>
              </View>
              <View style={styles.radiusValuePill}>
                <Text style={styles.radiusValueText}>{radius} km</Text>
              </View>
            </View>

            <ObsidianRadiusSlider value={radius} onChange={handleRadiusChange} />
          </View>

          {/* API / Location Error Card */}
          {!!searchError && (
            <View style={styles.errorBanner}>
              <Ionicons name="warning-outline" size={18} color={PALETTE.alertText} />
              <Text style={styles.errorBannerText}>{searchError}</Text>
            </View>
          )}

          {/* Primary Match CTA */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy, disabled: busy }}
            accessibilityLabel="Find my best bundle match"
            disabled={busy}
            onPress={() => void searchBundles()}
            style={({ pressed }) => [
              styles.matchCtaButton,
              items.length === 0 && !busy && styles.matchCtaMuted,
              busy && styles.matchCtaBusy,
              pressed && styles.pressedMint,
            ]}
          >
            {busy ? (
              <>
                <ActivityIndicator size="small" color={PALETTE.obsidian} />
                <Text style={styles.matchCtaText}>Finding best bundle matches…</Text>
              </>
            ) : (
              <>
                <Ionicons name="locate-outline" size={20} color={PALETTE.obsidian} />
                <Text style={styles.matchCtaText}>Find my best bundle match</Text>
              </>
            )}
          </Pressable>

          {/* Matched Nearby Sellers / Bundles */}
          {searched && (
            <View
              onLayout={event => {
                resultsAnchorY.current = event.nativeEvent.layout.y;
              }}
              style={styles.resultsSection}
            >
              <View style={styles.resultsHeader}>
                <View>
                  <Text style={styles.resultsTitle}>Closest bundles</Text>
                  <Text style={styles.resultsMeta}>
                    {matches.length} {matches.length === 1 ? 'seller' : 'sellers'} within{' '}
                    {searchedRadius ?? radius} km
                  </Text>
                </View>
                {matches.length > 0 && (
                  <View style={styles.resultsBadge}>
                    <Text style={styles.resultsBadgeText}>Best overlap</Text>
                  </View>
                )}
              </View>

              {matches.length === 0 ? (
                <View style={styles.noMatchesCard}>
                  <View style={styles.emptyBoxBadge}>
                    <Ionicons name="layers-outline" size={24} color={PALETTE.mint} />
                  </View>
                  <Text style={styles.noMatchesTitle}>No close bundle match yet</Text>
                  <Text style={styles.noMatchesSubtitle}>
                    Try widening your search radius or adjusting one of your requested items.
                  </Text>
                  {radius < 10 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setRadius(10);
                        hapticSelection();
                      }}
                      style={({ pressed }) => [
                        styles.widenRadiusBtn,
                        pressed && styles.pressedSoft,
                      ]}
                    >
                      <Text style={styles.widenRadiusText}>Set radius to 10 km</Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                matches.map(match => (
                  <BundleMatchCard
                    key={match.seller.id}
                    match={match}
                    chatBusy={chatBusySellerId === match.seller.id}
                    onOpenListing={listingId => router.push(`/listing/${listingId}`)}
                    onMessageSeller={() => void handleMessageSeller(match)}
                  />
                ))
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function ObsidianRadiusSlider({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const radius = Math.min(10, Math.max(1, Math.round(value)));
  const trackWidth = useRef(0);

  const kmFromX = useCallback((locationX: number): number => {
    if (trackWidth.current <= 0) return radius;
    const ratio = Math.min(1, Math.max(0, locationX / trackWidth.current));
    return Math.min(10, Math.max(1, Math.round(1 + ratio * 9)));
  }, [radius]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 4,
        onPanResponderGrant: event => {
          onChange(kmFromX(event.nativeEvent.locationX));
        },
        onPanResponderMove: event => {
          onChange(kmFromX(event.nativeEvent.locationX));
        },
      }),
    [kmFromX, onChange]
  );

  const progressPercent = ((radius - 1) / 9) * 90;

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Search radius in kilometers"
      accessibilityValue={{ min: 1, max: 10, now: radius }}
      onLayout={event => {
        trackWidth.current = event.nativeEvent.layout.width;
      }}
      {...panResponder.panHandlers}
      style={styles.sliderContainer}
    >
      <View pointerEvents="none" style={styles.sliderTrackBg} />
      <View
        pointerEvents="none"
        style={[styles.sliderTrackActive, { width: `${progressPercent}%` }]}
      />
      <View style={styles.sliderStopsRow}>
        {Array.from({ length: 10 }, (_, index) => {
          const km = index + 1;
          const active = km <= radius;
          const selected = km === radius;
          return (
            <Pressable
              key={km}
              accessibilityRole="button"
              accessibilityLabel={`${km} kilometers`}
              accessibilityState={{ selected }}
              onPress={() => onChange(km)}
              style={styles.sliderStopHit}
            >
              {selected ? (
                <View style={styles.sliderThumbHalo}>
                  <View style={styles.sliderThumb} />
                </View>
              ) : (
                <View
                  style={[
                    styles.sliderDot,
                    { backgroundColor: active ? PALETTE.mint : 'rgba(255,255,255,0.16)' },
                  ]}
                />
              )}
              {RADIUS_STOPS.has(km) && (
                <Text
                  style={[
                    styles.sliderLabel,
                    selected && styles.sliderLabelActive,
                  ]}
                >
                  {km} km
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function BundleMatchCard({
  match,
  chatBusy,
  onOpenListing,
  onMessageSeller,
}: {
  match: BundleMatch;
  chatBusy: boolean;
  onOpenListing: (listingId: string) => void;
  onMessageSeller: () => void;
}) {
  return (
    <View style={styles.matchCard}>
      <View style={styles.matchSellerRow}>
        <View style={styles.matchSellerInfo}>
          <UserAvatar
            name={match.seller.username}
            imageUrl={match.seller.avatarUrl}
            isVerified={match.seller.vendorVerified}
            size={42}
          />
          <View style={styles.matchSellerText}>
            <Text numberOfLines={1} style={styles.matchSellerName}>
              {match.seller.username}
            </Text>
            <Text numberOfLines={1} style={styles.matchSellerMeta}>
              {formatLabel(match.seller.role)} · {formatDistance(match.distanceKm)}
            </Text>
          </View>
        </View>
        <View style={styles.matchBadge}>
          <Text style={styles.matchBadgeText}>
            {match.overlap}/{match.requestedCount} MATCH · {match.matchPercent}%
          </Text>
        </View>
      </View>

      <View style={styles.matchedItemsList}>
        {match.matchedItems.map((entry, index) => (
          <Pressable
            key={`${entry.listing.id}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={`Open listing ${entry.listing.title}`}
            onPress={() => onOpenListing(entry.listing.id)}
            style={({ pressed }) => [styles.matchedItemRow, pressed && styles.pressedSoft]}
          >
            <SmartImage
              uri={entry.listing.images?.[0]}
              category={entry.listing.category}
              iconSize={18}
              style={styles.matchedItemThumb}
            />
            <View style={styles.matchedItemBody}>
              <Text numberOfLines={1} style={styles.matchedItemTitle}>
                {entry.listing.title}
              </Text>
              <Text numberOfLines={1} style={styles.matchedItemSub}>
                For “{entry.requestedItem.title}” · {entry.listing.category}
              </Text>
              <Text numberOfLines={1} style={styles.matchedItemTags}>
                {entry.listing.transactionTypes.map(formatLabel).join(' / ')}
                {entry.listing.price > 0 ? ` · ${formatCurrency(entry.listing.price)}` : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={PALETTE.muted} />
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={chatBusy}
        onPress={onMessageSeller}
        style={({ pressed }) => [styles.messageSellerBtn, pressed && styles.pressedSoft]}
      >
        {chatBusy ? (
          <ActivityIndicator size="small" color={PALETTE.mint} />
        ) : (
          <>
            <Ionicons name="chatbubble-ellipses-outline" size={16} color={PALETTE.mint} />
            <Text style={styles.messageSellerText}>Message {match.seller.username}</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

export default function BundleRoute() {
  return <BundleBuilderScreen embeddedInTab={false} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: PALETTE.obsidian,
  },
  ambientGlow: {
    position: 'absolute',
    top: -110,
    right: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: PALETTE.mintGlow,
    opacity: 0.09,
  },
  safeHeader: {
    backgroundColor: 'transparent',
  },
  headerBar: {
    minHeight: 54,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PALETTE.card,
    borderWidth: 1,
    borderColor: PALETTE.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: 40,
    height: 40,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: PALETTE.ink,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  heroSection: {
    marginBottom: 22,
  },
  overline: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: PALETTE.mint,
    textTransform: 'uppercase',
  },
  headlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    marginTop: 8,
  },
  headline: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    letterSpacing: -0.7,
    color: PALETTE.ink,
  },
  underlinedWordWrap: {
    alignSelf: 'flex-start',
  },
  headlineAccent: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    letterSpacing: -0.7,
    color: PALETTE.mint,
  },
  headlineUnderline: {
    height: 3,
    borderRadius: 2,
    backgroundColor: PALETTE.mint,
    marginTop: -1,
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: PALETTE.muted,
    marginTop: 10,
  },
  stepsStrip: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: PALETTE.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  stepColumn: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  stepDivider: {
    width: 1,
    backgroundColor: PALETTE.borderSubtle,
    marginVertical: 4,
  },
  stepIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  stepTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: PALETTE.ink,
    textAlign: 'center',
  },
  stepSubtitle: {
    fontSize: 10,
    lineHeight: 14,
    color: PALETTE.muted,
    textAlign: 'center',
    marginTop: 2,
  },
  card: {
    backgroundColor: PALETTE.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    padding: 18,
    marginBottom: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 15,
  },
  cardHeaderRowInteractive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: PALETTE.ink,
    letterSpacing: -0.2,
  },
  cardSubtitle: {
    fontSize: 12,
    color: PALETTE.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  inputPill: {
    minHeight: 52,
    borderRadius: 15,
    backgroundColor: PALETTE.inset,
    borderWidth: 1,
    borderColor: PALETTE.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 7,
    gap: 8,
  },
  inputPillFocused: {
    borderColor: 'rgba(155, 240, 184, 0.55)',
  },
  inputPillError: {
    borderColor: PALETTE.alertBorder,
  },
  textInput: {
    flex: 1,
    color: PALETTE.ink,
    fontSize: 14,
    paddingVertical: 10,
  },
  clearTextBtn: {
    padding: 4,
  },
  scanButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 9,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12,
    color: PALETTE.alertText,
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
    marginBottom: 16,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: PALETTE.elevated,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  suggestionChipActive: {
    backgroundColor: PALETTE.mint,
    borderColor: PALETTE.mint,
  },
  suggestionChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: PALETTE.ink,
  },
  suggestionChipTextActive: {
    color: PALETTE.obsidian,
    fontWeight: '800',
  },
  mintPrimaryButton: {
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: PALETTE.mint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 18,
  },
  mintPrimaryButtonText: {
    fontSize: 14,
    fontWeight: '900',
    color: PALETTE.obsidian,
  },
  dashedDropBox: {
    marginTop: 15,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: PALETTE.dashedBorder,
    borderRadius: 16,
    backgroundColor: PALETTE.inset,
    padding: 16,
  },
  emptyBundleState: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  emptyBoxBadge: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyBoxTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: PALETTE.ink,
  },
  emptyBoxSubtitle: {
    fontSize: 12,
    color: PALETTE.muted,
    marginTop: 3,
    textAlign: 'center',
  },
  bundleItemsWrap: {
    gap: 10,
  },
  bundleItemsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bundleItemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    backgroundColor: PALETTE.elevated,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
    borderRadius: 12,
    paddingLeft: 11,
    paddingRight: 8,
    paddingVertical: 9,
  },
  bundleItemDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: PALETTE.mint,
  },
  bundleItemTitle: {
    flexShrink: 1,
    color: PALETTE.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  removeItemBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: PALETTE.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearAllBtn: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  clearAllText: {
    fontSize: 11,
    fontWeight: '700',
    color: PALETTE.muted,
  },
  radiusValuePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: PALETTE.mintSoft,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
  },
  radiusValueText: {
    fontSize: 13,
    fontWeight: '900',
    color: PALETTE.mint,
    fontVariant: ['tabular-nums'],
  },
  sliderContainer: {
    marginTop: 2,
    paddingTop: 2,
    minHeight: 46,
    justifyContent: 'flex-start',
  },
  sliderTrackBg: {
    position: 'absolute',
    left: '5%',
    right: '5%',
    top: 11,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  sliderTrackActive: {
    position: 'absolute',
    left: '5%',
    top: 11,
    height: 4,
    borderRadius: 2,
    backgroundColor: PALETTE.mint,
  },
  sliderStopsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  sliderStopHit: {
    flex: 1,
    alignItems: 'center',
    minHeight: 42,
    paddingTop: 4,
  },
  sliderDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 5.5,
  },
  sliderThumbHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(155, 240, 184, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
  },
  sliderThumb: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: PALETTE.mint,
  },
  sliderLabel: {
    position: 'absolute',
    top: 25,
    fontSize: 10,
    fontWeight: '600',
    color: PALETTE.muted,
    fontVariant: ['tabular-nums'],
  },
  sliderLabelActive: {
    color: PALETTE.mint,
    fontWeight: '900',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: PALETTE.alertBg,
    borderWidth: 1,
    borderColor: PALETTE.alertBorder,
    borderRadius: 15,
    padding: 13,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: PALETTE.alertText,
    fontWeight: '600',
  },
  matchCtaButton: {
    minHeight: 56,
    borderRadius: 18,
    backgroundColor: PALETTE.mint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 20,
    marginTop: 2,
  },
  matchCtaMuted: {
    opacity: 0.72,
  },
  matchCtaBusy: {
    opacity: 0.85,
  },
  matchCtaText: {
    fontSize: 15,
    fontWeight: '900',
    color: PALETTE.obsidian,
    letterSpacing: -0.2,
  },
  resultsSection: {
    marginTop: 24,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  resultsTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: PALETTE.ink,
  },
  resultsMeta: {
    fontSize: 12,
    color: PALETTE.muted,
    marginTop: 3,
  },
  resultsBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
  },
  resultsBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: PALETTE.mint,
  },
  noMatchesCard: {
    backgroundColor: PALETTE.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    padding: 24,
    alignItems: 'center',
  },
  noMatchesTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: PALETTE.ink,
    textAlign: 'center',
  },
  noMatchesSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: PALETTE.muted,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 280,
  },
  widenRadiusBtn: {
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
  },
  widenRadiusText: {
    fontSize: 12,
    fontWeight: '800',
    color: PALETTE.mint,
  },
  matchCard: {
    backgroundColor: PALETTE.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    padding: 16,
    marginBottom: 13,
  },
  matchSellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  matchSellerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  matchSellerText: {
    flex: 1,
  },
  matchSellerName: {
    fontSize: 15,
    fontWeight: '900',
    color: PALETTE.ink,
  },
  matchSellerMeta: {
    fontSize: 11,
    color: PALETTE.muted,
    marginTop: 3,
  },
  matchBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: PALETTE.mintSoft,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
  },
  matchBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: PALETTE.mint,
  },
  matchedItemsList: {
    gap: 9,
    marginTop: 14,
  },
  matchedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: 14,
    backgroundColor: PALETTE.inset,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  matchedItemThumb: {
    width: 48,
    height: 48,
    borderRadius: 11,
  },
  matchedItemBody: {
    flex: 1,
  },
  matchedItemTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: PALETTE.ink,
  },
  matchedItemSub: {
    fontSize: 11,
    color: PALETTE.muted,
    marginTop: 2,
  },
  matchedItemTags: {
    fontSize: 11,
    fontWeight: '700',
    color: PALETTE.mint,
    marginTop: 3,
  },
  messageSellerBtn: {
    marginTop: 12,
    minHeight: 42,
    borderRadius: 13,
    backgroundColor: PALETTE.badgeBg,
    borderWidth: 1,
    borderColor: PALETTE.badgeBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  messageSellerText: {
    fontSize: 13,
    fontWeight: '800',
    color: PALETTE.mint,
  },
  pressedSoft: {
    opacity: 0.78,
  },
  pressedMint: {
    opacity: 0.88,
  },
});
