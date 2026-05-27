import { useEffect, useState, useRef, useCallback } from 'react';
import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';
import { Platform } from 'react-native';
import { api } from '@/src/api/client';

const MAX_HISTORY = 60;

// Convert Android strength (0-100) to approximate dBm
function strengthToRSSI(strength: number): number {
  return Math.round((strength / 100) * 45 - 100);
}

export interface WiFiReading {
  timestamp: number;
  rssi: number | null;
  strength: number | null;
  source: string; // 'netinfo' | 'feed' | 'manual' | 'shortcut'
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
  const lastFeedTimestampRef = useRef('');

  // Fetch local NetInfo data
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
        platform: Platform.OS,
        ...(rssi !== null ? { rssi, strength: rawStrength, isReal: true, source: 'netinfo' } : {}),
      }));

      if (rssi !== null) {
        return { timestamp: Date.now(), rssi, strength: rawStrength, source: 'netinfo' };
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  // Poll the backend signal feed for data from external sources
  const fetchFeed = useCallback(async (): Promise<WiFiReading[]> => {
    try {
      const entries: any[] = await api.getSignalFeed(60);
      if (!entries.length) return [];

      const lastTs = entries[entries.length - 1]?.timestamp ?? '';
      if (lastTs === lastFeedTimestampRef.current) return []; // no new data
      lastFeedTimestampRef.current = lastTs;

      // Update wifi state with latest feed entry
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
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const tick = async () => {
      if (!mountedRef.current) return;

      // Try local NetInfo first (Android)
      const local = await fetchNetInfo();

      // Also check the backend feed
      const feedEntries = await fetchFeed();

      setHistory(prev => {
        let next = [...prev];

        // Add feed entries not already in history
        if (feedEntries.length > 0) {
          next = feedEntries; // feed replaces local when available
        }

        // Add local reading if we have one and no feed data
        if (local && feedEntries.length === 0) {
          next = [...prev, local];
        }

        // If no data from either source, add a null entry
        if (!local && feedEntries.length === 0) {
          next = [...prev, { timestamp: Date.now(), rssi: null, strength: null, source: 'none' }];
        }

        return next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
      });
    };

    tick();
    const id = setInterval(tick, intervalMs);
    return () => { mountedRef.current = false; clearInterval(id); };
  }, [fetchNetInfo, fetchFeed, intervalMs]);

  // Manual push: call this to add a reading from URL scheme or manual input
  const pushReading = useCallback((rssi: number, ssid?: string, source = 'manual') => {
    api.postSignalFeed({ rssi, ssid, source }).catch(() => {});
    setHistory(prev => {
      const next = [...prev, { timestamp: Date.now(), rssi, strength: null, source }];
      return next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
    });
    setWifi(prev => ({
      ...prev,
      rssi,
      ssid: ssid ?? prev.ssid,
      isReal: true,
      source,
    }));
  }, []);

  return { wifi, history, pushReading };
}
