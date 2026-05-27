import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, getSignalColor, getSignalQuality } from '@/src/constants/theme';
import type { WiFiState } from '@/src/hooks/useWiFiSignal';

interface Props {
  wifi: WiFiState;
  compact?: boolean;
}

export function RSSIGauge({ wifi, compact }: Props) {
  const { rssi, strength, ssid, isWifi, isReal, isConnected, frequency, linkSpeed } = wifi;
  const displayRSSI = rssi ?? -100;
  const color = getSignalColor(displayRSSI);
  const quality = getSignalQuality(displayRSSI);

  if (compact) {
    return (
      <View style={styles.compactRow} testID="rssi-gauge-compact">
        <View style={[styles.dot, { backgroundColor: isWifi ? color : COLORS.textLight }]} />
        {isReal ? (
          <>
            <Text style={[styles.compactValue, { color }]}>{displayRSSI}</Text>
            <Text style={styles.compactUnit}>dBm</Text>
            <Text style={[styles.compactQuality, { color }]}>{quality}</Text>
          </>
        ) : isWifi ? (
          <>
            <Text style={styles.compactSSID} numberOfLines={1}>{ssid || 'WiFi Connected'}</Text>
            <View style={styles.nativeBadge}>
              <Text style={styles.nativeBadgeText}>
                {Platform.OS === 'web' ? 'WEB' : 'NO RSSI'}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.compactNoWifi}>
            {isConnected ? 'Not on WiFi' : 'No Connection'}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container} testID="rssi-gauge">
      {isReal ? (
        <>
          <View style={[styles.ring, { borderColor: color }]}>
            <Text style={[styles.value, { color }]}>{displayRSSI}</Text>
            <Text style={styles.unit}>dBm</Text>
          </View>
          <Text style={[styles.quality, { color }]}>{quality}</Text>
          {ssid && <Text style={styles.ssidLabel}>{ssid}</Text>}
          {frequency ? (
            <Text style={styles.meta}>{frequency}MHz{linkSpeed ? ` / ${linkSpeed}Mbps` : ''}</Text>
          ) : null}
          <View style={styles.realBadge}>
            <Ionicons name="wifi" size={10} color={COLORS.signalStrong} />
            <Text style={styles.realBadgeText}>LIVE</Text>
          </View>
        </>
      ) : (
        <>
          <View style={[styles.ring, { borderColor: isWifi ? COLORS.border : COLORS.textLight }]}>
            <Ionicons name={isWifi ? 'wifi' : 'wifi-outline'} size={36}
              color={isWifi ? COLORS.textMuted : COLORS.textLight} />
          </View>
          {isWifi ? (
            <>
              <Text style={styles.ssidLabel}>{ssid || 'WiFi Connected'}</Text>
              <Text style={styles.noRssiNote}>
                {Platform.OS === 'ios'
                  ? 'iOS does not expose signal strength'
                  : Platform.OS === 'web'
                    ? 'WiFi data requires mobile device'
                    : 'Signal data unavailable'}
              </Text>
            </>
          ) : (
            <Text style={styles.noRssiNote}>
              {isConnected ? 'Connected but not on WiFi' : 'No network connection'}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingVertical: 16 },
  ring: {
    width: 120, height: 120, borderRadius: 60, borderWidth: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08,
    shadowRadius: 8, elevation: 3,
  },
  value: { fontSize: 36, fontWeight: '800', letterSpacing: -2 },
  unit: { fontSize: 13, color: COLORS.textMuted, marginTop: -2, fontWeight: '500' },
  quality: { fontSize: 15, fontWeight: '700', marginTop: 8, letterSpacing: 0.5 },
  ssidLabel: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  meta: { fontSize: 11, color: COLORS.textLight, marginTop: 2 },
  realBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#ECFDF5', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3, marginTop: 8,
  },
  realBadgeText: { fontSize: 10, fontWeight: '700', color: COLORS.signalStrong, letterSpacing: 1 },
  noRssiNote: {
    fontSize: 12, color: COLORS.textMuted, marginTop: 8, textAlign: 'center', lineHeight: 18,
  },
  nativeBadge: {
    backgroundColor: COLORS.surfaceElevated, borderRadius: 4,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  nativeBadgeText: { fontSize: 9, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 0.5 },
  compactRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  compactValue: { fontSize: 20, fontWeight: '800', letterSpacing: -1 },
  compactUnit: { fontSize: 12, color: COLORS.textMuted, fontWeight: '500' },
  compactQuality: { fontSize: 13, fontWeight: '700' },
  compactSSID: { fontSize: 14, fontWeight: '600', color: COLORS.textMain, flex: 1 },
  compactNoWifi: { fontSize: 14, color: COLORS.textMuted },
});
