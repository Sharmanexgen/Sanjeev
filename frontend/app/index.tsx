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
    channels,
    systemStatus,
    fetchChannels,
    fetchSystemStatus,
    manualDose,
    searchForDevice,
  } = useDoserStore();
  
  const [refreshing, setRefreshing] = useState(false);
  const [doseModalVisible, setDoseModalVisible] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<number | null>(null);
  const [doseVolume, setDoseVolume] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [manualIPModal, setManualIPModal] = useState(false);
  const [manualIP, setManualIP] = useState('');

  useEffect(() => {
    if (isConnected) {
      loadData();
      
      // Check if in AP mode and show WiFi setup
      if (espIP === '192.168.4.1') {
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
        fetchChannels().catch(() => {});
        fetchSystemStatus().catch(() => {});
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isConnected, espIP]);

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
        error.message || 'Could not find device automatically.',
        [
          { text: 'Try Again', onPress: handleSearch },
          { text: 'Manual IP', onPress: () => setManualIPModal(true) },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleManualIP = () => {
    if (!manualIP) {
      Alert.alert('Error', 'Please enter a valid IP address');
      return;
    }
    useDoserStore.getState().setESPIP(manualIP);
    setManualIPModal(false);
    setManualIP('');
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
      `Are you sure you want to dose ${volume}ml?\n\nThis will dispense fertilizer into your aquarium.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Dose',
          onPress: async () => {
            try {
              await manualDose(selectedChannel, volume);
              setDoseModalVisible(false);
              Alert.alert('Success', 'Manual dosing started');
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to start dosing');
            }
          },
        },
      ]
    );
  };

  const handleManageChannel = (channelId: number) => {
    router.push(`/channel/${channelId}`);
  };

  if (!isConnected) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <View style={styles.setupContainer}>
          <Ionicons name="water-outline" size={80} color="#2196F3" />
          <Text style={styles.setupTitle}>Aquarium Doser</Text>
          <Text style={styles.setupSubtitle}>Premium Fertilizer Dosing System</Text>
          
          <View style={styles.instructionsBox}>
            <Text style={styles.instructionsTitle}>First Time Setup:</Text>
            <Text style={styles.instructionsText}>1. Connect Doser to power</Text>
            <Text style={styles.instructionsText}>2. Connect phone to "AquaDoser_Setup" WiFi</Text>
            <Text style={styles.instructionsText}>   Password: doser123</Text>
            <Text style={styles.instructionsText}>3. Tap "Search for Device" below</Text>
            <Text style={styles.instructionsText}>4. Or tap "Enter IP Manually" → 192.168.4.1</Text>
          </View>

          <TouchableOpacity 
            style={styles.searchButton}
            onPress={handleSearch}
            disabled={isSearching}
          >
            {isSearching ? (
              <ActivityIndicator color="#FFFFFF" />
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
            <Text style={styles.manualButtonText}>Enter IP Manually</Text>
          </TouchableOpacity>
        </View>

        {/* Manual IP Modal */}
        <Modal
          visible={manualIPModal}
          transparent
          animationType="slide"
          onRequestClose={() => setManualIPModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Enter Device IP Address</Text>
              <Text style={styles.modalSubtitle}>Example: 192.168.1.100 or doser.local</Text>
              
              <TextInput
                style={styles.input}
                value={manualIP}
                onChangeText={setManualIP}
                placeholder="192.168.1.100"
                keyboardType="url"
                autoCapitalize="none"
              />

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
                >
                  <Text style={styles.confirmButtonText}>Connect</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Doser Summary</Text>
          <Text style={styles.headerSubtitle}>
            {systemStatus?.wifi_connected ? `✓ Connected to ${systemStatus.wifi_ssid}` : '⚠️ Offline'}
          </Text>
        </View>
        <View style={styles.headerButtons}>
          {espIP === '192.168.4.1' && (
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

      {/* Channels List */}
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* AP Mode Warning */}
        {espIP === '192.168.4.1' && (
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

        {channels.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="water-outline" size={64} color="#CCC" />
            <Text style={styles.emptyText}>No channels configured</Text>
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

        {/* History Button */}
        <TouchableOpacity 
          style={styles.historyButton}
          onPress={() => router.push('/history')}
        >
          <Ionicons name="time-outline" size={24} color="#2196F3" />
          <Text style={styles.historyButtonText}>View Dosing History</Text>
        </TouchableOpacity>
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

            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setDoseModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalButton, styles.confirmButton]}
                onPress={confirmManualDose}
              >
                <Text style={styles.confirmButtonText}>Dose</Text>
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  setupTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#333',
    marginTop: 24,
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
    marginTop: 32,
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
    color: '#666',
    marginVertical: 4,
  },
  searchButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    marginTop: 32,
    width: '100%',
    gap: 12,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  manualButton: {
    marginTop: 16,
    paddingVertical: 12,
  },
  manualButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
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
  historyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2196F3',
    gap: 8,
  },
  historyButtonText: {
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
    width: '85%',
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
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  inputHint: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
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
    backgroundColor: '#4CAF50',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
