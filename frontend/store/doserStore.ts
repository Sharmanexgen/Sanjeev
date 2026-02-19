import { create } from 'zustand';
import axios from 'axios';
import Constants from 'expo-constants';
import NetInfo from '@react-native-community/netinfo';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || 'http://localhost:8001';

interface Channel {
  id: number;
  name: string;
  calibration_factor: number;
  remaining_volume: number;
  max_volume: number;
  last_dose_time: number;
  is_dosing: boolean;
  daily_dosed_volume: number;
  days_remaining: number;
  status: 'ready' | 'dosing' | 'low' | 'empty';
}

interface ScheduleEntry {
  day: number;
  enabled: boolean;
  hour: number;
  minute: number;
  volume: number;
}

interface Settings {
  device_name: string;
  timezone: string;
  timezone_offset: number;
  num_channels: number;
  led_brightness: number;
  power_on_led: boolean;
  wifi_configured: boolean;
  wifi_ssid: string;
}

interface HistoryEntry {
  timestamp: number;
  channel_id: number;
  volume: number;
  type: string;
}

interface SystemStatus {
  uptime: number;
  wifi_connected: boolean;
  wifi_ssid: string;
  ip_address: string;
  time: number;
  free_heap: number;
}

interface DoserState {
  // Connection
  espIP: string | null;
  isConnected: boolean;
  isSearching: boolean;
  
  // Data
  channels: Channel[];
  settings: Settings | null;
  history: HistoryEntry[];
  systemStatus: SystemStatus | null;
  
  // Actions
  setESPIP: (ip: string) => void;
  disconnect: () => void;
  searchForDevice: () => Promise<void>;
  fetchChannels: () => Promise<void>;
  fetchSettings: () => Promise<void>;
  fetchHistory: () => Promise<void>;
  fetchSystemStatus: () => Promise<void>;
  manualDose: (channelId: number, volume: number) => Promise<void>;
  stopDose: (channelId: number) => Promise<void>;
  updateChannel: (channelId: number, data: Partial<Channel>) => Promise<void>;
  updateSettings: (data: Partial<Settings>) => Promise<void>;
  getSchedule: (channelId: number) => Promise<ScheduleEntry[]>;
  saveSchedule: (channelId: number, schedules: ScheduleEntry[]) => Promise<void>;
  scanWiFiNetworks: () => Promise<any[]>;
  configureWiFi: (ssid: string, password: string) => Promise<void>;
  restartDevice: () => Promise<void>;
}

export const useDoserStore = create<DoserState>((set, get) => ({
  // Initial state
  espIP: null,
  isConnected: false,
  isSearching: false,
  channels: [],
  settings: null,
  history: [],
  systemStatus: null,
  
  setESPIP: (ip: string) => {
    set({ espIP: ip, isConnected: true });
  },
  
  disconnect: () => {
    set({ espIP: null, isConnected: false, channels: [], settings: null, systemStatus: null });
  },
  
  searchForDevice: async () => {
    set({ isSearching: true });
    try {
      // FIRST: Try AP mode IP (when ESP is in setup mode)
      console.log('Trying AP mode: 192.168.4.1...');
      const apResponse = await axios.get('http://192.168.4.1/api/status', { timeout: 3000 });
      if (apResponse.data) {
        set({ 
          espIP: '192.168.4.1', 
          isConnected: true,
          systemStatus: apResponse.data
        });
        return;
      }
    } catch (error) {
      console.log('Not in AP mode, trying mDNS...');
    }
    
    try {
      // Try common mDNS name (when connected to WiFi)
      const response = await axios.get('http://doser.local/api/status', { timeout: 3000 });
      if (response.data) {
        set({ 
          espIP: 'doser.local', 
          isConnected: true,
          systemStatus: response.data
        });
        return;
      }
    } catch (error) {
      console.log('mDNS not available, trying IP scan...');
    }
    
    // Get current network info
    const netInfo = await NetInfo.fetch();
    if (!netInfo.isConnected) {
      throw new Error('Not connected to WiFi');
    }
    
    // Try common local IPs (192.168.1.x and 192.168.0.x ranges)
    const ranges = ['192.168.1.', '192.168.0.'];
    for (const baseIP of ranges) {
      for (let i = 100; i < 120; i++) {
        try {
          const testIP = baseIP + i;
          const response = await axios.get(`http://${testIP}/api/status`, { timeout: 500 });
          if (response.data) {
            set({ 
              espIP: testIP, 
              isConnected: true,
              systemStatus: response.data
            });
            return;
          }
        } catch (error) {
          // Continue searching
        }
      }
    }
    
    throw new Error('Device not found. Please connect to AquaDoser_Setup WiFi or enter IP manually.');
  },
  
  fetchChannels: async () => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    const response = await axios.get(`http://${espIP}/api/channels`);
    set({ channels: response.data.channels });
  },
  
  fetchSettings: async () => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    const response = await axios.get(`http://${espIP}/api/settings`);
    set({ settings: response.data });
  },
  
  fetchHistory: async () => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    const response = await axios.get(`http://${espIP}/api/history`);
    set({ history: response.data.history });
  },
  
  fetchSystemStatus: async () => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    const response = await axios.get(`http://${espIP}/api/status`);
    set({ systemStatus: response.data, isConnected: true });
  },
  
  manualDose: async (channelId: number, volume: number) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/dose`, { volume });
    // Refresh channels
    setTimeout(() => get().fetchChannels(), 500);
  },
  
  stopDose: async (channelId: number) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/stop`);
    // Refresh channels
    setTimeout(() => get().fetchChannels(), 500);
  },
  
  updateChannel: async (channelId: number, data: Partial<Channel>) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.put(`http://${espIP}/api/channel/${channelId}`, data);
    get().fetchChannels();
  },
  
  updateSettings: async (data: Partial<Settings>) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.post(`http://${espIP}/api/settings`, data);
    get().fetchSettings();
  },
  
  getSchedule: async (channelId: number) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    const response = await axios.get(`http://${espIP}/api/channel/${channelId}/schedule`);
    return response.data.schedules;
  },
  
  saveSchedule: async (channelId: number, schedules: ScheduleEntry[]) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/schedule`, { schedules });
  },
  
  scanWiFiNetworks: async () => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    const response = await axios.post(`http://${espIP}/api/wifi/scan`);
    return response.data.networks || [];
  },
  
  configureWiFi: async (ssid: string, password: string) => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.post(`http://${espIP}/api/wifi/configure`, { ssid, password });
  },
  
  restartDevice: async () => {
    const { espIP } = get();
    if (!espIP) throw new Error('No device connected');
    
    await axios.post(`http://${espIP}/api/restart`);
  },
}));
