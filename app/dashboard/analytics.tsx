import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LineChart, BarChart } from 'react-native-chart-kit';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';
import { fetchSellerAnalytics, type SellerAnalytics } from '@/services/api';

const chartWidth = Dimensions.get('window').width - 40;

export default function SellerAnalytics() {
  const { t } = useTranslation();
  const [data, setData] = useState<SellerAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setData(await fetchSellerAnalytics()); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load seller analytics.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const chartConfig = useMemo(() => ({
    backgroundColor: colors.white,
    backgroundGradientFrom: colors.white,
    backgroundGradientTo: colors.white,
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(35, 107, 82, ${opacity})`,
    labelColor: () => colors.muted,
    propsForDots: { r: '3', strokeWidth: '1', stroke: colors.green },
    propsForBackgroundLines: { stroke: colors.line },
  }), []);
  const trends = data?.trends ?? [];
  const views = trends;
  const sales = trends;
  const labels = (rows: SellerAnalytics['trends']) => rows.map((item, index) => index % Math.max(1, Math.ceil(rows.length / 5)) === 0 ? item.day.slice(5) : '');

  return <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 58, paddingBottom: 40, backgroundColor: colors.cream }}>
    <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 22 }}><Ionicons name="arrow-back" size={21} color={colors.ink} /><Text style={{ color: colors.ink, fontWeight: '800' }}>{t('common.back')}</Text></Pressable>
    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>{t('analytics.eyebrow')}</Text>
    <Text style={{ color: colors.ink, fontSize: 28, fontWeight: '900', marginTop: 6 }}>{t('analytics.title')}</Text>
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 35 }} /> : error ? <View style={{ marginTop: 18, padding: 14, backgroundColor: colors.alertSurface, borderRadius: 14 }}><Text accessibilityRole="alert" style={{ color: colors.alertText }}>{error}</Text><View style={{ marginTop: 10 }}><Button title={t('common.retry')} variant="secondary" onPress={() => { setLoading(true); void load(); }} /></View></View> : data && <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 19 }}>
        <Metric label={t('analytics.views')} value={data.totalListingViews.toLocaleString()} icon="eye-outline" />
        <Metric label={t('analytics.chats')} value={data.activeChatsInitiated.toLocaleString()} icon="chatbubbles-outline" />
        <Metric label={t('analytics.completed')} value={data.completedTransactions.toLocaleString()} icon="checkmark-done-outline" />
        <Metric label={t('analytics.earnings')} value={`₹${data.totalEarnings.toLocaleString('en-IN')}`} icon="cash-outline" />
      </View>
      <View style={{ backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingTop: 16, marginTop: 17, overflow: 'hidden' }}>
        <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '900', paddingHorizontal: 15 }}>{t('analytics.viewsTrend')}</Text>
        {views.some(item => item.views > 0) ? <LineChart data={{ labels: labels(views), datasets: [{ data: views.map(item => item.views), color: opacity => `rgba(35,107,82,${opacity})`, strokeWidth: 2 }] }} width={chartWidth} height={205} chartConfig={chartConfig} bezier withDots withInnerLines /> : <Text style={{ padding: 18, color: colors.muted, fontSize: 12 }}>{t('analytics.empty')}</Text>}
      </View>
      <View style={{ backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingTop: 16, marginTop: 13, overflow: 'hidden' }}>
        <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '900', paddingHorizontal: 15 }}>{t('analytics.salesTrend')}</Text>
        {sales.some(item => item.sales > 0) ? <BarChart data={{ labels: labels(sales), datasets: [{ data: sales.map(item => item.sales) }] }} width={chartWidth} height={205} chartConfig={{ ...chartConfig, decimalPlaces: 0 }} yAxisLabel="₹" yAxisSuffix="" fromZero showValuesOnTopOfBars={false} /> : <Text style={{ padding: 18, color: colors.muted, fontSize: 12 }}>{t('analytics.empty')}</Text>}
      </View>
      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 14 }}>Charts use a rolling 30-day window. Views count one view per signed-in neighbor per listing each day.</Text>
    </>}
  </ScrollView>;
}

function Metric({ label, value, icon }: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap }) {
  return <View style={{ width: (chartWidth - 10) / 2, minHeight: 105, padding: 15, borderRadius: 16, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1 }}><Ionicons name={icon} size={19} color={colors.green} /><Text numberOfLines={1} style={{ color: colors.muted, fontSize: 10, fontWeight: '800', marginTop: 9 }}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.ink, fontSize: 21, fontWeight: '900', marginTop: 3 }}>{value}</Text></View>;
}
