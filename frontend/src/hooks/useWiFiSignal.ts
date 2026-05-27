import { useEffect, useState, useRef, useCallback } from 'react';
import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';
import { Platform } from 'react-native';
import { api } from '@/src/api/client';
import { getWifiInfo as getNativeWifi } from '@/modules/wifi-signal';

const MAX_HISTORY = 60;

// Android NetInfo strength (0-100) → approximate dBm
function strengthToRSSI(strength: number): number {
  return Math.round((strength / 100) * 45 - 100);
}

export interface WiFiReading {
  timestamp: number;
  rssi: number | null;
  strength: number | null;
  source: string; // 'native' | 'netinfo' | 'feed' | 'manual'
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
  source: string;
}

export function useWiFiSignal(intervalMs = 1000) {
  const [wifi, setWifi] = useState<WiFiState>({
    ssid: null, bssid: null, rssi: null, strength: null,
    frequency: null, linkSpeed: null, ipAddress: null,
    isConnected: false, isWifi: false,
    isReal: false, platform: Platform.OS, source: 'none',
  });
  const [history, setHistory] = useState<WiFiReading[]>([]);
  const mountedRef = useRef(true);
  const lastFeedTsRef = useRef('');

  // ── Priority 1: Native iOS module (NEHotspotNetwork) ──
  const fetchNative = useCallback(async (): Promise<WiFiReading | null> => {
    if (Platform.OS !== 'ios') return null;
    try {
      const info = await getNativeWifi();
      if (!info) return null;
      setWifi(prev => ({
        ...prev,
        ssid: info.ssid,
        bssid: info.bssid,
        rssi: info.rssi,
        signalStrength: info.signalStrength,
        isConnected: true,
        isWifi: true,
        isReal: true,
        source: 'native',
      } as any));
      return { timestamp: Date.now(), rssi: info.rssi, strength: null, source: 'native' };
    } catch { return null; }
  }, []);

  // ── Priority 2: NetInfo (Android signal strength) ──
  const fetchNetInfo = useCallback(async (): Promise<WiFiReading | null> => {
    try {
      const state = await NetInfo.fetch();
      const isWifi = state.type === NetInfoStateType.wifi;
      const details = (isWifi && state.details) ? state.details as any : null;
      const rawStrength: number | null = details?.strength ?? null;
      const rssi = rawStrength !== null ? strengthToRSSI(rawStrength) : null;

      setWifi(prev => ({
        ...prev,
        ssid: details?.ssid ?? prev.ssid,
        bssid: details?.bssid ?? prev.bssid,
        frequency: details?.frequency ?? null,
        linkSpeed: details?.linkSpeed ?? null,
        ipAddress: details?.ipAddress ?? null,
        isConnected: state.isConnected ?? false,
        isWifi,
        ...(rssi !== null ? { rssi, strength: rawStrength, isReal: true, source: 'netinfo' } : {}),
      }));

      return rssi !== null ? { timestamp: Date.now(), rssi, strength: rawStrength, source: 'netinfo' } : null;
    } catch { return null; }
  }, []);

  // ── Priority 3: Backend signal feed (Shortcuts, scripts, routers) ──
  const fetchFeed = useCallback(async (): Promise<WiFiReading[]> => {
    try {
      const entries: any[] = await api.getSignalFeed(60);
      if (!entries.length) return [];
      const lastTs = entries[entries.length - 1]?.timestamp ?? '';
      if (lastTs === lastFeedTsRef.current) return [];
      lastFeedTsRef.current = lastTs;

      const latest = entries[entries.length - 1];
      setWifi(prev => ({
        ...prev,
        rssi: latest.rssi,
        ssid: latest.ssid ?? prev.ssid,
        bssid: latest.bssid ?? prev.bssid,
        isReal: true,
        source: latest.source ?? 'feed',
      }));

      return entries.map((e: any) => ({
        timestamp: new Date(e.timestamp).getTime(),
        rssi: e.rssi,
        strength: null,
        source: e.source ?? 'feed',
      }));
    } catch { return []; }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const tick = async () => {
      if (!mountedRef.current) return;

      // Try native iOS module first
      let localReading = await fetchNative();

      // Then try NetInfo (mainly for Android)
      if (!localReading) {
        localReading = await fetchNetInfo();
      }

      // Also check backend feed for external sources
      const feedEntries = await fetchFeed();

      setHistory(prev => {
        let next = [...prev];

        if (feedEntries.length > 0) {
          // Merge feed entries (they replace local when available)
          next = feedEntries;
        }

        if (localReading && feedEntries.length === 0) {
          next = [...prev, localReading];
        }

        if (!localReading && feedEntries.length === 0) {
          next = [...prev, { timestamp: Date.now(), rssi: null, strength: null, source: 'none' }];
        }

        return next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
      });
    };

    tick();
    const id = setInterval(tick, intervalMs);
    return () => { mountedRef.current = false; clearInterval(id); };
  }, [fetchNative, fetchNetInfo, fetchFeed, intervalMs]);

  const pushReading = useCallback((rssi: number, ssid?: string, source = 'manual') => {
    api.postSignalFeed({ rssi, ssid, source }).catch(() => {});
    setHistory(prev => {
      const next = [...prev, { timestamp: Date.now(), rssi, strength: null, source }];
      return next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
    });
    setWifi(prev => ({ ...prev, rssi, ssid: ssid ?? prev.ssid, isReal: true, source }));
  }, []);

  return { wifi, history, pushReading };
}
