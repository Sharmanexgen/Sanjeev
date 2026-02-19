import React, { useState } from 'react';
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
