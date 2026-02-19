import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';

interface Channel {
  id: number;
  name: string;
  remaining_volume: number;
  max_volume: number;
  last_dose_time: number;
  is_dosing: boolean;
  daily_dosed_volume: number;
  days_remaining: number;
  status: 'ready' | 'dosing' | 'low' | 'empty';
}

interface ChannelCardProps {
  channel: Channel;
  onManualDose: () => void;
  onManage: () => void;
}

export const ChannelCard: React.FC<ChannelCardProps> = ({ channel, onManualDose, onManage }) => {
  const getStatusColor = () => {
    switch (channel.status) {
      case 'dosing': return '#2196F3';
      case 'low': return '#FF9800';
      case 'empty': return '#F44336';
      default: return '#4CAF50';
    }
  };
  
  const getStatusText = () => {
    switch (channel.status) {
      case 'dosing': return 'Dosing';
      case 'low': return 'Running Low';
      case 'empty': return 'Empty';
      default: return 'Ready';
    }
  };
  
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.channelName}>{channel.name}</Text>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor() }]}>
          <Text style={styles.statusText}>{getStatusText()}</Text>
        </View>
      </View>
      
      <View style={styles.infoContainer}>
        <View style={styles.infoRow}>
          <Text style={styles.label}>Last Dosed:</Text>
          <Text style={styles.value}>
            {channel.last_dose_time ? format(new Date(channel.last_dose_time * 1000), 'MMM dd, yyyy HH:mm') : 'Never'}
          </Text>
        </View>
        
        <View style={styles.infoRow}>
          <Text style={styles.label}>Today's Volume:</Text>
          <Text style={styles.value}>{channel.daily_dosed_volume.toFixed(2)} ml</Text>
        </View>
        
        <View style={styles.infoRow}>
          <Text style={styles.label}>Remaining Volume:</Text>
          <Text style={[styles.value, channel.status === 'low' && styles.warningText]}>
            {channel.remaining_volume.toFixed(2)} ml
          </Text>
        </View>
        
        <View style={styles.infoRow}>
          <Text style={styles.label}>Days Remaining:</Text>
          <Text style={styles.value}>
            {channel.days_remaining > 0 ? Math.floor(channel.days_remaining) : '—'}
          </Text>
        </View>
      </View>
      
      <View style={styles.buttonContainer}>
        <TouchableOpacity 
          style={[styles.button, styles.manualButton, channel.is_dosing && styles.disabledButton]}
          onPress={onManualDose}
          disabled={channel.is_dosing}
        >
          {channel.is_dosing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="water" size={20} color="#FFFFFF" />
              <Text style={styles.buttonText}>Manual Dose</Text>
            </>
          )}
        </TouchableOpacity>
        
        <TouchableOpacity style={[styles.button, styles.manageButton]} onPress={onManage}>
          <Ionicons name="settings-outline" size={20} color="#FFFFFF" />
          <Text style={styles.buttonText}>Manage</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  channelName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1976D2',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  infoContainer: {
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  label: {
    fontSize: 14,
    color: '#666',
  },
  value: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  warningText: {
    color: '#FF9800',
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  manualButton: {
    backgroundColor: '#4CAF50',
  },
  manageButton: {
    backgroundColor: '#2196F3',
  },
  disabledButton: {
    backgroundColor: '#CCCCCC',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
