import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Polyline, Line, Rect, Text as SvgText,
  Defs, LinearGradient, Stop, Circle,
} from 'react-native-svg';
import type { WiFiReading } from '@/src/hooks/useWiFiSignal';

const MIN_DBM = -100;
const MAX_DBM = -30;
const RANGE = MAX_DBM - MIN_DBM; // 70
const PAD = { top: 16, bottom: 24, left: 8, right: 40 };
const GRID = [-30, -40, -50, -60, -70, -80, -90];

interface TaggedPoint {
  label: string;
  rssi: number;
  index: number; // position in the history
}

interface Props {
  width: number;
  height: number;
  history: WiFiReading[];
  taggedPoints?: TaggedPoint[];
}

function dbmToY(dbm: number, plotH: number): number {
  const clamped = Math.max(MIN_DBM, Math.min(MAX_DBM, dbm));
  const ratio = (clamped - MIN_DBM) / RANGE;
  return PAD.top + plotH * (1 - ratio);
}

function getColor(rssi: number): string {
  if (rssi >= -50) return '#22C55E';
  if (rssi >= -60) return '#4ADE80';
  if (rssi >= -70) return '#FACC15';
  if (rssi >= -80) return '#FB923C';
  return '#EF4444';
}

export function SignalLineChart({ width, height, history, taggedPoints }: Props) {
  const PLOT_W = width - PAD.left - PAD.right;
  const PLOT_H = height - PAD.top - PAD.bottom;

  const validReadings = useMemo(
    () => history.filter((r) => r.rssi !== null),
    [history],
  );

  const step = validReadings.length > 1 ? PLOT_W / (validReadings.length - 1) : PLOT_W;

  const linePoints = useMemo(() => {
    if (validReadings.length < 2) return '';
    return validReadings
      .map((r, i) => `${PAD.left + i * step},${dbmToY(r.rssi!, PLOT_H)}`)
      .join(' ');
  }, [validReadings, PLOT_H, step]);

  const fillPoints = useMemo(() => {
    if (validReadings.length < 2) return '';
    const top = validReadings
      .map((r, i) => `${PAD.left + i * step},${dbmToY(r.rssi!, PLOT_H)}`)
      .join(' ');
    const lastX = PAD.left + (validReadings.length - 1) * step;
    return `${top} ${lastX},${PAD.top + PLOT_H} ${PAD.left},${PAD.top + PLOT_H}`;
  }, [validReadings, PLOT_H, step]);

  const lastRSSI = validReadings.length > 0 ? validReadings[validReadings.length - 1].rssi! : -70;
  const lineColor = getColor(lastRSSI);

  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height}>
        {/* Background */}
        <Rect x={0} y={0} width={width} height={height} fill="#FAFBFC" rx={12} />

        {/* Horizontal grid lines + right-side dBm labels */}
        {GRID.map((dbm) => {
          const y = dbmToY(dbm, PLOT_H);
          if (y < PAD.top || y > PAD.top + PLOT_H) return null;
          return (
            <React.Fragment key={dbm}>
              <Line
                x1={PAD.left} y1={y} x2={width - PAD.right} y2={y}
                stroke="#E5E7EB" strokeWidth={0.5}
                strokeDasharray={dbm === -60 ? '' : '4,4'}
              />
              <SvgText
                x={width - 6} y={y + 4}
                fontSize={10} fill="#94A3B8"
                textAnchor="end" fontWeight="500"
              >
                {dbm}
              </SvgText>
            </React.Fragment>
          );
        })}

        {/* dBm unit label */}
        <SvgText
          x={width - 6} y={PAD.top + PLOT_H + 16}
          fontSize={9} fill="#94A3B8" textAnchor="end" fontWeight="600"
        >
          dBm
        </SvgText>

        {/* Gradient fill under line */}
        {fillPoints ? (
          <>
            <Defs>
              <LinearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={lineColor} stopOpacity={0.25} />
                <Stop offset="0.6" stopColor={lineColor} stopOpacity={0.08} />
                <Stop offset="1" stopColor={lineColor} stopOpacity={0.01} />
              </LinearGradient>
            </Defs>
            <Polyline points={fillPoints} fill="url(#chartFill)" stroke="none" />
          </>
        ) : null}

        {/* Signal line */}
        {linePoints ? (
          <Polyline
            points={linePoints}
            fill="none"
            stroke={lineColor}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}

        {/* Tagged points (rooms/places markers) */}
        {taggedPoints?.map((tp, i) => {
          const idx = Math.min(tp.index, validReadings.length - 1);
          if (idx < 0 || validReadings.length < 2) return null;
          const cx = PAD.left + idx * step;
          const cy = dbmToY(tp.rssi, PLOT_H);
          const col = getColor(tp.rssi);
          return (
            <React.Fragment key={`tp-${i}`}>
              {/* Vertical dashed line */}
              <Line x1={cx} y1={PAD.top} x2={cx} y2={PAD.top + PLOT_H}
                stroke="#CBD5E1" strokeWidth={1} strokeDasharray="3,3" />
              {/* Dot */}
              <Circle cx={cx} cy={cy} r={5} fill={col} stroke="#fff" strokeWidth={2} />
              {/* Label pill */}
              <Rect x={cx - 28} y={cy - 24} width={56} height={18} rx={9} fill="#3B82F6" />
              <SvgText x={cx} y={cy - 12} fontSize={10} fill="#fff"
                textAnchor="middle" fontWeight="700">
                {tp.label}
              </SvgText>
            </React.Fragment>
          );
        })}

        {/* Current value dot (trailing end) */}
        {validReadings.length >= 2 && (() => {
          const cx = PAD.left + (validReadings.length - 1) * step;
          const cy = dbmToY(lastRSSI, PLOT_H);
          return (
            <Circle cx={cx} cy={cy} r={4} fill={lineColor} stroke="#fff" strokeWidth={2} />
          );
        })()}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 12, overflow: 'hidden' },
});
