import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Alert,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, getSignalColor, getSignalQuality } from '@/src/constants/theme';
import { api } from '@/src/api/client';
import { storage } from '@/src/utils/storage';

interface Reading {
  id: string;
  project_id: string;
  rssi: number;
  x_percent: number;
  y_percent: number;
  tag: string;
  custom_tag?: string;
  notes?: string;
  signal_quality: string;
  created_at: string;
}

interface Stats {
  total_readings: number;
  avg_rssi: number | null;
  min_rssi: number | null;
  max_rssi: number | null;
  weak_spots: number;
  strong_spots: number;
  by_tag: Record<string, { count: number; avg_rssi: number }>;
}

export default function ReadingsScreen() {
  const insets = useSafeAreaInsets();
  const [readings, setReadings] = useState<Reading[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectName, setProjectName] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const pid = await storage.getItem('active_project_id', '');
      if (pid && typeof pid === 'string' && pid.length > 0) {
        const [proj, reads, st] = await Promise.all([
          api.getProject(pid),
          api.getReadings(pid),
          api.getStats(pid),
        ]);
        setProjectName(proj.name);
        setReadings(reads);
        setStats(st);
      } else {
        setReadings([]);
        setStats(null);
      }
    } catch {
      setReadings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, []);

  const handleDelete = (id: string) => {
    Alert.alert('Delete Reading', 'Remove this reading?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteReading(id);
            loadData();
          } catch {
            Alert.alert('Error', 'Failed to delete reading');
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: Reading }) => {
    const color = getSignalColor(item.rssi);
    const tagLabel = item.custom_tag || item.tag;
    const time = new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const date = new Date(item.created_at).toLocaleDateString();

    return (
      <View style={styles.card} testID={`reading-card-${item.id}`}>
        <View style={styles.cardLeft}>
          <View style={[styles.signalBadge, { backgroundColor: color }]}>
            <Text style={styles.signalValue}>{item.rssi}</Text>
            <Text style={styles.signalUnit}>dBm</Text>
          </View>
        </View>
        <View style={styles.cardMid}>
          <Text style={styles.tagLabel}>{tagLabel}</Text>
          <Text style={[styles.qualityLabel, { color }]}>{getSignalQuality(item.rssi)}</Text>
          {item.notes ? <Text style={styles.notes} numberOfLines={1}>{item.notes}</Text> : null}
          <Text style={styles.dateLabel}>{date} {time}</Text>
        </View>
        <TouchableOpacity
          testID={`delete-reading-${item.id}`}
          style={styles.deleteBtn}
          onPress={() => handleDelete(item.id)}
        >
          <Ionicons name="trash-outline" size={18} color={COLORS.signalWeak} />
        </TouchableOpacity>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top + 60 }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="readings-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Readings</Text>
        {projectName ? <Text style={styles.headerSub}>{projectName}</Text> : null}
      </View>

      {/* Stats bar */}
      {stats && stats.total_readings > 0 && (
        <View style={styles.statsRow}>
          <StatBox label="AVG" value={`${stats.avg_rssi}dBm`} />
          <StatBox label="MIN" value={`${stats.min_rssi}dBm`} color={COLORS.signalWeak} />
          <StatBox label="MAX" value={`${stats.max_rssi}dBm`} color={COLORS.signalStrong} />
          <StatBox label="WEAK" value={`${stats.weak_spots}`} color={COLORS.signalWeak} />
        </View>
      )}

      {readings.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="bar-chart-outline" size={48} color={COLORS.border} />
          <Text style={styles.emptyTitle}>No Readings Yet</Text>
          <Text style={styles.emptySub}>
            Place readings on the floor plan{'\n'}using the Scanner tab
          </Text>
        </View>
      ) : (
        <FlatList
          data={readings}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={false} onRefresh={loadData} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

function StatBox({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : {}]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  centered: {
    flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center',
  },
  header: {
    paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', color: COLORS.textMain, letterSpacing: -0.5 },
  headerSub: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  statsRow: {
    flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, gap: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  statBox: {
    flex: 1, backgroundColor: COLORS.surface, borderRadius: 10, padding: 10, alignItems: 'center',
  },
  statLabel: { fontSize: 9, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 1 },
  statValue: { fontSize: 14, fontWeight: '800', color: COLORS.textMain, marginTop: 2 },
  list: { padding: 16, gap: 10 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12, gap: 12,
  },
  cardLeft: {},
  signalBadge: {
    width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
  },
  signalValue: { fontSize: 16, fontWeight: '800', color: COLORS.white },
  signalUnit: { fontSize: 9, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: -2 },
  cardMid: { flex: 1 },
  tagLabel: { fontSize: 15, fontWeight: '700', color: COLORS.textMain },
  qualityLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  notes: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  dateLabel: { fontSize: 11, color: COLORS.textLight, marginTop: 4 },
  deleteBtn: { padding: 8 },
  emptyContainer: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textMain, marginTop: 16 },
  emptySub: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 20 },
});
