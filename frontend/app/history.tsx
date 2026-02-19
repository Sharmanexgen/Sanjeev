import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDoserStore } from '../store/doserStore';
import { format } from 'date-fns';

export default function HistoryScreen() {
  const router = useRouter();
  const { history, channels, fetchHistory } = useDoserStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      setLoading(true);
      await fetchHistory();
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  };

  const getChannelName = (channelId: number) => {
    const channel = channels.find(c => c.id === channelId);
    return channel ? channel.name : `Channel ${channelId + 1}`;
  };

  const getTypeIcon = (type: string) => {
    return type === 'manual' ? 'hand-left' : 'calendar';
  };

  const getTypeColor = (type: string) => {
    return type === 'manual' ? '#2196F3' : '#4CAF50';
  };

  // Group history by date
  const groupByDate = () => {
    const grouped: { [key: string]: typeof history } = {};
    
    [...history].reverse().forEach(entry => {
      const date = format(new Date(entry.timestamp * 1000), 'yyyy-MM-dd');
      if (!grouped[date]) {
        grouped[date] = [];
      }
      grouped[date].push(entry);
    });
    
    return grouped;
  };

  const groupedHistory = groupByDate();
  const dates = Object.keys(groupedHistory).sort().reverse();

  // Calculate statistics
  const totalDoses = history.length;
  const manualDoses = history.filter(h => h.type === 'manual').length;
  const scheduledDoses = history.filter(h => h.type === 'scheduled').length;
  const totalVolume = history.reduce((sum, h) => sum + h.volume, 0);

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
        <Text style={styles.headerTitle}>Dosing History</Text>
        <TouchableOpacity onPress={loadHistory}>
          <Ionicons name="refresh" size={28} color="#333" />
        </TouchableOpacity>
      </View>

      {/* Statistics */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{totalDoses}</Text>
          <Text style={styles.statLabel}>Total Doses</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{totalVolume.toFixed(1)}</Text>
          <Text style={styles.statLabel}>Total Volume (ml)</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: '#2196F3' }]}>{manualDoses}</Text>
          <Text style={styles.statLabel}>Manual</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: '#4CAF50' }]}>{scheduledDoses}</Text>
          <Text style={styles.statLabel}>Scheduled</Text>
        </View>
      </View>

      {/* History List */}
      <ScrollView style={styles.scrollView}>
        {dates.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="time-outline" size={64} color="#CCC" />
            <Text style={styles.emptyText}>No dosing history yet</Text>
            <Text style={styles.emptySubtext}>History will appear here after first dose</Text>
          </View>
        ) : (
          dates.map(date => (
            <View key={date} style={styles.dateSection}>
              <Text style={styles.dateHeader}>
                {format(new Date(date), 'EEEE, MMMM d, yyyy')}
              </Text>
              
              {groupedHistory[date].map((entry, index) => (
                <View key={`${entry.timestamp}-${index}`} style={styles.historyCard}>
                  <View style={[styles.typeIndicator, { backgroundColor: getTypeColor(entry.type) }]}>
                    <Ionicons name={getTypeIcon(entry.type)} size={20} color="#FFFFFF" />
                  </View>
                  
                  <View style={styles.historyContent}>
                    <View style={styles.historyHeader}>
                      <Text style={styles.channelName}>{getChannelName(entry.channel_id)}</Text>
                      <Text style={styles.volume}>{entry.volume.toFixed(2)} ml</Text>
                    </View>
                    
                    <View style={styles.historyFooter}>
                      <Text style={styles.timestamp}>
                        {format(new Date(entry.timestamp * 1000), 'HH:mm:ss')}
                      </Text>
                      <View style={[styles.typeBadge, { backgroundColor: getTypeColor(entry.type) }]}>
                        <Text style={styles.typeText}>{entry.type}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ))
        )}
        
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
  statsContainer: {
    flexDirection: 'row',
    padding: 16,
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
  },
  statLabel: {
    fontSize: 10,
    color: '#666',
    marginTop: 4,
    textAlign: 'center',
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
  emptySubtext: {
    fontSize: 14,
    color: '#CCC',
    marginTop: 8,
  },
  dateSection: {
    marginBottom: 24,
  },
  dateHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#666',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#F0F0F0',
  },
  historyCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
    gap: 12,
  },
  typeIndicator: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyContent: {
    flex: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  channelName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  volume: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2196F3',
  },
  historyFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timestamp: {
    fontSize: 12,
    color: '#999',
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  typeText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '600',
    textTransform: 'capitalize',
  },
});
