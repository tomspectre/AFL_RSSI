import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import * as Linking from "expo-linking";
import { useIconFonts } from "@/src/hooks/use-icon-fonts";
import { api } from "@/src/api/client";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useIconFonts();

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  // Handle deep links: frontend://wifi?rssi=-65&ssid=MyNetwork
  useEffect(() => {
    const handleURL = async (event: { url: string }) => {
      try {
        const parsed = Linking.parse(event.url);
        if (parsed.queryParams?.rssi) {
          const rssi = parseInt(String(parsed.queryParams.rssi), 10);
          if (!isNaN(rssi)) {
            await api.postSignalFeed({
              rssi,
              ssid: parsed.queryParams.ssid ? String(parsed.queryParams.ssid) : undefined,
              source: 'shortcut',
            });
          }
        }
      } catch {
        // Silently ignore malformed URLs
      }
    };

    // Handle URLs when app is already open
    const subscription = Linking.addEventListener('url', handleURL);

    // Handle initial URL (app opened via link)
    Linking.getInitialURL().then((url) => {
      if (url) handleURL({ url });
    });

    return () => subscription.remove();
  }, []);

  if (!loaded && !error) return null;

  return <Stack screenOptions={{ headerShown: false }} />;
}
