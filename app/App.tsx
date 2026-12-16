/**
 * One screen that exercises each telemetry path: the session ID shared with
 * the native agent, a plain JS span, and a traced call to the sample API that
 * continues into its database query.
 */
import { useState } from 'react';
import { Pressable, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import NativeOtelSession from './src/specs/NativeOtelSession';
import { apiUrl, telemetry, telemetryConfig, tracedFetch } from './src/telemetry';

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

export default function App() {
  const [result, setResult] = useState('');
  const sessionId = NativeOtelSession?.getSessionId() ?? 'none (native agent not running)';

  const sendSpan = () => {
    telemetry.trackAction('demo.test_span', async () => setResult('Span recorded'));
  };

  const loadItems = () => {
    telemetry
      .trackAction('demo.load_items', async (ctx) => {
        // The Context is passed explicitly: React Native loses it across await.
        const res = await tracedFetch(`${apiUrl}/api/items`, { parentContext: ctx, urlTemplate: '/api/items' });
        const items: unknown[] = res.ok ? await res.json() : [];
        setResult(`API answered ${res.status} with ${items.length} items`);
      })
      .catch((e: Error) => setResult(`API call failed: ${e.message}`));
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.screen}>
        <Text style={styles.title}>React Native + OpenTelemetry</Text>
        <Text style={styles.label}>Telemetry</Text>
        <Text style={styles.value}>{telemetryConfig.enabled ? telemetryConfig.serviceName : 'off (no endpoint)'}</Text>
        <Text style={styles.label}>Session ID</Text>
        <Text style={styles.value} selectable>
          {sessionId}
        </Text>
        <Button title="Send test span" onPress={sendSpan} />
        <Button title="Load items from the API" onPress={loadItems} />
        <Button title="Flush telemetry" onPress={() => telemetry.flush()} />
        <Text style={styles.value}>{result}</Text>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff', padding: 24, gap: 12 },
  title: { color: '#111827', fontSize: 22, fontWeight: '600' },
  label: { color: '#6b7280', fontSize: 13 },
  value: { color: '#111827', fontSize: 15 },
  button: { backgroundColor: '#1f2937', borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontSize: 15, fontWeight: '500' },
});
