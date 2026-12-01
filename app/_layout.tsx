import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import 'react-native-reanimated';

import { initializeDatabase } from '@/src/db/client';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    initializeDatabase()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Unable to initialize the local database.');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (ready || error) void SplashScreen.hideAsync();
  }, [ready, error]);

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Database setup failed</Text>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#315C96" />
        <Text style={styles.loadingText}>Preparing your app…</Text>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerBackTitle: 'Back', headerTintColor: '#315C96' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="entry/[id]" options={{ title: 'Entry' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 28,
    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    color: '#667085',
    fontSize: 15,
  },
  errorTitle: {
    color: '#9B2C2C',
    fontSize: 20,
    fontWeight: '700',
  },
  errorText: {
    color: '#4C5149',
    textAlign: 'center',
  },
});
