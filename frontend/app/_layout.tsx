import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="history" />
      <Stack.Screen name="wifi-setup" />
      <Stack.Screen name="channel/[id]" />
      <Stack.Screen name="calibrate/[id]" />
    </Stack>
  );
}
