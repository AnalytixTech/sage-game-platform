import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SageLabels } from '@sagegames/react-headless';

const button = { minHeight: 48, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' } as const;
const buttonText = { fontSize: 16, fontWeight: '700' } as const;

/**
 * Shown when a game stops working on screen. Plain on purpose: fixed colours and no theme, slots or
 * SDK components, since one of those may be what crashed.
 */
export function CrashView({ labels, onRetry, onClose }: { labels: SageLabels; onRetry: () => void; onClose?: () => void }) {
  return (
    <View
      testID="sage-crash"
      accessibilityRole="alert"
      style={{ margin: 16, padding: 24, borderRadius: 16, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#ffffff', gap: 12 }}
    >
      <Text style={{ color: '#111827', fontSize: 16, lineHeight: 22, textAlign: 'center' }}>{labels.gameCrashed}</Text>
      <Pressable testID="sage-crash-retry" accessibilityRole="button" onPress={onRetry} style={{ ...button, backgroundColor: '#111827' }}>
        <Text style={{ ...buttonText, color: '#ffffff' }}>{labels.tryAgain}</Text>
      </Pressable>
      {onClose && (
        <Pressable testID="sage-crash-close" accessibilityRole="button" onPress={onClose} style={{ ...button, borderWidth: 1, borderColor: '#6b7280' }}>
          <Text style={{ ...buttonText, color: '#111827' }}>{labels.close}</Text>
        </Pressable>
      )}
    </View>
  );
}
