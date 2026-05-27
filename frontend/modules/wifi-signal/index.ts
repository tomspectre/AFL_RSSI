// JS wrapper for the native WifiSignal module.
// This module uses NEHotspotNetwork on iOS to read real WiFi signal strength.
// Requires: development build (not Expo Go) + com.apple.developer.networking.wifi-info entitlement.

import { Platform } from 'react-native';

export interface NativeWifiInfo {
  ssid: string;
  bssid: string;
  signalStrength: number; // 0.0 to 1.0
  rssi: number;           // approximate dBm
  isSecure: boolean;
  available: boolean;
  error?: string;
}

let _module: any = null;
let _loadAttempted = false;

function getModule(): any {
  if (_loadAttempted) return _module;
  _loadAttempted = true;
  if (Platform.OS !== 'ios') return null;
  try {
    // Dynamic require — only works in dev builds with the native module compiled in
    const { requireNativeModule } = require('expo-modules-core');
    _module = requireNativeModule('WifiSignal');
  } catch {
    _module = null;
  }
  return _module;
}

/**
 * Fetch current WiFi info from the native iOS module.
 * Returns null if the module is not available (Expo Go, Android, web).
 */
export async function getWifiInfo(): Promise<NativeWifiInfo | null> {
  const mod = getModule();
  if (!mod) return null;
  try {
    const result = await mod.getWifiInfo();
    if (!result || !result.available) return null;
    return result as NativeWifiInfo;
  } catch {
    return null;
  }
}

/**
 * Check if the native WiFi module is available.
 */
export function isNativeWifiAvailable(): boolean {
  return getModule() !== null;
}
