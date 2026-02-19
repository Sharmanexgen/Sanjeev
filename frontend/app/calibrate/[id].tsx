import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../../store/doserStore';

export default function CalibrateScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const channelId = parseInt(id as string);
  
  const { channels, manualDose, updateChannel } = useDoserStore();
  const channel = channels.find(c => c.id === channelId);
  
  const [step, setStep] = useState<'intro' | 'running' | 'measuring' | 'calculating'>('intro');
  const [testVolume] = useState(5.0); // Fixed test volume
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(0);
  const [measuredVolume, setMeasuredVolume] = useState('');
  const [calculatedFactor, setCalculatedFactor] = useState<number | null>(null);

  if (!channel) {
    return (
      <SafeAreaView style={styles.container}>
        <Text>Channel not found</Text>
      </SafeAreaView>
    );
  }

  const startCalibration = async () => {
    setStep('running');
    setStartTime(Date.now());
    
    try {
      await manualDose(channelId, testVolume);
      
      // Wait for dose to complete (approximate based on current calibration)
      const expectedDuration = (testVolume / channel.calibration_factor) * 1000;
      
      setTimeout(() => {
        setEndTime(Date.now());
        setStep('measuring');
      }, expectedDuration + 500);
      
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to start calibration');
      setStep('intro');
    }
  };

  const calculateFactor = () => {
    const measured = parseFloat(measuredVolume);
    
    if (isNaN(measured) || measured <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid measured volume');
      return;
    }

    const timeTaken = (endTime - startTime) / 1000; // seconds
    const factor = measured / timeTaken;
    
    setCalculatedFactor(factor);
    setStep('calculating');
  };

  const saveFactor = async () => {
    if (calculatedFactor === null) return;

    try {
      await updateChannel(channelId, {
        calibration_factor: calculatedFactor,
      });

      Alert.alert(
        'Calibration Complete!',
        `New calibration factor: ${calculatedFactor.toFixed(3)} ml/sec\n\nRun another test to verify accuracy.`,
        [
          { text: 'Calibrate Again', onPress: () => resetCalibration() },
          { text: 'Done', onPress: () => router.back() },
        ]
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to save calibration');
    }
  };

  const resetCalibration = () => {
    setStep('intro');
    setStartTime(0);
    setEndTime(0);
    setMeasuredVolume('');
    setCalculatedFactor(null);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Calibrate Pump</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView style={styles.content}>
        {/* Channel Info */}
        <View style={styles.channelInfo}>
          <Text style={styles.channelName}>{channel.name}</Text>
          <Text style={styles.currentFactor}>
            Current Factor: {channel.calibration_factor.toFixed(3)} ml/sec
          </Text>
        </View>

        {/* Intro Step */}
        {step === 'intro' && (
          <View style={styles.stepContainer}>
            <Ionicons name="flask" size={64} color="#2196F3" />
            <Text style={styles.stepTitle}>Calibration Setup</Text>
            <Text style={styles.stepText}>
              Calibration ensures accurate dosing by measuring the actual pump flow rate.
            </Text>

            <View style={styles.requirementsBox}>
              <Text style={styles.requirementsTitle}>You will need:</Text>
              <Text style={styles.requirementItem}>✓ Measuring cylinder (10-25ml)</Text>
              <Text style={styles.requirementItem}>✓ Clean water (not fertilizer!)</Text>
              <Text style={styles.requirementItem}>✓ Container to collect water</Text>
              <Text style={styles.requirementItem}>✓ 2-3 minutes</Text>
            </View>

            <View style={styles.stepsBox}>
              <Text style={styles.stepsTitle}>Calibration Process:</Text>
              <Text style={styles.stepInstruction}>1. Pump will dispense {testVolume}ml of water</Text>
              <Text style={styles.stepInstruction}>2. Collect water in measuring cylinder</Text>
              <Text style={styles.stepInstruction}>3. Measure exact volume</Text>
              <Text style={styles.stepInstruction}>4. Enter measured volume</Text>
              <Text style={styles.stepInstruction}>5. Save new calibration factor</Text>
            </View>

            <TouchableOpacity style={styles.startButton} onPress={startCalibration}>
              <Ionicons name="play-circle" size={24} color="#FFFFFF" />
              <Text style={styles.buttonText}>Start Calibration</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Running Step */}
        {step === 'running' && (
          <View style={styles.stepContainer}>
            <ActivityIndicator size="large" color="#2196F3" />
            <Text style={styles.stepTitle}>Pump Running...</Text>
            <Text style={styles.stepText}>
              Dispensing {testVolume}ml of water.{'\n'}
              Collect water in measuring cylinder.
            </Text>

            <View style={styles.alertBox}>
              <Ionicons name="water" size={48} color="#2196F3" />
              <Text style={styles.alertText}>
                Watch carefully and collect ALL the water!
              </Text>
            </View>
          </View>
        )}

        {/* Measuring Step */}
        {step === 'measuring' && (
          <View style={styles.stepContainer}>
            <Ionicons name="analytics" size={64} color="#4CAF50" />
            <Text style={styles.stepTitle}>Measure Volume</Text>
            <Text style={styles.stepText}>
              Pump has finished. Now measure the exact volume collected in your cylinder.
            </Text>

            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Requested Volume:</Text>
              <Text style={styles.infoValue}>{testVolume.toFixed(1)} ml</Text>
            </View>

            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Time Taken:</Text>
              <Text style={styles.infoValue}>{((endTime - startTime) / 1000).toFixed(1)} seconds</Text>
            </View>

            <Text style={styles.inputLabel}>Measured Volume (ml)</Text>
            <TextInput
              style={styles.input}
              value={measuredVolume}
              onChangeText={setMeasuredVolume}
              placeholder="e.g., 4.8"
              keyboardType="decimal-pad"
              autoFocus
            />
            <Text style={styles.hint}>
              Read at eye level for accurate measurement
            </Text>

            <TouchableOpacity 
              style={styles.calculateButton} 
              onPress={calculateFactor}
            >
              <Ionicons name="calculator" size={24} color="#FFFFFF" />
              <Text style={styles.buttonText}>Calculate Factor</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Calculating Step */}
        {step === 'calculating' && calculatedFactor !== null && (
          <View style={styles.stepContainer}>
            <Ionicons name="checkmark-circle" size={64} color="#4CAF50" />
            <Text style={styles.stepTitle}>Calibration Results</Text>

            <View style={styles.resultsBox}>
              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Measured Volume:</Text>
                <Text style={styles.resultValue}>{parseFloat(measuredVolume).toFixed(2)} ml</Text>
              </View>

              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Time Taken:</Text>
                <Text style={styles.resultValue}>{((endTime - startTime) / 1000).toFixed(1)} sec</Text>
              </View>

              <View style={styles.resultDivider} />

              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Old Factor:</Text>
                <Text style={styles.resultValue}>{channel.calibration_factor.toFixed(3)} ml/sec</Text>
              </View>

              <View style={styles.resultRow}>
                <Text style={styles.resultLabelNew}>New Factor:</Text>
                <Text style={styles.resultValueNew}>{calculatedFactor.toFixed(3)} ml/sec</Text>
              </View>
            </View>

            <View style={styles.accuracyBox}>
              <Ionicons name="information-circle" size={24} color="#2196F3" />
              <Text style={styles.accuracyText}>
                {Math.abs(calculatedFactor - channel.calibration_factor) < 0.1
                  ? "✓ Good accuracy! Calibration is close to current value."
                  : Math.abs(calculatedFactor - channel.calibration_factor) < 0.3
                  ? "⚠ Moderate change. Consider running another test to verify."
                  : "⚠ Large change detected. Run another test to confirm."}
              </Text>
            </View>

            <TouchableOpacity style={styles.saveButton} onPress={saveFactor}>
              <Ionicons name="save" size={24} color="#FFFFFF" />
              <Text style={styles.buttonText}>Save Calibration</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.retryButton} onPress={resetCalibration}>
              <Text style={styles.retryButtonText}>Run Test Again</Text>
            </TouchableOpacity>
          </View>
        )}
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
  channelInfo: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    marginBottom: 8,
    alignItems: 'center',
  },
  channelName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1976D2',
    marginBottom: 8,
  },
  currentFactor: {
    fontSize: 14,
    color: '#666',
  },
  stepContainer: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
    marginTop: 16,
    marginBottom: 12,
  },
  stepText: {
    fontSize: 15,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  requirementsBox: {
    backgroundColor: '#E3F2FD',
    padding: 16,
    borderRadius: 8,
    width: '100%',
    marginBottom: 20,
  },
  requirementsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1976D2',
    marginBottom: 12,
  },
  requirementItem: {
    fontSize: 14,
    color: '#333',
    marginVertical: 4,
  },
  stepsBox: {
    backgroundColor: '#F5F5F5',
    padding: 16,
    borderRadius: 8,
    width: '100%',
    marginBottom: 20,
  },
  stepsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  stepInstruction: {
    fontSize: 14,
    color: '#666',
    marginVertical: 4,
  },
  startButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    gap: 8,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  alertBox: {
    backgroundColor: '#E3F2FD',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    width: '100%',
  },
  alertText: {
    fontSize: 16,
    color: '#1976D2',
    textAlign: 'center',
    marginTop: 12,
    fontWeight: '600',
  },
  infoBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F5F5F5',
    padding: 16,
    borderRadius: 8,
    width: '100%',
    marginVertical: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#666',
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 20,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  input: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 16,
    fontSize: 18,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    width: '100%',
    textAlign: 'center',
  },
  hint: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
    marginBottom: 20,
  },
  calculateButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    gap: 8,
  },
  resultsBox: {
    backgroundColor: '#F5F5F5',
    padding: 20,
    borderRadius: 12,
    width: '100%',
    marginVertical: 20,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  resultLabel: {
    fontSize: 14,
    color: '#666',
  },
  resultValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  resultLabelNew: {
    fontSize: 16,
    fontWeight: '700',
    color: '#4CAF50',
  },
  resultValueNew: {
    fontSize: 18,
    fontWeight: '700',
    color: '#4CAF50',
  },
  resultDivider: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 12,
  },
  accuracyBox: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    gap: 12,
  },
  accuracyText: {
    flex: 1,
    fontSize: 13,
    color: '#1976D2',
    lineHeight: 18,
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },
  retryButton: {
    paddingVertical: 12,
  },
  retryButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
});
