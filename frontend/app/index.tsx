import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../store/doserStore';
import { ChannelCard } from '../components/ChannelCard';

export default function HomeScreen() {
  const router = useRouter();
  const {
    espIP,
    isConnected,
    isDemoMode,
    channels,
    systemStatus,
    connectionError,
    fetchChannels,
    fetchSystemStatus,
    manualDose,
    searchForDevice,
    connectToIP,
    enableDemoMode,
    emergencyStop,
  } = useDoserStore();
  
  const [refreshing, setRefreshing] = useState(false);
  const [doseModalVisible, setDoseModalVisible] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<number | null>(null);
  const [doseVolume, setDoseVolume] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [manualIPModal, setManualIPModal] = useState(false);
  const [manualIP, setManualIP] = useState('');
  const [connectingIP, setConnectingIP] = useState(false);

  useEffect(() => {
    if (isConnected) {
      loadData();
      
      // Check if in AP mode and show WiFi setup
      if (espIP === '192.168.4.1' && !isDemoMode) {
        setTimeout(() => {
          Alert.alert(
            'WiFi Setup Required',
            'Doser is in setup mode. Configure WiFi to connect it to your network.',
            [
              { text: 'Later', style: 'cancel' },
              { text: 'Configure Now', onPress: () => router.push('/wifi-setup') }
            ]
          );
        }, 1000);
      }
      
      // Auto-refresh every 5 seconds
      const interval = setInterval(() => {
        if (!isDemoMode) {
          fetchChannels().catch(() => {});
          fetchSystemStatus().catch(() => {});
        }
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isConnected, espIP, isDemoMode]);

  const loadData = async () => {
    try {
      await Promise.all([
        fetchChannels(),
        fetchSystemStatus(),
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleSearch = async () => {
    setIsSearching(true);
    try {
      await searchForDevice();
      Alert.alert('Success', 'Device found and connected!');
    } catch (error: any) {
      Alert.alert(
        'Device Not Found',
        'Could not find the Doser automatically.\n\nMake sure:\n• Your phone is on the same WiFi as the Doser\n• The Doser LED is GREEN (connected)\n\nYou can also enter the IP address manually.',
        [
          { text: 'Enter IP Manually', onPress: () => setManualIPModal(true) },
          { text: 'Try Demo Mode', onPress: handleDemoMode },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleManualIP = async () => {
    if (!manualIP.trim()) {
      Alert.alert('Error', 'Please enter a valid IP address');
      return;
    }
    
    setConnectingIP(true);
    try {
      const success = await connectToIP(manualIP.trim());
      if (success) {
        setManualIPModal(false);
        setManualIP('');
        Alert.alert('Success', 'Connected to Doser!');
      } else {
        Alert.alert('Connection Failed', `Could not connect to ${manualIP}.\n\nMake sure the IP is correct and the Doser is powered on.`);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to connect. Please check the IP address.');
    } finally {
      setConnectingIP(false);
    }
  };

  const handleDemoMode = () => {
    enableDemoMode();
    Alert.alert(
      'Demo Mode Active',
      'You can now explore all app features with simulated data.\n\nTo connect to a real device, go to Settings and disconnect.',
      [{ text: 'OK' }]
    );
  };

  const handleManualDose = (channelId: number) => {
    setSelectedChannel(channelId);
    setDoseVolume('');
    setDoseModalVisible(true);
  };

  const confirmManualDose = async () => {
    if (selectedChannel === null) return;
    
    const volume = parseFloat(doseVolume);
    if (isNaN(volume) || volume <= 0 || volume > 10) {
      Alert.alert('Invalid Volume', 'Please enter a volume between 0.1 and 10 ml');
      return;
    }

    Alert.alert(
      'Confirm Dosing',
      `Are you sure you want to dose ${volume}ml from ${channels[selectedChannel]?.name}?\n\nThis will dispense liquid into your aquarium.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Dose Now',
          style: 'destructive',
          onPress: async () => {
            try {
              await manualDose(selectedChannel, volume);
              setDoseModalVisible(false);
              Alert.alert('Success', `Dosing ${volume}ml started`);
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to start dosing');
            }
          },
        },
      ]
    );
  };

  const handleEmergencyStop = () => {
    Alert.alert(
      'Emergency Stop',
      'This will immediately stop ALL pumps. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'STOP ALL',
          style: 'destructive',
          onPress: async () => {
            try {
              await emergencyStop();
              Alert.alert('Stopped', 'All pumps have been stopped');
            } catch (error) {
              Alert.alert('Error', 'Failed to stop pumps');
            }
          },
        },
      ]
    );
  };

  const handleManageChannel = (channelId: number) => {
    router.push(`/channel/${channelId}`);
  };

  // Not connected screen
  if (!isConnected) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.setupContainer}>
          <View style={styles.logoContainer}>
            <Ionicons name="water" size={80} color="#2196F3" />
          </View>
          <Text style={styles.setupTitle}>Aquarium Doser</Text>
          <Text style={styles.setupSubtitle}>Premium Fertilizer Dosing System</Text>
          
          <View style={styles.instructionsBox}>
            <Text style={styles.instructionsTitle}>How to Connect:</Text>
            <Text style={styles.instructionsText}>
              <Text style={styles.bold}>If LED is BLUE (Setup Mode):</Text>
            </Text>
            <Text style={styles.instructionsText}>1. Connect phone to "AquaDoser_Setup" WiFi</Text>
            <Text style={styles.instructionsText}>   Password: doser123</Text>
            <Text style={styles.instructionsText}>2. Tap "Search for Device" below</Text>
            <Text style={styles.instructionsText}></Text>
            <Text style={styles.instructionsText}>
              <Text style={styles.bold}>If LED is GREEN (Connected):</Text>
            </Text>
            <Text style={styles.instructionsText}>1. Connect phone to same WiFi as Doser</Text>
            <Text style={styles.instructionsText}>2. Tap "Search for Device" or enter IP manually</Text>
          </View>

          {connectionError && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={20} color="#D32F2F" />
              <Text style={styles.errorText}>{connectionError}</Text>
            </View>
          )}

          <TouchableOpacity 
            style={styles.searchButton}
            onPress={handleSearch}
            disabled={isSearching}
          >
            {isSearching ? (
              <>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.searchButtonText}>Searching...</Text>
              </>
            ) : (
              <>
                <Ionicons name="search" size={24} color="#FFFFFF" />
                <Text style={styles.searchButtonText}>Search for Device</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.manualButton}
            onPress={() => setManualIPModal(true)}
          >
            <Ionicons name="keypad-outline" size={20} color="#2196F3" />
            <Text style={styles.manualButtonText}>Enter IP Manually</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity 
            style={styles.demoButton}
            onPress={handleDemoMode}
          >
            <Ionicons name="play-circle-outline" size={20} color="#FF9800" />
            <Text style={styles.demoButtonText}>Try Demo Mode</Text>
          </TouchableOpacity>
          <Text style={styles.demoHint}>Explore the app with simulated data</Text>
        </ScrollView>

        {/* Manual IP Modal */}
        <Modal
          visible={manualIPModal}
          transparent
          animationType="slide"
          onRequestClose={() => setManualIPModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Enter Device IP</Text>
              <Text style={styles.modalSubtitle}>
                Find the IP in your router's connected devices list, or check the serial monitor when the Doser boots.
              </Text>
              
              <TextInput
                style={styles.input}
                value={manualIP}
                onChangeText={setManualIP}
                placeholder="192.168.1.100"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
              />
              
              <View style={styles.ipHints}>
                <Text style={styles.ipHintTitle}>Common IPs:</Text>
                <TouchableOpacity onPress={() => setManualIP('192.168.4.1')}>
                  <Text style={styles.ipHintLink}>192.168.4.1 (AP Mode)</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setManualIP('doser.local')}>
                  <Text style={styles.ipHintLink}>doser.local (mDNS)</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity 
                  style={[styles.modalButton, styles.cancelButton]}
                  onPress={() => setManualIPModal(false)}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.modalButton, styles.confirmButton]}
                  onPress={handleManualIP}
                  disabled={connectingIP}
                >
                  {connectingIP ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.confirmButtonText}>Connect</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // Connected screen
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>
            {isDemoMode ? 'Demo Mode' : 'Doser Summary'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isDemoMode 
              ? '⚡ Simulated Data' 
              : systemStatus?.wifi_connected 
                ? `✓ ${systemStatus.ip_address}` 
                : '⚠️ Offline'}
          </Text>
        </View>
        <View style={styles.headerButtons}>
          {espIP === '192.168.4.1' && !isDemoMode && (
            <TouchableOpacity 
              style={styles.wifiSetupHeaderButton}
              onPress={() => router.push('/wifi-setup')}
            >
              <Ionicons name="wifi" size={24} color="#FF9800" />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => router.push('/settings')}>
            <Ionicons name="settings-outline" size={28} color="#333" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Demo Mode Banner */}
      {isDemoMode && (
        <View style={styles.demoBanner}>
          <Ionicons name="information-circle" size={20} color="#FF9800" />
          <Text style={styles.demoBannerText}>
            Demo mode - Go to Settings to connect to real device
          </Text>
        </View>
      )}

      {/* Channels List */}
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* AP Mode Warning */}
        {espIP === '192.168.4.1' && !isDemoMode && (
          <TouchableOpacity 
            style={styles.apModeWarning}
            onPress={() => router.push('/wifi-setup')}
          >
            <Ionicons name="warning" size={32} color="#FF9800" />
            <View style={styles.apModeText}>
              <Text style={styles.apModeTitle}>Setup Mode Active</Text>
              <Text style={styles.apModeSubtitle}>Tap to configure WiFi and connect to your network</Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color="#FF9800" />
          </TouchableOpacity>
        )}

        {/* Emergency Stop Button */}
        {channels.some(ch => ch.is_dosing) && (
          <TouchableOpacity 
            style={styles.emergencyButton}
            onPress={handleEmergencyStop}
          >
            <Ionicons name="stop-circle" size={24} color="#FFF" />
            <Text style={styles.emergencyButtonText}>EMERGENCY STOP</Text>
          </TouchableOpacity>
        )}

        {channels.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="water-outline" size={64} color="#CCC" />
            <Text style={styles.emptyText}>Loading channels...</Text>
          </View>
        ) : (
          channels.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              onManualDose={() => handleManualDose(channel.id)}
              onManage={() => handleManageChannel(channel.id)}
            />
          ))
        )}

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <TouchableOpacity 
            style={styles.quickActionButton}
            onPress={() => router.push('/history')}
          >
            <Ionicons name="time-outline" size={24} color="#2196F3" />
            <Text style={styles.quickActionText}>History</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.quickActionButton}
            onPress={() => router.push('/settings')}
          >
            <Ionicons name="cog-outline" size={24} color="#2196F3" />
            <Text style={styles.quickActionText}>Settings</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Manual Dose Modal */}
      <Modal
        visible={doseModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setDoseModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Manual Dose</Text>
            <Text style={styles.modalSubtitle}>
              {selectedChannel !== null && channels[selectedChannel]?.name}
            </Text>
            
            <Text style={styles.inputLabel}>Volume (ml)</Text>
            <TextInput
              style={styles.input}
              value={doseVolume}
              onChangeText={setDoseVolume}
              placeholder="0.0"
              keyboardType="decimal-pad"
            />
            <Text style={styles.inputHint}>Maximum: 10ml per dose</Text>

            <View style={styles.quickVolumes}>
              {[0.5, 1, 2, 5].map(vol => (
                <TouchableOpacity 
                  key={vol}
                  style={styles.quickVolumeButton}
                  onPress={() => setDoseVolume(vol.toString())}
                >
                  <Text style={styles.quickVolumeText}>{vol}ml</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setDoseModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalButton, styles.doseConfirmButton]}
                onPress={confirmManualDose}
              >
                <Text style={styles.confirmButtonText}>Dose Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  setupContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  setupTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#333',
  },
  setupSubtitle: {
    fontSize: 16,
    color: '#666',
    marginTop: 8,
  },
  instructionsBox: {
    backgroundColor: '#E3F2FD',
    padding: 20,
    borderRadius: 12,
    marginTop: 24,
    width: '100%',
  },
  instructionsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1976D2',
    marginBottom: 12,
  },
  instructionsText: {
    fontSize: 14,
    color: '#555',
    marginVertical: 2,
    lineHeight: 20,
  },
  bold: {
    fontWeight: '700',
    color: '#333',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginTop: 16,
    width: '100%',
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#D32F2F',
  },
  searchButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    marginTop: 24,
    width: '100%',
    gap: 12,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  manualButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 12,
    gap: 8,
  },
  manualButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#DDD',
  },
  dividerText: {
    paddingHorizontal: 16,
    color: '#999',
    fontSize: 14,
  },
  demoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FF9800',
    gap: 8,
  },
  demoButtonText: {
    color: '#E65100',
    fontSize: 16,
    fontWeight: '600',
  },
  demoHint: {
    fontSize: 12,
    color: '#999',
    marginTop: 8,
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
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  wifiSetupHeaderButton: {
    padding: 4,
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF3E0',
    padding: 10,
    gap: 8,
  },
  demoBannerText: {
    fontSize: 13,
    color: '#E65100',
  },
  apModeWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FF9800',
    gap: 12,
  },
  apModeText: {
    flex: 1,
  },
  apModeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#E65100',
    marginBottom: 4,
  },
  apModeSubtitle: {
    fontSize: 13,
    color: '#E65100',
    lineHeight: 18,
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D32F2F',
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  emergencyButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    padding: 16,
    gap: 16,
  },
  quickActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2196F3',
    gap: 8,
  },
  quickActionText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#333',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  inputHint: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  ipHints: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  ipHintTitle: {
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
  },
  ipHintLink: {
    fontSize: 14,
    color: '#2196F3',
    paddingVertical: 4,
  },
  quickVolumes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 20,
    gap: 8,
  },
  quickVolumeButton: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
    alignItems: 'center',
  },
  quickVolumeText: {
    color: '#1976D2',
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#F5F5F5',
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    backgroundColor: '#2196F3',
  },
  doseConfirmButton: {
    backgroundColor: '#4CAF50',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
