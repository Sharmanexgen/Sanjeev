import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../store/doserStore';

interface WiFiNetwork {
  ssid: string;
  rssi: number;
  encryption: string;
  channel: number;
  quality?: number;
}

export default function WiFiSetupScreen() {
  const router = useRouter();
  const { espIP, configureWiFi, scanWiFiNetworks } = useDoserStore();
  
  const [step, setStep] = useState<'scan' | 'configure'>('scan');
  const [scanning, setScanning] = useState(false);
  const [networks, setNetworks] = useState<WiFiNetwork[]>([]);
  const [selectedNetwork, setSelectedNetwork] = useState<WiFiNetwork | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [manualSSID, setManualSSID] = useState('');

  useEffect(() => {
    scanNetworks();
  }, []);

  const scanNetworks = async () => {
    setScanning(true);
    try {
      const scannedNetworks = await scanWiFiNetworks();
      // Sort by signal strength
      const sorted = scannedNetworks.sort((a: WiFiNetwork, b: WiFiNetwork) => b.rssi - a.rssi);
      setNetworks(sorted);
    } catch (error: any) {
      console.log('Scan error:', error);
      setNetworks([]);
    } finally {
      setScanning(false);
    }
  };

  const getSignalIcon = (rssi: number) => {
    if (rssi >= -50) return 'wifi';
    if (rssi >= -60) return 'wifi';
    if (rssi >= -70) return 'wifi';
    return 'wifi-outline';
  };

  const getSignalColor = (rssi: number) => {
    if (rssi >= -50) return '#4CAF50';
    if (rssi >= -60) return '#8BC34A';
    if (rssi >= -70) return '#FF9800';
    return '#F44336';
  };

  const selectNetwork = (network: WiFiNetwork) => {
    setSelectedNetwork(network);
    setPassword('');
    setStep('configure');
  };

  const handleManualEntry = () => {
    if (!manualSSID.trim()) {
      Alert.alert('Error', 'Please enter WiFi network name');
      return;
    }
    setSelectedNetwork({ ssid: manualSSID, rssi: 0, encryption: 'secured', channel: 0 });
    setPassword('');
    setStep('configure');
  };

  const handleConnect = async () => {
    if (!selectedNetwork) return;

    if (selectedNetwork.encryption !== 'open' && !password.trim()) {
      Alert.alert('Error', 'Please enter the WiFi password');
      return;
    }

    setLoading(true);
    try {
      await configureWiFi(selectedNetwork.ssid, password);
      Alert.alert(
        'Success',
        'WiFi configured! The Doser will restart and connect to your network.\n\nPlease reconnect your phone to your home WiFi and reopen the app.',
        [
          { 
            text: 'OK', 
            onPress: () => {
              // Reset store connection state
              useDoserStore.getState().disconnect();
              router.replace('/');
            }
          }
        ]
      );
    } catch (error: any) {
      Alert.alert('Failed', error.message || 'Could not configure WiFi');
    } finally {
      setLoading(false);
    }
  };

  const renderNetworkItem = ({ item }: { item: WiFiNetwork }) => (
    <TouchableOpacity
      style={styles.networkItem}
      onPress={() => selectNetwork(item)}
    >
      <View style={styles.networkInfo}>
        <Ionicons 
          name={getSignalIcon(item.rssi)} 
          size={24} 
          color={getSignalColor(item.rssi)} 
        />
        <View style={styles.networkText}>
          <Text style={styles.networkName}>{item.ssid}</Text>
          <Text style={styles.networkDetail}>
            {item.encryption === 'open' ? 'Open' : 'Secured'} • Channel {item.channel}
          </Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#999" />
    </TouchableOpacity>
  );

  if (step === 'configure' && selectedNetwork) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setStep('scan')}>
            <Ionicons name="arrow-back" size={28} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Connect to WiFi</Text>
          <View style={{ width: 28 }} />
        </View>

        <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
          {/* Selected Network */}
          <View style={styles.selectedNetwork}>
            <Ionicons name="wifi" size={40} color="#2196F3" />
            <Text style={styles.selectedNetworkName}>{selectedNetwork.ssid}</Text>
          </View>

          {/* Password Input */}
          {selectedNetwork.encryption !== 'open' && (
            <View style={styles.inputSection}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter WiFi password"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity 
                  style={styles.showPasswordButton}
                  onPress={() => setShowPassword(!showPassword)}
                >
                  <Ionicons 
                    name={showPassword ? 'eye-off' : 'eye'} 
                    size={24} 
                    color="#666" 
                  />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Info Box */}
          <View style={styles.infoBox}>
            <Ionicons name="information-circle" size={24} color="#2196F3" />
            <Text style={styles.infoText}>
              After connecting, the Doser will restart. You'll need to reconnect your phone to your home WiFi and search for the device again.
            </Text>
          </View>

          {/* Connect Button */}
          <TouchableOpacity
            style={[styles.connectButton, loading && styles.buttonDisabled]}
            onPress={handleConnect}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.connectButtonText}>Connect</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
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
        <Text style={styles.headerTitle}>WiFi Setup</Text>
        <TouchableOpacity onPress={scanNetworks} disabled={scanning}>
          <Ionicons name="refresh" size={24} color={scanning ? '#CCC' : '#2196F3'} />
        </TouchableOpacity>
      </View>

      {/* Instructions */}
      <View style={styles.instructions}>
        <Text style={styles.instructionsText}>
          Select your home WiFi network to connect the Doser
        </Text>
      </View>

      {/* Network List */}
      {scanning ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>Scanning for networks...</Text>
        </View>
      ) : networks.length > 0 ? (
        <FlatList
          data={networks}
          renderItem={renderNetworkItem}
          keyExtractor={(item, index) => `${item.ssid}-${index}`}
          style={styles.networkList}
          contentContainerStyle={styles.networkListContent}
        />
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="wifi-outline" size={64} color="#CCC" />
          <Text style={styles.emptyText}>No networks found</Text>
          <TouchableOpacity style={styles.retryButton} onPress={scanNetworks}>
            <Text style={styles.retryButtonText}>Scan Again</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Manual Entry */}
      <View style={styles.manualEntry}>
        <Text style={styles.manualLabel}>Or enter network name manually:</Text>
        <View style={styles.manualInputRow}>
          <TextInput
            style={styles.manualInput}
            value={manualSSID}
            onChangeText={setManualSSID}
            placeholder="WiFi network name"
            autoCapitalize="none"
          />
          <TouchableOpacity 
            style={styles.manualButton}
            onPress={handleManualEntry}
          >
            <Text style={styles.manualButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  instructions: {
    padding: 16,
    backgroundColor: '#E3F2FD',
  },
  instructionsText: {
    fontSize: 14,
    color: '#1976D2',
    textAlign: 'center',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  networkList: {
    flex: 1,
  },
  networkListContent: {
    padding: 16,
  },
  networkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  networkInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  networkText: {
    marginLeft: 12,
    flex: 1,
  },
  networkName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  networkDetail: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  retryButton: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: '#2196F3',
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  manualEntry: {
    padding: 16,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  manualLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  manualInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  manualButton: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 20,
    borderRadius: 8,
    justifyContent: 'center',
  },
  manualButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  selectedNetwork: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#FFF',
    borderRadius: 12,
    marginBottom: 24,
  },
  selectedNetworkName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
    marginTop: 12,
  },
  inputSection: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  passwordContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 12,
    overflow: 'hidden',
  },
  passwordInput: {
    flex: 1,
    padding: 16,
    fontSize: 16,
  },
  showPasswordButton: {
    padding: 16,
    justifyContent: 'center',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#1976D2',
    lineHeight: 20,
  },
  connectButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  connectButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
});
