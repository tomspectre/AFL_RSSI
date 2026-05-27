import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions, Platform } from 'react-native';
import Svg, { Polyline, Line, Rect, Text as SvgText, Defs, LinearGradient, Stop } from 'react-native-svg';
import { COLORS, getSignalColor } from '@/src/constants/theme';
import type { WiFiReading } from '@/src/hooks/useWiFiSignal';

const CHART_W = Dimensions.get('window').width - 64;
const CHART_H = 140;
const PADDING = { top: 10, right: 10, bottom: 20, left: 42 };
const PLOT_W = CHART_W - PADDING.left - PADDING.right;
const PLOT_H = CHART_H - PADDING.top - PADDING.bottom;

// dBm range
const MIN_DBM = -100;
const MAX_DBM = -20;
const RANGE = MAX_DBM - MIN_DBM; // 80

const GRID_LINES = [-20, -40, -60, -80, -100];

function dbmToY(dbm: number): number {
  const ratio = (dbm - MIN_DBM) / RANGE; // 0 (weak) to 1 (strong)
  return PADDING.top + PLOT_H * (1 - ratio);
}

interface Props {
  history: WiFiReading[];
}

export function SignalChart({ history }: Props) {
  const hasRealData = useMemo(
    () => history.some((r) => r.rssi !== null),
    [history],
  );

  const points = useMemo(() => {
    const valid = history.filter((r) => r.rssi !== null);
    if (valid.length < 2) return '';
    const step = PLOT_W / (valid.length - 1);
    return valid
      .map((r, i) => `${PADDING.left + i * step},${dbmToY(r.rssi!)}`)
      .join(' ');
  }, [history]);

  const lastRSSI = history.length > 0 ? (history[history.length - 1].rssi ?? null) : null;
  const lineColor = lastRSSI !== null ? getSignalColor(lastRSSI) : COLORS.textLight;

  // Gradient fill points (closed polygon)
  const fillPoints = useMemo(() => {
    const valid = history.filter((r) => r.rssi !== null);
    if (valid.length < 2) return '';
    const step = PLOT_W / (valid.length - 1);
    const top = valid
      .map((r, i) => `${PADDING.left + i * step},${dbmToY(r.rssi!)}`)
      .join(' ');
    const bottomRight = `${PADDING.left + (valid.length - 1) * step},${PADDING.top + PLOT_H}`;
    const bottomLeft = `${PADDING.left},${PADDING.top + PLOT_H}`;
    return `${top} ${bottomRight} ${bottomLeft}`;
  }, [history]);

  return (
    <View style={styles.container} testID="signal-chart">
      <View style={styles.headerRow}>
        <Text style={styles.title}>Signal Strength</Text>
        <Text style={styles.unit}>(dBm)</Text>
        {hasRealData && (
          <View style={styles.liveDot}>
            <View style={styles.liveDotInner} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        )}
      </View>

      {!hasRealData ? (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderTitle}>
            {Platform.OS === 'web'
              ? 'WiFi data requires a mobile device'
              : 'Collecting signal data...'}
          </Text>
          <Text style={styles.placeholderSub}>
            {Platform.OS === 'web'
              ? 'Open this app on Android via Expo Go to see real-time WiFi signal'
              : Platform.OS === 'ios'
                ? 'iOS does not expose WiFi signal strength via standard APIs.\nA development build with native modules is required.'
                : 'Waiting for signal readings...'}
          </Text>
        </View>
      ) : (
        <Svg width={CHART_W} height={CHART_H}>
          {/* Background */}
          <Rect x={0} y={0} width={CHART_W} height={CHART_H} fill={COLORS.surface} rx={8} />

          {/* Grid lines */}
          {GRID_LINES.map((dbm) => {
            const y = dbmToY(dbm);
            return (
              <React.Fragment key={dbm}>
                <Line
                  x1={PADDING.left} y1={y}
                  x2={PADDING.left + PLOT_W} y2={y}
                  stroke={COLORS.borderLight} strokeWidth={1}
                  strokeDasharray="4,4"
                />
                <SvgText
                  x={PADDING.left - 6} y={y + 3}
                  fontSize={9} fill={COLORS.textMuted}
                  textAnchor="end"
                >
                  {dbm}
                </SvgText>
              </React.Fragment>
            );
          })}

          {/* Signal zones (background bands) */}
          <Rect
            x={PADDING.left} y={dbmToY(-20)}
            width={PLOT_W} height={dbmToY(-60) - dbmToY(-20)}
            fill={COLORS.signalStrong} opacity={0.06}
          />
          <Rect
            x={PADDING.left} y={dbmToY(-60)}
            width={PLOT_W} height={dbmToY(-80) - dbmToY(-60)}
            fill={COLORS.signalMedium} opacity={0.06}
          />
          <Rect
            x={PADDING.left} y={dbmToY(-80)}
            width={PLOT_W} height={dbmToY(-100) - dbmToY(-80)}
            fill={COLORS.signalWeak} opacity={0.06}
          />

          {/* Fill area under line */}
          <Defs>
            <LinearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={lineColor} stopOpacity={0.3} />
              <Stop offset="1" stopColor={lineColor} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          {fillPoints ? (
            <Polyline points={fillPoints} fill="url(#fillGrad)" stroke="none" />
          ) : null}

          {/* Line */}
          {points ? (
            <Polyline
              points={points}
              fill="none"
              stroke={lineColor}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {/* Current value dot */}
          {lastRSSI !== null && points && (() => {
            const valid = history.filter((r) => r.rssi !== null);
            const step = PLOT_W / (valid.length - 1);
            const cx = PADDING.left + (valid.length - 1) * step;
            const cy = dbmToY(lastRSSI);
            return (
              <>
                <Rect
                  x={cx - 1.5} y={cy - 1.5}
                  width={7} height={7} rx={3.5}
                  fill={COLORS.white} stroke={lineColor} strokeWidth={2}
                />
              </>
            );
          })()}
        </Svg>
      )}

      {/* Zone indicators */}
      <View style={styles.zones}>
        <View style={styles.zone}>
          <View style={[styles.zoneDot, { backgroundColor: COLORS.signalStrong }]} />
          <Text style={styles.zoneText}>Strong (&gt;-60)</Text>
        </View>
        <View style={styles.zone}>
          <View style={[styles.zoneDot, { backgroundColor: COLORS.signalMedium }]} />
          <Text style={styles.zoneText}>Fair (-60 to -80)</Text>
        </View>
        <View style={styles.zone}>
          <View style={[styles.zoneDot, { backgroundColor: COLORS.signalWeak }]} />
          <Text style={styles.zoneText}>Weak (&lt;-80)</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10,
  },
  title: { fontSize: 14, fontWeight: '700', color: COLORS.textMain },
  unit: { fontSize: 11, color: COLORS.textMuted },
  liveDot: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    marginLeft: 'auto', backgroundColor: '#ECFDF5',
    borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3,
  },
  liveDotInner: {
    width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.signalStrong,
  },
  liveText: { fontSize: 9, fontWeight: '800', color: COLORS.signalStrong, letterSpacing: 0.5 },
  placeholder: {
    height: CHART_H, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.surface, borderRadius: 8,
  },
  placeholderTitle: {
    fontSize: 13, fontWeight: '600', color: COLORS.textMuted, textAlign: 'center',
  },
  placeholderSub: {
    fontSize: 11, color: COLORS.textLight, textAlign: 'center', marginTop: 6, lineHeight: 16,
  },
  zones: {
    flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 10,
  },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  zoneDot: { width: 8, height: 8, borderRadius: 4 },
  zoneText: { fontSize: 9, color: COLORS.textMuted, fontWeight: '500' },
});
