# WiFi RSSI Signal Mapper - PRD

## Overview
A mobile app for WiFi signal mapping. Technicians walk through buildings, measuring signal strength in different rooms to detect weak spots. Supports floor plan upload, tap-to-place signal readings, heat maps, and PDF export.

## Architecture
- **Backend**: FastAPI + MongoDB (port 8001)
- **Frontend**: Expo Router (SDK 54) with tab navigation
- **Native Module**: Custom `WifiSignalModule` (Swift) reads real iOS WiFi signal via `NEHotspotNetwork.fetchCurrent()`
- **Signal Data Sources** (priority order):
  1. **iOS native module** — `NEHotspotNetwork.signalStrength` (0.0-1.0 → dBm). Requires development build + `com.apple.developer.networking.wifi-info` entitlement + location permission
  2. **Android NetInfo** — `@react-native-community/netinfo` `details.strength` (0-100 → dBm). Works in Expo Go
  3. **Backend signal feed** — `POST /api/signal-feed` accepts data from external sources (scripts, routers, Shortcuts)
  4. **Deep links** — `frontend://wifi?rssi=-65&ssid=...` for Shortcut integration

## Data Flow
1. Signal data arrives from NetInfo (Android), signal feed API, or deep links
2. Chart polls backend feed + local NetInfo every 1s
3. User taps floor plan → tag modal → reading saved to project
4. Readings displayed as color-coded pins on floor plan
5. Heat map overlay toggleable
6. PDF export with annotated floor plan

## API Endpoints
- `POST /api/projects` - Create project
- `GET /api/projects` - List projects
- `GET /api/projects/{id}` - Get project detail (includes floor_plan_base64)
- `PUT /api/projects/{id}/floor-plan` - Upload floor plan
- `DELETE /api/projects/{id}` - Delete project + readings
- `POST /api/projects/{id}/readings` - Add reading
- `GET /api/projects/{id}/readings` - List readings
- `DELETE /api/readings/{id}` - Delete reading
- `GET /api/projects/{id}/stats` - Get statistics
- `GET /api/projects/{id}/export` - Export PDF (returns base64)
- `POST /api/signal-feed` - Push signal reading from external source
- `GET /api/signal-feed` - Get latest signal readings

## Frontend Screens
- **Scanner** (tabs/index): Floor plan canvas, RSSI gauge, real-time chart, tag modal
- **Readings** (tabs/readings): Reading list with stats summary
- **Projects** (tabs/projects): Project CRUD, floor plan upload, PDF export

## Key Libraries
- `@react-native-community/netinfo` - WiFi signal (Android)
- `react-native-svg` - SVG chart rendering
- `expo-image-picker` - Floor plan upload
- `expo-file-system` + `expo-sharing` - PDF export
- `expo-linking` - Deep link handling
- `react-native-gifted-charts` - Charting support
