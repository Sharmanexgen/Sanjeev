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

  useEffect(() => {
    scanNetworks();
  }, []);

  const scanNetworks = async () => {
    setScanning(true);
    try {
      const scannedNetworks = await scanWiFiNetworks();
      setNetworks(scannedNetworks);
    } catch (error: any) {
      Alert.alert('Scan Failed', 'Could not scan WiFi networks. You can still enter manually.');
      setNetworks([]);
    } finally {
      setScanning(false);
    }
  };

  const selectNetwork = (network: WiFiNetwork) => {
    setSelectedNetwork(network);
    setStep('configure');
  };

  const handleConfigure = async () => {
    if (!selectedNetwork?.ssid) {
      Alert.alert('Error', 'Please select a WiFi network');
      return;
    }

    if (!password.trim() && selectedNetwork.encryption !== 'open') {
      Alert.alert('Error', 'Please enter WiFi password');
      return;
    }

    Alert.alert(
      'Configure WiFi',
      `Connect doser to:\n${selectedNetwork.ssid}\n\nDoser will restart and connect to your WiFi. This takes about 30 seconds.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Configure',
          onPress: async () => {
            setLoading(true);
            try {
              await configureWiFi(selectedNetwork.ssid, password);
              
              Alert.alert(
                'WiFi Configured! ✓',
                'Doser is restarting...\n\nNext steps:\n1. Wait 30 seconds\n2. LED will turn GREEN\n3. Connect phone to your home WiFi\n4. App will auto-reconnect\n\nPress OK to continue...',
                [
                  {
                    text: 'OK',
                    onPress: () => {
                      // Reset and go back
                      useDoserStore.getState().setESPIP(null as any);
                      router.replace('/');
                    }
                  }
                ]
              );
            } catch (error: any) {
              setLoading(false);
              Alert.alert('Error', error.message || 'Failed to configure WiFi');
            }
          },
        },
      ]
    );
  };

  const getSignalStrength = (rssi: number) => {
    if (rssi > -50) return { icon: 'wifi', color: '#4CAF50' };
    if (rssi > -60) return { icon: 'wifi', color: '#8BC34A' };
    if (rssi > -70) return { icon: 'wifi', color: '#FF9800' };
    return { icon: 'wifi', color: '#F44336' };
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>WiFi Setup</Text>
        <View style={{ width: 28 }} />
      </View>

      {step === 'scan' ? (
        <ScrollView style={styles.content}>
          <View style={styles.infoBox}>
            <Ionicons name="wifi" size={48} color="#2196F3" />
            <Text style={styles.infoTitle}>Select Your WiFi Network</Text>
            <Text style={styles.infoText}>
              Choose your home WiFi to connect the doser
            </Text>
          </View>

          {scanning ? (
            <View style={styles.scanningBox}>
              <ActivityIndicator size="large" color="#2196F3" />
              <Text style={styles.scanningText}>Scanning for networks...</Text>
            </View>
          ) : (
            <>
              <FlatList
                data={networks}
                scrollEnabled={false}
                keyExtractor={(item, index) => `${item.ssid}-${index}`}
                renderItem={({ item }) => {
                  const signal = getSignalStrength(item.rssi);
                  return (
                    <TouchableOpacity
                      style={styles.networkItem}
                      onPress={() => selectNetwork(item)}
                    >
                      <Ionicons name={signal.icon} size={24} color={signal.color} />
                      <View style={styles.networkInfo}>
                        <Text style={styles.networkSSID}>{item.ssid}</Text>
                        <Text style={styles.networkDetails}>
                          {item.encryption === 'open' ? 'Open Network' : 'Secured'} • Signal: {item.rssi} dBm
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={24} color="#CCC" />
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <View style={styles.emptyState}>
                    <Ionicons name="sad-outline" size={48} color="#CCC" />
                    <Text style={styles.emptyText}>No networks found</Text>
                  </View>
                }
              />

              <TouchableOpacity style={styles.rescanButton} onPress={scanNetworks}>
                <Ionicons name="refresh" size={20} color="#2196F3" />
                <Text style={styles.rescanText}>Rescan Networks</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      ) : (
        <ScrollView style={styles.content}>
          <View style={styles.infoBox}>
            <Ionicons name="key" size={48} color="#4CAF50" />
            <Text style={styles.infoTitle}>Enter Password</Text>
            <Text style={styles.infoText}>
              Network: {selectedNetwork?.ssid}
            </Text>
          </View>

          <View style={styles.form}>
            {selectedNetwork?.encryption !== 'open' ? (
              <>
                <Text style={styles.label}>WiFi Password</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter password"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoFocus
                  />
                  <TouchableOpacity 
                    style={styles.eyeButton}
                    onPress={() => setShowPassword(!showPassword)}
                  >
                    <Ionicons 
                      name={showPassword ? "eye-off" : "eye"} 
                      size={24} 
                      color="#666" 
                    />
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.openNetworkBox}>
                <Ionicons name="warning" size={24} color="#FF9800" />
                <Text style={styles.openNetworkText}>
                  This is an open network. No password required.
                </Text>
              </View>
            )}

            <TouchableOpacity 
              style={[styles.connectButton, loading && styles.disabledButton]}
              onPress={handleConfigure}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={24} color="#FFFFFF" />
                  <Text style={styles.buttonText}>Connect to Network</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => {
                setStep('scan');
                setSelectedNetwork(null);
                setPassword('');
              }}
            >
              <Text style={styles.backButtonText}>Choose Different Network</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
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
  content: {
    flex: 1,
  },
  infoBox: {
    backgroundColor: '#E3F2FD',
    padding: 24,
    margin: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  infoTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1976D2',
    marginTop: 16,
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  scanningBox: {
    padding: 40,
    alignItems: 'center',
  },
  scanningText: {
    fontSize: 16,
    color: '#666',
    marginTop: 16,
  },
  networkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginVertical: 4,
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  networkInfo: {
    flex: 1,
  },
  networkSSID: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  networkDetails: {
    fontSize: 12,
    color: '#999',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  rescanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginVertical: 16,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2196F3',
    gap: 8,
  },
  rescanText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2196F3',
  },
  form: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 20,
    borderRadius: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginBottom: 20,
  },
  passwordInput: {
    flex: 1,
    padding: 14,
    fontSize: 16,
  },
  eyeButton: {
    padding: 14,
  },
  openNetworkBox: {
    flexDirection: 'row',
    backgroundColor: '#FFF3E0',
    padding: 16,
    borderRadius: 8,
    marginBottom: 20,
    gap: 12,
  },
  openNetworkText: {
    flex: 1,
    fontSize: 14,
    color: '#E65100',
  },
  connectButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  disabledButton: {
    backgroundColor: '#CCCCCC',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  backButton: {
    paddingVertical: 12,
    marginTop: 12,
    alignItems: 'center',
  },
  backButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
});

import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../store/doserStore';

export default function WiFiSetupScreen() {
  const router = useRouter();
  const { espIP, configureWiFi } = useDoserStore();
  
  const [ssid, setSSID] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleConfigureWiFi = async () => {
    if (!ssid.trim()) {
      Alert.alert('Error', 'Please enter WiFi name (SSID)');
      return;
    }

    if (!password.trim()) {
      Alert.alert('Error', 'Please enter WiFi password');
      return;
    }

    Alert.alert(
      'Configure WiFi',
      `Connect doser to:\n${ssid}\n\nDoser will restart and connect to your WiFi. You'll need to reconnect your phone to your home WiFi and search for the device again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Configure',
          onPress: async () => {
            setLoading(true);
            try {
              await configureWiFi(ssid, password);
              
              Alert.alert(
                'WiFi Configured!',
                'Doser is restarting and connecting to your WiFi.\n\n1. Wait 30 seconds\n2. Connect your phone to your home WiFi\n3. Search for device again\n\nLED will turn GREEN when connected.',
                [
                  {
                    text: 'OK',
                    onPress: () => {
                      // Reset connection and go back to home
                      useDoserStore.getState().setESPIP(null as any);
                      router.replace('/');
                    }
                  }
                ]
              );
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to configure WiFi');
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>WiFi Setup</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.infoBox}>
          <Ionicons name="wifi" size={48} color="#2196F3" />
          <Text style={styles.infoTitle}>Connect Doser to Your WiFi</Text>
          <Text style={styles.infoText}>
            Enter your home WiFi credentials to connect the doser to your network.
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>WiFi Name (SSID)</Text>
          <TextInput
            style={styles.input}
            value={ssid}
            onChangeText={setSSID}
            placeholder="Enter WiFi name"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>WiFi Password</Text>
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
              style={styles.eyeButton}
              onPress={() => setShowPassword(!showPassword)}
            >
              <Ionicons 
                name={showPassword ? "eye-off" : "eye"} 
                size={24} 
                color="#666" 
              />
            </TouchableOpacity>
          </View>

          <View style={styles.warningBox}>
            <Ionicons name="information-circle" size={24} color="#FF9800" />
            <Text style={styles.warningText}>
              Make sure WiFi name and password are correct. Doser will restart after configuration.
            </Text>
          </View>

          <TouchableOpacity 
            style={[styles.configureButton, loading && styles.disabledButton]}
            onPress={handleConfigureWiFi}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={24} color="#FFFFFF" />
                <Text style={styles.buttonText}>Configure WiFi</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.stepsBox}>
            <Text style={styles.stepsTitle}>What happens next:</Text>
            <Text style={styles.stepText}>1. Doser restarts (takes 30 seconds)</Text>
            <Text style={styles.stepText}>2. LED turns GREEN when connected</Text>
            <Text style={styles.stepText}>3. Connect phone to home WiFi</Text>
            <Text style={styles.stepText}>4. Open app and search for device</Text>
            <Text style={styles.stepText}>5. Start using doser!</Text>
          </View>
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
  content: {
    flex: 1,
  },
  infoBox: {
    backgroundColor: '#E3F2FD',
    padding: 24,
    margin: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  infoTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1976D2',
    marginTop: 16,
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  form: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 20,
    borderRadius: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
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
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  passwordInput: {
    flex: 1,
    padding: 14,
    fontSize: 16,
  },
  eyeButton: {
    padding: 14,
  },
  warningBox: {
    flexDirection: 'row',
    backgroundColor: '#FFF3E0',
    padding: 12,
    borderRadius: 8,
    marginTop: 20,
    gap: 12,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    color: '#E65100',
    lineHeight: 18,
  },
  configureButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 24,
    gap: 8,
  },
  disabledButton: {
    backgroundColor: '#CCCCCC',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  stepsBox: {
    backgroundColor: '#F5F5F5',
    padding: 16,
    borderRadius: 8,
    marginTop: 20,
  },
  stepsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  stepText: {
    fontSize: 13,
    color: '#666',
    marginVertical: 4,
  },
});
