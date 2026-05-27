import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Alert,
  ActivityIndicator, Dimensions, RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, getSignalColor } from '@/src/constants/theme';
import { api } from '@/src/api/client';
import { useWiFiSignal } from '@/src/hooks/useWiFiSignal';
import { RSSIGauge } from '@/src/components/RSSIGauge';
import { SignalChart } from '@/src/components/SignalChart';
import { TagModal } from '@/src/components/TagModal';
import { storage } from '@/src/utils/storage';

const SCREEN_W = Dimensions.get('window').width;
const PIN_SIZE = 26;
const HEAT_SIZE = 90;

interface Reading {
  id: string;
  rssi: number;
  x_percent: number;
  y_percent: number;
  tag: string;
  custom_tag?: string;
  signal_quality: string;
}

interface Project {
  id: string;
  name: string;
  floor_plan_base64?: string;
  floor_plan_width?: number;
  floor_plan_height?: number;
  reading_count: number;
}

export default function ScannerScreen() {
  const insets = useSafeAreaInsets();
  const { wifi, history } = useWiFiSignal(1000);
  const [project, setProject] = useState<Project | null>(null);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHeatMap, setShowHeatMap] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);
  const [tapPos, setTapPos] = useState<{ x: number; y: number } | null>(null);

  const canvasW = SCREEN_W - 32;
  const canvasH = project?.floor_plan_width && project?.floor_plan_height
    ? canvasW * (project.floor_plan_height / project.floor_plan_width)
    : 300;

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const pid = await storage.getItem('active_project_id', '');
      if (pid && typeof pid === 'string' && pid.length > 0) {
        const proj = await api.getProject(pid);
        setProject(proj);
        const reads = await api.getReadings(pid);
        setReadings(reads);
      } else {
        setProject(null);
        setReadings([]);
      }
    } catch {
      setProject(null);
      setReadings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, []);

  const handleTap = (e: any) => {
    const { locationX, locationY } = e.nativeEvent;
    const x = Math.max(0, Math.min(100, (locationX / canvasW) * 100));
    const y = Math.max(0, Math.min(100, (locationY / canvasH) * 100));
    setTapPos({ x, y });
    setShowTagModal(true);
  };

  const currentRSSI = wifi.rssi ?? -70; // fallback for saving

  const handleSave = async (tag: string, customTag?: string, notes?: string) => {
    if (!tapPos || !project) return;
    try {
      await api.createReading(project.id, {
        rssi: currentRSSI,
        x_percent: tapPos.x,
        y_percent: tapPos.y,
        tag,
        custom_tag: customTag,
        notes,
      });
      const reads = await api.getReadings(project.id);
      setReadings(reads);
      setShowTagModal(false);
    } catch {
      Alert.alert('Error', 'Failed to save reading');
    }
  };

  // --- Empty states ---
  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top + 60 }]} testID="scanner-loading">
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!project) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top + 40 }]} testID="scanner-empty">
        <Ionicons name="wifi" size={56} color={COLORS.border} />
        <Text style={styles.emptyTitle}>No Active Project</Text>
        <Text style={styles.emptySub}>
          Go to the Projects tab to create{'\n'}or select a project
        </Text>
        <View style={styles.gaugeSpacer}>
          <RSSIGauge wifi={wifi} />
        </View>
        <SignalChart history={history} />
      </View>
    );
  }

  if (!project.floor_plan_base64) {
    return (
      <ScrollView
        style={[styles.root, { paddingTop: insets.top }]}
        contentContainerStyle={styles.scrollContent}
        testID="scanner-no-plan"
      >
        <View style={styles.emptyBlock}>
          <Ionicons name="image-outline" size={56} color={COLORS.border} />
          <Text style={styles.emptyTitle}>No Floor Plan</Text>
          <Text style={styles.emptySub}>
            Upload a floor plan from the{'\n'}Projects tab to start mapping
          </Text>
        </View>
        <RSSIGauge wifi={wifi} />
        <View style={{ height: 16 }} />
        <SignalChart history={history} />
      </ScrollView>
    );
  }

  // --- Main scanner view ---
  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="scanner-screen">
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle} numberOfLines={1}>{project.name}</Text>
          <Text style={styles.headerSub}>
            {readings.length} readings
            {wifi.ssid ? ` · ${wifi.ssid}` : ''}
          </Text>
        </View>
        <Pressable
          testID="toggle-heatmap-btn"
          style={[styles.heatBtn, showHeatMap && styles.heatBtnOn]}
          onPress={() => setShowHeatMap(!showHeatMap)}
        >
          <Ionicons name={showHeatMap ? 'flame' : 'flame-outline'} size={18}
            color={showHeatMap ? COLORS.white : COLORS.primary} />
          <Text style={[styles.heatBtnText, showHeatMap && { color: COLORS.white }]}>
            Heat Map
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={false} onRefresh={loadData} />}
      >
        {/* Floor plan canvas */}
        <View style={[styles.canvasOuter, { width: canvasW, height: canvasH }]}>
          <Pressable
            testID="floor-plan-canvas"
            onPress={handleTap}
            style={{ width: canvasW, height: canvasH }}
          >
            <Image
              source={{ uri: project.floor_plan_base64 }}
              style={{ width: canvasW, height: canvasH }}
              contentFit="fill"
            />

            {/* Heat circles */}
            {showHeatMap && readings.map((r) => (
              <View
                key={`h-${r.id}`}
                pointerEvents="none"
                style={[styles.heat, {
                  left: (r.x_percent / 100) * canvasW - HEAT_SIZE / 2,
                  top: (r.y_percent / 100) * canvasH - HEAT_SIZE / 2,
                  width: HEAT_SIZE, height: HEAT_SIZE, borderRadius: HEAT_SIZE / 2,
                  backgroundColor: getSignalColor(r.rssi),
                }]}
              />
            ))}

            {/* Pins */}
            {readings.map((r) => (
              <View
                key={`p-${r.id}`}
                testID={`pin-${r.id}`}
                pointerEvents="none"
                style={[styles.pin, {
                  left: (r.x_percent / 100) * canvasW - PIN_SIZE / 2,
                  top: (r.y_percent / 100) * canvasH - PIN_SIZE / 2,
                  backgroundColor: getSignalColor(r.rssi),
                }]}
              >
                <Text style={styles.pinLabel}>{r.rssi}</Text>
              </View>
            ))}
          </Pressable>
        </View>

        <Text style={styles.hint}>Tap on the floor plan to place a signal reading</Text>

        {/* Real-time signal chart */}
        <View style={{ marginTop: 12 }}>
          <SignalChart history={history} />
        </View>

        <View style={{ height: 16 }} />
      </ScrollView>

      {/* Bottom RSSI bar */}
      <View style={styles.rssiBar}>
        <RSSIGauge wifi={wifi} compact />
      </View>

      <TagModal
        visible={showTagModal}
        rssi={currentRSSI}
        onClose={() => setShowTagModal(false)}
        onSave={handleSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  centered: {
    flex: 1, backgroundColor: COLORS.background,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32,
  },
  emptyBlock: { alignItems: 'center', paddingVertical: 32 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textMain, marginTop: 16 },
  emptySub: {
    fontSize: 14, color: COLORS.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 20,
  },
  gaugeSpacer: { marginTop: 24, marginBottom: 16 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  headerLeft: { flex: 1, marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textMain },
  headerSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  heatBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1.5, borderColor: COLORS.border,
  },
  heatBtnOn: { backgroundColor: COLORS.signalWeak, borderColor: COLORS.signalWeak },
  heatBtnText: { fontSize: 12, fontWeight: '600', color: COLORS.textMain },
  scroll: { flex: 1 },
  scrollContent: { alignItems: 'center', paddingVertical: 16 },
  canvasOuter: {
    borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1, borderColor: COLORS.border,
  },
  heat: { position: 'absolute', opacity: 0.25 },
  pin: {
    position: 'absolute', width: PIN_SIZE, height: PIN_SIZE, borderRadius: PIN_SIZE / 2,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: COLORS.white,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2, shadowRadius: 3, elevation: 3,
  },
  pinLabel: { fontSize: 8, fontWeight: '800', color: COLORS.white },
  hint: { fontSize: 12, color: COLORS.textLight, marginTop: 12, fontStyle: 'italic' },
  rssiBar: {
    borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.white,
  },
});
