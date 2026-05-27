import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Alert,
  ActivityIndicator, Dimensions, Platform, TouchableOpacity,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { COLORS, getSignalColor, getSignalQuality } from '@/src/constants/theme';
import { api } from '@/src/api/client';
import { useWiFiSignal } from '@/src/hooks/useWiFiSignal';
import { SignalLineChart } from '@/src/components/SignalChart';
import { TagModal } from '@/src/components/TagModal';
import { storage } from '@/src/utils/storage';

const { width: SW } = Dimensions.get('window');
const CHART_W = SW - 32;
const CHART_H = 220;
const PIN_SIZE = 26;

interface Reading {
  id: string; rssi: number; x_percent: number; y_percent: number;
  tag: string; custom_tag?: string; signal_quality: string; created_at: string;
}
interface Project {
  id: string; name: string;
  floor_plan_base64?: string; floor_plan_width?: number; floor_plan_height?: number;
  reading_count: number;
}

type Tab = 'signal' | 'floorplan';

export default function ScannerScreen() {
  const insets = useSafeAreaInsets();
  const { wifi, history } = useWiFiSignal(1000);
  const [tab, setTab] = useState<Tab>('signal');
  const [project, setProject] = useState<Project | null>(null);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTagModal, setShowTagModal] = useState(false);
  const [tapPos, setTapPos] = useState<{ x: number; y: number } | null>(null);

  const fpW = SW - 32;
  const fpH = project?.floor_plan_width && project?.floor_plan_height
    ? fpW * (project.floor_plan_height / project.floor_plan_width) : 0;

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      // Request location permission (required for iOS WiFi signal access)
      if (Platform.OS === 'ios') {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          console.log('Location permission not granted - WiFi signal may be limited');
        }
      }
      const pid = await storage.getItem('active_project_id', '');
      if (pid && typeof pid === 'string' && pid.length > 0) {
        const [proj, reads] = await Promise.all([api.getProject(pid), api.getReadings(pid)]);
        setProject(proj);
        setReadings(reads);
      } else { setProject(null); setReadings([]); }
    } catch { setProject(null); setReadings([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadData(); }, []);

  const currentRSSI = wifi.rssi ?? -70;
  const signalColor = getSignalColor(currentRSSI);
  const signalQuality = getSignalQuality(currentRSSI);
  const hasData = wifi.isReal;

  // Compute tagged points for the chart from recent readings
  const taggedPoints = useMemo(() => {
    if (readings.length === 0 || history.length < 2) return [];
    const validH = history.filter(r => r.rssi !== null);
    if (validH.length < 2) return [];
    // Show last 5 readings as tagged points, evenly spaced
    const last5 = readings.slice(0, 5).reverse();
    return last5.map((r, i) => ({
      label: r.custom_tag || r.tag.split(' ')[0],
      rssi: r.rssi,
      index: Math.round(((i + 1) / (last5.length + 1)) * (validH.length - 1)),
    }));
  }, [readings, history]);

  const handleTap = (e: any) => {
    const { locationX, locationY } = e.nativeEvent;
    const x = Math.max(0, Math.min(100, (locationX / fpW) * 100));
    const y = Math.max(0, Math.min(100, (locationY / fpH) * 100));
    setTapPos({ x, y });
    setShowTagModal(true);
  };

  const handleSave = async (tag: string, customTag?: string, notes?: string) => {
    if (!tapPos || !project) return;
    try {
      await api.createReading(project.id, {
        rssi: currentRSSI, x_percent: tapPos.x, y_percent: tapPos.y,
        tag, custom_tag: customTag, notes,
      });
      const reads = await api.getReadings(project.id);
      setReadings(reads);
      setShowTagModal(false);
    } catch { Alert.alert('Error', 'Failed to save reading'); }
  };

  const handleAddPlace = () => {
    if (!project) { Alert.alert('No Project', 'Select a project from the Projects tab first.'); return; }
    // Save current RSSI as a reading with just a tag (no floor plan position)
    setTapPos({ x: 50, y: 50 }); // default center
    setShowTagModal(true);
  };

  const handleDeleteReading = (id: string) => {
    Alert.alert('Delete', 'Remove this place reading?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.deleteReading(id); loadData(); }
        catch { Alert.alert('Error', 'Failed to delete'); }
      }},
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 40 }]} testID="scanner-loading">
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="scanner-screen">
      {/* Header */}
      <View style={styles.header}>
        <Ionicons name="wifi" size={18} color={hasData ? signalColor : COLORS.textLight} />
        <Text style={styles.headerSSID} numberOfLines={1}>
          {wifi.ssid || (project?.name ?? 'WiFi Signal')}
        </Text>
        {hasData && (
          <View style={styles.liveDot}>
            <View style={[styles.pulse, { backgroundColor: '#22C55E' }]} />
          </View>
        )}
      </View>

      {/* Segmented Control */}
      <View style={styles.segmented}>
        <Pressable
          testID="tab-signal"
          style={[styles.segBtn, tab === 'signal' && styles.segBtnActive]}
          onPress={() => setTab('signal')}
        >
          <Ionicons name="pulse-outline" size={16}
            color={tab === 'signal' ? COLORS.primary : COLORS.textMuted} />
          <Text style={[styles.segText, tab === 'signal' && styles.segTextActive]}>
            Signal Strength
          </Text>
        </Pressable>
        <Pressable
          testID="tab-floorplan"
          style={[styles.segBtn, tab === 'floorplan' && styles.segBtnActive]}
          onPress={() => setTab('floorplan')}
        >
          <Ionicons name="grid-outline" size={16}
            color={tab === 'floorplan' ? COLORS.primary : COLORS.textMuted} />
          <Text style={[styles.segText, tab === 'floorplan' && styles.segTextActive]}>
            Floor Plan
          </Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>

        {tab === 'signal' ? (
          <>
            {/* Signal Chart */}
            <View style={styles.chartCard}>
              {history.filter(r => r.rssi !== null).length >= 2 ? (
                <SignalLineChart
                  width={CHART_W}
                  height={CHART_H}
                  history={history}
                  taggedPoints={taggedPoints}
                />
              ) : (
                <View style={[styles.chartPlaceholder, { width: CHART_W, height: CHART_H }]}>
                  <Ionicons name="pulse-outline" size={40} color="#D1D5DB" />
                  <Text style={styles.placeholderTitle}>
                    {Platform.OS === 'web' ? 'Signal data requires mobile' :
                     'Waiting for signal...'}
                  </Text>
                  <Text style={styles.placeholderSub}>
                    {Platform.OS === 'web'
                      ? 'Push data via POST /api/signal-feed\nor open on Android via Expo Go'
                      : 'Collecting WiFi signal readings'}
                  </Text>
                </View>
              )}
            </View>

            {/* Network Info Card */}
            <View style={styles.netCard}>
              <View style={styles.netLeft}>
                <Text style={styles.netName}>{wifi.ssid || 'Unknown Network'}</Text>
                <Text style={styles.netDetail}>
                  {wifi.bssid || '—'}{wifi.frequency ? ` | ${wifi.frequency}MHz` : ''}
                </Text>
              </View>
              <View style={styles.netRight}>
                <Text style={[styles.netRSSI, { color: hasData ? signalColor : COLORS.textLight }]}>
                  {hasData ? `${currentRSSI} dBm` : '— dBm'}
                </Text>
                <Text style={[styles.netQuality, { color: hasData ? signalColor : COLORS.textLight }]}>
                  {hasData ? signalQuality : 'No data'}
                </Text>
              </View>
            </View>

            {/* Places List */}
            <View style={styles.placesHeader}>
              <Text style={styles.placesTitle}>
                Places{readings.length > 0 ? ` (${readings.length})` : ''}
              </Text>
              <TouchableOpacity testID="add-place-btn" onPress={handleAddPlace}>
                <Text style={styles.addBtn}>Add</Text>
              </TouchableOpacity>
            </View>

            {readings.length === 0 ? (
              <View style={styles.emptyPlaces}>
                <Text style={styles.emptyText}>
                  No places tagged yet. Tap "Add" to record{'\n'}a signal reading at your current location.
                </Text>
              </View>
            ) : (
              readings.map((r) => {
                const rColor = getSignalColor(r.rssi);
                const rQuality = getSignalQuality(r.rssi);
                const label = r.custom_tag || r.tag;
                const time = new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                return (
                  <Pressable
                    key={r.id}
                    testID={`place-${r.id}`}
                    style={styles.placeRow}
                    onLongPress={() => handleDeleteReading(r.id)}
                  >
                    <View style={styles.placeLeft}>
                      <Text style={styles.placeName}>{label}</Text>
                      <Text style={styles.placeDetail}>{time}</Text>
                    </View>
                    <View style={styles.placeRight}>
                      <Text style={[styles.placeRSSI, { color: rColor }]}>{r.rssi} dBm</Text>
                      <Text style={[styles.placeQuality, { color: rColor }]}>{rQuality}</Text>
                    </View>
                  </Pressable>
                );
              })
            )}
            <View style={{ height: 24 }} />
          </>
        ) : (
          /* ── Floor Plan Tab ── */
          <>
            {!project?.floor_plan_base64 ? (
              <View style={styles.fpEmpty}>
                <Ionicons name="image-outline" size={48} color="#D1D5DB" />
                <Text style={styles.placeholderTitle}>No Floor Plan</Text>
                <Text style={styles.placeholderSub}>
                  Upload a floor plan from the{'\n'}Projects tab to start mapping
                </Text>
              </View>
            ) : (
              <>
                <View style={[styles.fpCanvas, { width: fpW, height: fpH }]}>
                  <Pressable testID="floor-plan-canvas" onPress={handleTap}
                    style={{ width: fpW, height: fpH }}>
                    <Image source={{ uri: project.floor_plan_base64 }}
                      style={{ width: fpW, height: fpH }} contentFit="fill" />
                    {readings.map((r) => (
                      <View key={`p-${r.id}`} testID={`pin-${r.id}`} pointerEvents="none"
                        style={[styles.pin, {
                          left: (r.x_percent / 100) * fpW - PIN_SIZE / 2,
                          top: (r.y_percent / 100) * fpH - PIN_SIZE / 2,
                          backgroundColor: getSignalColor(r.rssi),
                        }]}>
                        <Text style={styles.pinLabel}>{r.rssi}</Text>
                      </View>
                    ))}
                  </Pressable>
                </View>
                <Text style={styles.fpHint}>Tap on the floor plan to place a reading</Text>

                {/* Compact RSSI bar below floor plan */}
                <View style={styles.fpRssiBar}>
                  <View style={[styles.fpDot, { backgroundColor: hasData ? signalColor : '#D1D5DB' }]} />
                  <Text style={[styles.fpRssiVal, { color: hasData ? signalColor : COLORS.textMuted }]}>
                    {hasData ? `${currentRSSI} dBm` : '— dBm'}
                  </Text>
                  <Text style={styles.fpRssiQual}>
                    {hasData ? signalQuality : ''}
                  </Text>
                  <Text style={styles.fpCount}>{readings.length} readings</Text>
                </View>
              </>
            )}
            <View style={{ height: 24 }} />
          </>
        )}
      </ScrollView>

      <TagModal visible={showTagModal} rssi={currentRSSI}
        onClose={() => setShowTagModal(false)} onSave={handleSave} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  scrollContent: { paddingHorizontal: 16 },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 10,
  },
  headerSSID: { fontSize: 17, fontWeight: '700', color: COLORS.textMain },
  liveDot: { width: 10, height: 10, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  pulse: { width: 8, height: 8, borderRadius: 4 },

  // Segmented control
  segmented: {
    flexDirection: 'row', marginHorizontal: 16, marginBottom: 16,
    backgroundColor: '#F3F4F6', borderRadius: 12, padding: 3,
  },
  segBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 10, borderRadius: 10,
  },
  segBtnActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  segText: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted },
  segTextActive: { color: COLORS.textMain },

  // Chart
  chartCard: { marginBottom: 16 },
  chartPlaceholder: {
    backgroundColor: '#FAFBFC', borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  placeholderTitle: { fontSize: 14, fontWeight: '600', color: '#9CA3AF', marginTop: 12 },
  placeholderSub: { fontSize: 12, color: '#D1D5DB', textAlign: 'center', marginTop: 6, lineHeight: 18 },

  // Network info
  netCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#fff', borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: '#F3F4F6', marginBottom: 20,
  },
  netLeft: { flex: 1 },
  netName: { fontSize: 16, fontWeight: '700', color: COLORS.textMain },
  netDetail: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  netRight: { alignItems: 'flex-end' },
  netRSSI: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  netQuality: { fontSize: 12, fontWeight: '600', marginTop: 2 },

  // Places
  placesHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 10,
  },
  placesTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textMain },
  addBtn: { fontSize: 15, fontWeight: '600', color: '#3B82F6' },
  emptyPlaces: { paddingVertical: 24, alignItems: 'center' },
  emptyText: { fontSize: 13, color: '#9CA3AF', textAlign: 'center', lineHeight: 20 },
  placeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6',
  },
  placeLeft: { flex: 1 },
  placeName: { fontSize: 15, fontWeight: '600', color: COLORS.textMain },
  placeDetail: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  placeRight: { alignItems: 'flex-end' },
  placeRSSI: { fontSize: 16, fontWeight: '800' },
  placeQuality: { fontSize: 11, fontWeight: '600', marginTop: 1 },

  // Floor plan tab
  fpEmpty: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 60,
  },
  fpCanvas: {
    borderRadius: 12, overflow: 'hidden', backgroundColor: '#F3F4F6',
    borderWidth: 1, borderColor: '#E5E7EB', alignSelf: 'center',
  },
  pin: {
    position: 'absolute', width: PIN_SIZE, height: PIN_SIZE, borderRadius: PIN_SIZE / 2,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: '#fff',
  },
  pinLabel: { fontSize: 8, fontWeight: '800', color: '#fff' },
  fpHint: {
    fontSize: 12, color: '#9CA3AF', textAlign: 'center', marginTop: 12, fontStyle: 'italic',
  },
  fpRssiBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    justifyContent: 'center', marginTop: 16,
    backgroundColor: '#F9FAFB', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10,
    alignSelf: 'center',
  },
  fpDot: { width: 10, height: 10, borderRadius: 5 },
  fpRssiVal: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  fpRssiQual: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  fpCount: { fontSize: 12, color: '#9CA3AF', marginLeft: 8 },
});
