import { useEffect, useState, useRef, useCallback } from 'react';
import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';
import { Platform } from 'react-native';

const MAX_HISTORY = 40;

// Convert Android strength (0-100) to approximate dBm
// Android calculates: strength = ((rssi - MIN_RSSI) / (MAX_RSSI - MIN_RSSI)) * 100
// MIN_RSSI = -100, MAX_RSSI = -55
function strengthToRSSI(strength: number): number {
  return Math.round((strength / 100) * 45 - 100);
}

export interface WiFiReading {
  timestamp: number;
  rssi: number | null;       // dBm estimate (null if unavailable)
  strength: number | null;   // 0-100 raw strength (Android only)
}

export interface WiFiState {
  ssid: string | null;
  bssid: string | null;
  rssi: number | null;
  strength: number | null;
  frequency: number | null;
  linkSpeed: number | null;
  ipAddress: string | null;
  isConnected: boolean;
  isWifi: boolean;
  isReal: boolean;
  platform: string;
}

export function useWiFiSignal(intervalMs = 1000) {
  const [wifi, setWifi] = useState<WiFiState>({
    ssid: null, bssid: null, rssi: null, strength: null,
    frequency: null, linkSpeed: null, ipAddress: null,
    isConnected: false, isWifi: false,
    isReal: false, platform: Platform.OS,
  });
  const [history, setHistory] = useState<WiFiReading[]>([]);
  const mountedRef = useRef(true);

  const fetchSignal = useCallback(async () => {
    if (!mountedRef.current) return;
    try {
      const state = await NetInfo.fetch();
      const isWifi = state.type === NetInfoStateType.wifi;
      const details = (isWifi && state.details) ? state.details as any : null;

      const rawStrength: number | null = details?.strength ?? null;
      const rssi = rawStrength !== null ? strengthToRSSI(rawStrength) : null;
      const isReal = rawStrength !== null;

      const newState: WiFiState = {
        ssid: details?.ssid ?? null,
        bssid: details?.bssid ?? null,
        rssi,
        strength: rawStrength,
        frequency: details?.frequency ?? null,
        linkSpeed: details?.linkSpeed ?? null,
        ipAddress: details?.ipAddress ?? null,
        isConnected: state.isConnected ?? false,
        isWifi,
        isReal,
        platform: Platform.OS,
      };
      setWifi(newState);

      // Always add to history (null rssi = gap in the chart)
      const reading: WiFiReading = {
        timestamp: Date.now(),
        rssi,
        strength: rawStrength,
      };
      setHistory(prev => {
        const next = [...prev, reading];
        return next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
      });
    } catch {
      // NetInfo not available (web or permission issue)
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchSignal();
    const id = setInterval(fetchSignal, intervalMs);
    return () => {
      mountedRef.current = false;
      clearInterval(id);
    };
  }, [fetchSignal, intervalMs]);

  return { wifi, history };
}
