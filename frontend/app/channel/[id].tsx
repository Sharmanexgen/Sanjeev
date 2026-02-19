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
import { useRouter, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../../store/doserStore';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface ScheduleEntry {
  day: number;
  enabled: boolean;
  hour: number;
  minute: number;
  volume: number;
}

export default function ChannelScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const channelId = parseInt(id as string);
  
  const { channels, getSchedule, saveSchedule, updateChannel, stopDose } = useDoserStore();
  const channel = channels.find(c => c.id === channelId);
  
  const [loading, setLoading] = useState(true);
  const [schedules, setSchedules] = useState<ScheduleEntry[]>([]);
  const [channelName, setChannelName] = useState('');
  const [remainingVolume, setRemainingVolume] = useState('');
  const [maxVolume, setMaxVolume] = useState('');
  const [calibrationFactor, setCalibrationFactor] = useState('');

  useEffect(() => {
    if (channel) {
      setChannelName(channel.name);
      setRemainingVolume(channel.remaining_volume.toString());
      setMaxVolume(channel.max_volume.toString());
      setCalibrationFactor(channel.calibration_factor.toString());
      loadSchedule();
    }
  }, [channel]);

  const loadSchedule = async () => {
    try {
      setLoading(true);
      const scheduleData = await getSchedule(channelId);
      
      // Initialize empty schedules for all days if not present
      const fullSchedule: ScheduleEntry[] = DAYS.map((_, dayIndex) => {
        const existing = scheduleData.find((s: ScheduleEntry) => s.day === dayIndex);
        return existing || {
          day: dayIndex,
          enabled: false,
          hour: 8,
          minute: 0,
          volume: 2.0,
        };
      });
      
      setSchedules(fullSchedule);
    } catch (error) {
      console.error('Error loading schedule:', error);
      Alert.alert('Error', 'Failed to load schedule');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveChannel = async () => {
    try {
      const remaining = parseFloat(remainingVolume);
      const max = parseFloat(maxVolume);
      const calibration = parseFloat(calibrationFactor);

      if (isNaN(remaining) || isNaN(max) || isNaN(calibration)) {
        Alert.alert('Invalid Input', 'Please check your values');
        return;
      }

      await updateChannel(channelId, {
        name: channelName,
        remaining_volume: remaining,
        max_volume: max,
        calibration_factor: calibration,
      });

      Alert.alert('Success', 'Channel updated successfully');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to update channel');
    }
  };

  const handleSaveSchedule = async () => {
    try {
      await saveSchedule(channelId, schedules);
      Alert.alert('Success', 'Schedule saved successfully');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to save schedule');
    }
  };

  const handleEmergencyStop = () => {
    Alert.alert(
      'Emergency Stop',
      'Stop pump immediately?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'STOP',
          style: 'destructive',
          onPress: async () => {
            try {
              await stopDose(channelId);
              Alert.alert('Stopped', 'Pump stopped successfully');
              router.back();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to stop pump');
            }
          },
        },
      ]
    );
  };

  const updateScheduleDay = (dayIndex: number, field: keyof ScheduleEntry, value: any) => {
    const updated = [...schedules];
    updated[dayIndex] = { ...updated[dayIndex], [field]: value };
    setSchedules(updated);
  };

  const applyMondayToAll = () => {
    const mondaySchedule = schedules.find(s => s.day === 1);
    if (!mondaySchedule) return;

    const updated = schedules.map(s => ({
      ...s,
      enabled: mondaySchedule.enabled,
      hour: mondaySchedule.hour,
      minute: mondaySchedule.minute,
      volume: mondaySchedule.volume,
    }));
    
    setSchedules(updated);
    Alert.alert('Success', 'Applied Monday schedule to all days');
  };

  if (!channel) {
    return (
      <SafeAreaView style={styles.container}>
        <Text>Channel not found</Text>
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
        <Text style={styles.headerTitle}>Manage Channel</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView style={styles.scrollView}>
        {/* Emergency Stop */}
        {channel.is_dosing && (
          <TouchableOpacity style={styles.emergencyButton} onPress={handleEmergencyStop}>
            <Ionicons name="stop-circle" size={32} color="#FFFFFF" />
            <Text style={styles.emergencyText}>EMERGENCY STOP</Text>
          </TouchableOpacity>
        )}

        {/* Channel Info Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Channel Information</Text>
          
          <Text style={styles.label}>Channel Name</Text>
          <TextInput
            style={styles.input}
            value={channelName}
            onChangeText={setChannelName}
            placeholder="Channel name"
          />

          <Text style={styles.label}>Remaining Volume (ml)</Text>
          <TextInput
            style={styles.input}
            value={remainingVolume}
            onChangeText={setRemainingVolume}
            placeholder="0.0"
            keyboardType="decimal-pad"
          />

          <Text style={styles.label}>Max Volume (ml)</Text>
          <TextInput
            style={styles.input}
            value={maxVolume}
            onChangeText={setMaxVolume}
            placeholder="0.0"
            keyboardType="decimal-pad"
          />

          <Text style={styles.label}>Calibration Factor (ml/sec)</Text>
          <TextInput
            style={styles.input}
            value={calibrationFactor}
            onChangeText={setCalibrationFactor}
            placeholder="1.0"
            keyboardType="decimal-pad"
          />
          
          <Text style={styles.hint}>
            Run a test dose to calibrate. Measure actual volume dispensed and divide by time taken.
          </Text>

          <TouchableOpacity style={styles.saveButton} onPress={handleSaveChannel}>
            <Text style={styles.saveButtonText}>Save Channel Info</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.calibrateButton} 
            onPress={() => router.push(`/calibrate/${channelId}`)}
          >
            <Ionicons name="flask" size={20} color="#2196F3" />
            <Text style={styles.calibrateButtonText}>Start Calibration Wizard</Text>
          </TouchableOpacity>
        </View>

        {/* Schedule Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Weekly Schedule</Text>
            <TouchableOpacity onPress={applyMondayToAll}>
              <Text style={styles.applyAllText}>Apply Monday to All</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color="#2196F3" />
          ) : (
            <>
              {schedules.map((schedule, index) => (
                <View key={schedule.day} style={styles.scheduleRow}>
                  <View style={styles.dayHeader}>
                    <Text style={styles.dayName}>{DAYS[schedule.day]}</Text>
                    <Switch
                      value={schedule.enabled}
                      onValueChange={(value) => updateScheduleDay(index, 'enabled', value)}
                      trackColor={{ false: '#CCC', true: '#4CAF50' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {schedule.enabled && (
                    <View style={styles.scheduleDetails}>
                      <View style={styles.timeInputs}>
                        <View style={styles.timeGroup}>
                          <Text style={styles.timeLabel}>Hour</Text>
                          <TextInput
                            style={styles.timeInput}
                            value={schedule.hour.toString()}
                            onChangeText={(text) => {
                              const hour = parseInt(text) || 0;
                              updateScheduleDay(index, 'hour', Math.max(0, Math.min(23, hour)));
                            }}
                            keyboardType="number-pad"
                            maxLength={2}
                          />
                        </View>
                        
                        <Text style={styles.timeSeparator}>:</Text>
                        
                        <View style={styles.timeGroup}>
                          <Text style={styles.timeLabel}>Minute</Text>
                          <TextInput
                            style={styles.timeInput}
                            value={schedule.minute.toString().padStart(2, '0')}
                            onChangeText={(text) => {
                              const minute = parseInt(text) || 0;
                              updateScheduleDay(index, 'minute', Math.max(0, Math.min(59, minute)));
                            }}
                            keyboardType="number-pad"
                            maxLength={2}
                          />
                        </View>
                      </View>

                      <View style={styles.volumeGroup}>
                        <Text style={styles.timeLabel}>Volume (ml)</Text>
                        <TextInput
                          style={styles.volumeInput}
                          value={schedule.volume.toString()}
                          onChangeText={(text) => {
                            const volume = parseFloat(text) || 0;
                            updateScheduleDay(index, 'volume', Math.max(0, Math.min(10, volume)));
                          }}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                  )}
                </View>
              ))}

              <TouchableOpacity style={styles.saveButton} onPress={handleSaveSchedule}>
                <Text style={styles.saveButtonText}>Save Schedule</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <View style={{ height: 32 }} />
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
  scrollView: {
    flex: 1,
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F44336',
    margin: 16,
    padding: 20,
    borderRadius: 12,
    gap: 12,
  },
  emergencyText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  section: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 16,
    borderRadius: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 16,
  },
  applyAllText: {
    fontSize: 14,
    color: '#2196F3',
    fontWeight: '600',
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
    marginTop: 8,
    fontStyle: 'italic',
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
  calibrateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E3F2FD',
    paddingVertical: 14,
    borderRadius: 8,
    marginTop: 12,
    gap: 8,
  },
  calibrateButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
  scheduleRow: {
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    paddingVertical: 12,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  scheduleDetails: {
    marginTop: 12,
    paddingLeft: 8,
  },
  timeInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  timeGroup: {
    flex: 1,
  },
  timeLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  timeInput: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 10,
    fontSize: 18,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  timeSeparator: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
    marginTop: 16,
  },
  volumeGroup: {
    flex: 1,
  },
  volumeInput: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
});
