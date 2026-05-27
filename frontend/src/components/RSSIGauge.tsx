import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, getSignalColor, getSignalQuality } from '@/src/constants/theme';

interface Props {
  rssi: number;
  compact?: boolean;
}

export function RSSIGauge({ rssi, compact }: Props) {
  const color = getSignalColor(rssi);
  const quality = getSignalQuality(rssi);

  if (compact) {
    return (
      <View style={styles.compactRow} testID="rssi-gauge-compact">
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[styles.compactValue, { color }]}>{rssi}</Text>
        <Text style={styles.compactUnit}>dBm</Text>
        <Text style={[styles.compactQuality, { color }]}>{quality}</Text>
        <View style={styles.simBadge}>
          <Text style={styles.simText}>SIM</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="rssi-gauge">
      <View style={[styles.ring, { borderColor: color }]}>
        <Text style={[styles.value, { color }]}>{rssi}</Text>
        <Text style={styles.unit}>dBm</Text>
      </View>
      <Text style={[styles.quality, { color }]}>{quality}</Text>
      <View style={styles.simBadge}>
        <Text style={styles.simText}>SIMULATED</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingVertical: 16 },
  ring: {
    width: 120, height: 120, borderRadius: 60, borderWidth: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3,
  },
  value: { fontSize: 36, fontWeight: '800', letterSpacing: -2 },
  unit: { fontSize: 13, color: COLORS.textMuted, marginTop: -2, fontWeight: '500' },
  quality: { fontSize: 15, fontWeight: '700', marginTop: 8, letterSpacing: 0.5 },
  simBadge: {
    backgroundColor: COLORS.surfaceElevated, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginTop: 6,
  },
  simText: { fontSize: 9, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 1 },
  compactRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  compactValue: { fontSize: 20, fontWeight: '800', letterSpacing: -1 },
  compactUnit: { fontSize: 12, color: COLORS.textMuted, fontWeight: '500' },
  compactQuality: { fontSize: 13, fontWeight: '700' },
});
