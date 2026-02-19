import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../store/doserStore';

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, systemStatus, fetchSettings, updateSettings, restartDevice, setESPIP } = useDoserStore();
  
  const [loading, setLoading] = useState(true);
  const [deviceName, setDeviceName] = useState('');
  const [ledBrightness, setLedBrightness] = useState('14');
  const [powerOnLed, setPowerOnLed] = useState(true);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      await fetchSettings();
    } catch (error) {
      console.error('Error loading settings:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (settings) {
      setDeviceName(settings.device_name);
      setLedBrightness(settings.led_brightness.toString());
      setPowerOnLed(settings.power_on_led);
    }
  }, [settings]);

  const handleSaveSettings = async () => {
    try {
      const brightness = parseInt(ledBrightness);
      if (isNaN(brightness) || brightness < 0 || brightness > 100) {
        Alert.alert('Invalid Input', 'LED brightness must be between 0-100');
        return;
      }

      await updateSettings({
        device_name: deviceName,
        led_brightness: brightness,
        power_on_led: powerOnLed,
      });

      Alert.alert('Success', 'Settings saved successfully');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to save settings');
    }
  };

  const handleRestart = () => {
    Alert.alert(
      'Restart Device',
      'Are you sure you want to restart the doser? Active dosing will be stopped.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restart',
          style: 'destructive',
          onPress: async () => {
            try {
              await restartDevice();
              Alert.alert('Restarting', 'Device is restarting. Please wait 30 seconds.');
              setTimeout(() => router.back(), 2000);
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to restart device');
            }
          },
        },
      ]
    );
  };

  const handleDisconnect = () => {
    Alert.alert(
      'Disconnect',
      'Disconnect from current device?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          onPress: () => {
            setESPIP(null as any);
            router.replace('/');
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>System Settings</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView style={styles.scrollView}>
        {/* System Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>System Information</Text>
          
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Status</Text>
            <View style={styles.statusBadge}>
              <View style={[styles.statusDot, { backgroundColor: systemStatus?.wifi_connected ? '#4CAF50' : '#F44336' }]} />
              <Text style={styles.infoValue}>
                {systemStatus?.wifi_connected ? 'Online' : 'Offline'}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>WiFi Network</Text>
            <Text style={styles.infoValue}>{systemStatus?.wifi_ssid || 'N/A'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>IP Address</Text>
            <Text style={styles.infoValue}>{systemStatus?.ip_address || 'N/A'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Uptime</Text>
            <Text style={styles.infoValue}>
              {systemStatus ? `${Math.floor(systemStatus.uptime / 60000)} minutes` : 'N/A'}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Free Memory</Text>
            <Text style={styles.infoValue}>
              {systemStatus ? `${Math.floor(systemStatus.free_heap / 1024)} KB` : 'N/A'}
            </Text>
          </View>
        </View>

        {/* Device Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Device Settings</Text>
          
          <Text style={styles.label}>Device Name</Text>
          <TextInput
            style={styles.input}
            value={deviceName}
            onChangeText={setDeviceName}
            placeholder="Aquarium Doser"
          />

          <Text style={styles.label}>LED Brightness (%)</Text>
          <TextInput
            style={styles.input}
            value={ledBrightness}
            onChangeText={setLedBrightness}
            placeholder="14"
            keyboardType="number-pad"
          />
          <Text style={styles.hint}>0-100%</Text>

          <View style={styles.switchRow}>
            <View>
              <Text style={styles.switchLabel}>Power LED</Text>
              <Text style={styles.switchHint}>Show power indicator</Text>
            </View>
            <Switch
              value={powerOnLed}
              onValueChange={setPowerOnLed}
              trackColor={{ false: '#CCC', true: '#4CAF50' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <TouchableOpacity style={styles.saveButton} onPress={handleSaveSettings}>
            <Text style={styles.saveButtonText}>Save Settings</Text>
          </TouchableOpacity>
        </View>

        {/* Timezone Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Time & Location</Text>
          
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Timezone</Text>
            <Text style={styles.infoValue}>{settings?.timezone || 'UTC+05:30 (IST)'}</Text>
          </View>
          
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Current Time</Text>
            <Text style={styles.infoValue}>
              {systemStatus ? new Date(systemStatus.time * 1000).toLocaleString() : 'N/A'}
            </Text>
          </View>
        </View>

        {/* LED Status Guide */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>LED Status Indicators</Text>
          
          <View style={styles.ledGuide}>
            <View style={styles.ledRow}>
              <View style={[styles.ledDot, { backgroundColor: '#2196F3' }]} />
              <Text style={styles.ledText}>Blue: WiFi Disconnected</Text>
            </View>
            <View style={styles.ledRow}>
              <View style={[styles.ledDot, { backgroundColor: '#4CAF50' }]} />
              <Text style={styles.ledText}>Green: WiFi Connected, Ready</Text>
            </View>
            <View style={styles.ledRow}>
              <View style={[styles.ledDot, { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CCC' }]} />
              <Text style={styles.ledText}>Blinking White: Pump Running</Text>
            </View>
            <View style={styles.ledRow}>
              <View style={[styles.ledDot, { backgroundColor: '#F44336' }]} />
              <Text style={styles.ledText}>Red: Error / Safety Timeout</Text>
            </View>
          </View>
        </View>

        {/* System Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>System Actions</Text>
          
          <TouchableOpacity style={styles.actionButton} onPress={handleRestart}>
            <Ionicons name="refresh-outline" size={24} color="#2196F3" />
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Restart Device</Text>
              <Text style={styles.actionSubtitle}>Restart the ESP8266 controller</Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color="#CCC" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionButton} onPress={handleDisconnect}>
            <Ionicons name="power-outline" size={24} color="#F44336" />
            <View style={styles.actionText}>
              <Text style={[styles.actionTitle, { color: '#F44336' }]}>Disconnect</Text>
              <Text style={styles.actionSubtitle}>Disconnect from current device</Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color="#CCC" />
          </TouchableOpacity>
        </View>

        {/* Safety Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Safety Limits</Text>
          
          <View style={styles.safetyInfo}>
            <Ionicons name="shield-checkmark" size={24} color="#4CAF50" />
            <View style={styles.safetyText}>
              <Text style={styles.safetyLabel}>Maximum Single Dose</Text>
              <Text style={styles.safetyValue}>10 ml</Text>
            </View>
          </View>

          <View style={styles.safetyInfo}>
            <Ionicons name="shield-checkmark" size={24} color="#4CAF50" />
            <View style={styles.safetyText}>
              <Text style={styles.safetyLabel}>Maximum Daily Dose</Text>
              <Text style={styles.safetyValue}>50 ml per channel</Text>
            </View>
          </View>

          <View style={styles.safetyInfo}>
            <Ionicons name="shield-checkmark" size={24} color="#4CAF50" />
            <View style={styles.safetyText}>
              <Text style={styles.safetyLabel}>Pump Safety Timeout</Text>
              <Text style={styles.safetyValue}>10 seconds</Text>
            </View>
          </View>
        </View>

        {/* App Info */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Aquarium Doser System v1.0</Text>
          <Text style={styles.footerSubtext}>Made with 💙 for healthy aquariums 🐠</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
  },
  scrollView: {
    flex: 1,
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  infoLabel: {
    fontSize: 14,
    color: '#666',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  hint: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 12,
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  switchHint: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  saveButton: {
    backgroundColor: '#2196F3',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  ledGuide: {
    gap: 12,
  },
  ledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ledDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  ledText: {
    fontSize: 14,
    color: '#666',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 12,
  },
  actionText: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  actionSubtitle: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  safetyInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 12,
  },
  safetyText: {
    flex: 1,
  },
  safetyLabel: {
    fontSize: 14,
    color: '#666',
  },
  safetyValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 2,
  },
  footer: {
    alignItems: 'center',
    padding: 32,
  },
  footerText: {
    fontSize: 14,
    color: '#999',
    fontWeight: '600',
  },
  footerSubtext: {
    fontSize: 12,
    color: '#CCC',
    marginTop: 4,
  },
});
