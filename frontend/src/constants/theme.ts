export const COLORS = {
  background: '#FFFFFF',
  surface: '#F9FAFB',
  surfaceElevated: '#F3F4F6',
  primary: '#000000',
  textMain: '#111827',
  textMuted: '#6B7280',
  textLight: '#9CA3AF',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',
  signalStrong: '#10B981',
  signalMedium: '#F59E0B',
  signalWeak: '#EF4444',
  white: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.5)',
};

export const getSignalColor = (rssi: number): string => {
  if (rssi >= -60) return COLORS.signalStrong;
  if (rssi >= -80) return COLORS.signalMedium;
  return COLORS.signalWeak;
};

export const getSignalQuality = (rssi: number): string => {
  if (rssi >= -50) return 'Excellent';
  if (rssi >= -60) return 'Good';
  if (rssi >= -70) return 'Fair';
  if (rssi >= -80) return 'Weak';
  return 'Very Weak';
};
