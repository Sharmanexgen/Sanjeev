import { create } from 'zustand';
import axios from 'axios';

// Demo data for testing without hardware
const DEMO_CHANNELS = [
  {
    id: 0,
    name: 'Fertilizer',
    enabled: true,
    calibration_factor: 1.0,
    pump_speed: 100,
    remaining_volume: 85,
    max_volume: 500,
    last_dose_time: Date.now() / 1000 - 3600,
    is_dosing: false,
    daily_dosed_volume: 5,
    days_remaining: 17,
    status: 'ready' as const,
  },
  {
    id: 1,
    name: 'Minerals',
    enabled: true,
    calibration_factor: 1.0,
    pump_speed: 100,
    remaining_volume: 45,
    max_volume: 500,
    last_dose_time: Date.now() / 1000 - 7200,
    is_dosing: false,
    daily_dosed_volume: 3,
    days_remaining: 15,
    status: 'low' as const,
  },
];

const DEMO_STATUS = {
  device_name: 'AquaDoser (Demo)',
  firmware_version: '2.0.0',
  uptime: 86400,
  wifi_connected: true,
  wifi_ssid: 'Demo Network',
  ip_address: '192.168.1.100',
  ap_mode: false,
  time: Math.floor(Date.now() / 1000),
  timezone_offset: 19800,
  free_heap: 32000,
  ota_in_progress: false,
  ota_progress: 0,
  pumps: { pump1_running: false, pump2_running: false },
};

const DEMO_HISTORY = [
  { timestamp: Date.now() / 1000 - 3600, channel_id: 0, channel_name: 'Fertilizer', volume: 2.5, type: 'scheduled', success: true },
  { timestamp: Date.now() / 1000 - 7200, channel_id: 1, channel_name: 'Minerals', volume: 1.5, type: 'scheduled', success: true },
  { timestamp: Date.now() / 1000 - 86400, channel_id: 0, channel_name: 'Fertilizer', volume: 2.5, type: 'scheduled', success: true },
  { timestamp: Date.now() / 1000 - 90000, channel_id: 1, channel_name: 'Minerals', volume: 1.5, type: 'manual', success: true },
  { timestamp: Date.now() / 1000 - 172800, channel_id: 0, channel_name: 'Fertilizer', volume: 2.5, type: 'scheduled', success: true },
];

interface Channel {
  id: number;
  name: string;
  enabled?: boolean;
  calibration_factor: number;
  pump_speed?: number;
  remaining_volume: number;
  max_volume: number;
  last_dose_time: number;
  is_dosing: boolean;
  daily_dosed_volume: number;
  days_remaining: number;
  status: 'ready' | 'dosing' | 'low' | 'empty' | 'disabled';
}

interface ScheduleEntry {
  id?: number;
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
  max_single_dose?: number;
  max_daily_dose?: number;
  missed_dose_compensation?: boolean;
  firmware_version?: string;
}

interface HistoryEntry {
  timestamp: number;
  channel_id: number;
  channel_name?: string;
  volume: number;
  type: string;
  success?: boolean;
}

interface SystemStatus {
  device_name?: string;
  firmware_version?: string;
  uptime: number;
  wifi_connected: boolean;
  wifi_ssid: string;
  ip_address: string;
  ap_mode?: boolean;
  time: number;
  free_heap: number;
}

interface DoserState {
  // Connection
  espIP: string | null;
  isConnected: boolean;
  isSearching: boolean;
  isDemoMode: boolean;
  connectionError: string | null;
  
  // Data
  channels: Channel[];
  settings: Settings | null;
  history: HistoryEntry[];
  systemStatus: SystemStatus | null;
  
  // Actions
  setESPIP: (ip: string) => void;
  disconnect: () => void;
  enableDemoMode: () => void;
  searchForDevice: () => Promise<void>;
  connectToIP: (ip: string) => Promise<boolean>;
  fetchChannels: () => Promise<void>;
  fetchSettings: () => Promise<void>;
  fetchHistory: () => Promise<void>;
  fetchSystemStatus: () => Promise<void>;
  manualDose: (channelId: number, volume: number) => Promise<void>;
  stopDose: (channelId: number) => Promise<void>;
  emergencyStop: () => Promise<void>;
  updateChannel: (channelId: number, data: Partial<Channel>) => Promise<void>;
  updateSettings: (data: Partial<Settings>) => Promise<void>;
  getSchedule: (channelId: number) => Promise<ScheduleEntry[]>;
  saveSchedule: (channelId: number, schedules: ScheduleEntry[]) => Promise<void>;
  scanWiFiNetworks: () => Promise<any[]>;
  configureWiFi: (ssid: string, password: string) => Promise<void>;
  restartDevice: () => Promise<void>;
  startCalibration: (channelId: number, seconds: number) => Promise<void>;
  stopCalibration: (channelId: number) => Promise<void>;
  setCalibrationFactor: (channelId: number, factor: number) => Promise<void>;
}

export const useDoserStore = create<DoserState>((set, get) => ({
  // Initial state
  espIP: null,
  isConnected: false,
  isSearching: false,
  isDemoMode: false,
  connectionError: null,
  channels: [],
  settings: null,
  history: [],
  systemStatus: null,
  
  setESPIP: (ip: string) => {
    set({ espIP: ip, isConnected: true, isDemoMode: false, connectionError: null });
  },
  
  disconnect: () => {
    set({ 
      espIP: null, 
      isConnected: false, 
      isDemoMode: false,
      channels: [], 
      settings: null, 
      systemStatus: null,
      history: [],
      connectionError: null 
    });
  },
  
  enableDemoMode: () => {
    set({
      espIP: 'demo',
      isConnected: true,
      isDemoMode: true,
      connectionError: null,
      channels: DEMO_CHANNELS,
      systemStatus: DEMO_STATUS,
      history: DEMO_HISTORY,
      settings: {
        device_name: 'AquaDoser (Demo)',
        timezone: 'UTC+05:30 (IST)',
        timezone_offset: 19800,
        num_channels: 2,
        led_brightness: 30,
        power_on_led: true,
        wifi_configured: true,
        wifi_ssid: 'Demo Network',
        max_single_dose: 10,
        max_daily_dose: 50,
        missed_dose_compensation: true,
        firmware_version: '2.0.0',
      },
    });
  },
  
  connectToIP: async (ip: string) => {
    try {
      console.log(`Trying to connect to: ${ip}`);
      const response = await axios.get(`http://${ip}/api/status`, { timeout: 5000 });
      if (response.data) {
        set({ 
          espIP: ip, 
          isConnected: true,
          isDemoMode: false,
          systemStatus: response.data,
          connectionError: null
        });
        // Fetch additional data
        get().fetchChannels().catch(() => {});
        get().fetchSettings().catch(() => {});
        return true;
      }
    } catch (error: any) {
      console.log(`Failed to connect to ${ip}:`, error.message);
    }
    return false;
  },
  
  searchForDevice: async () => {
    set({ isSearching: true, connectionError: null });
    
    const tryConnect = async (ip: string, label: string): Promise<boolean> => {
      try {
        console.log(`Searching: ${label} (${ip})...`);
        const response = await axios.get(`http://${ip}/api/status`, { timeout: 3000 });
        if (response.data) {
          set({ 
            espIP: ip, 
            isConnected: true,
            isDemoMode: false,
            isSearching: false,
            systemStatus: response.data,
            connectionError: null
          });
          get().fetchChannels().catch(() => {});
          get().fetchSettings().catch(() => {});
          return true;
        }
      } catch (error) {
        // Continue searching
      }
      return false;
    };
    
    try {
      // 1. Try AP mode IP first (setup mode)
      if (await tryConnect('192.168.4.1', 'AP Mode')) return;
      
      // 2. Try mDNS name
      if (await tryConnect('doser.local', 'mDNS')) return;
      
      // 3. Scan common IP ranges with wider coverage
      const ranges = [
        { base: '192.168.1.', start: 1, end: 254 },
        { base: '192.168.0.', start: 1, end: 254 },
        { base: '192.168.2.', start: 1, end: 254 },
        { base: '10.0.0.', start: 1, end: 254 },
      ];
      
      // Quick scan of likely IPs first
      const quickIPs = [
        '192.168.1.1', '192.168.1.100', '192.168.1.101', '192.168.1.102',
        '192.168.0.1', '192.168.0.100', '192.168.0.101', '192.168.0.102',
        '192.168.1.50', '192.168.0.50',
      ];
      
      for (const ip of quickIPs) {
        if (await tryConnect(ip, 'Quick Scan')) return;
      }
      
      // Extended scan (100-150 range which is common for DHCP)
      for (const range of ranges.slice(0, 2)) {
        for (let i = 100; i <= 150; i++) {
          const ip = range.base + i;
          if (await tryConnect(ip, 'Extended Scan')) return;
        }
      }
      
      set({ 
        isSearching: false,
        connectionError: 'Device not found. Check that your phone is on the same WiFi network as the Doser, or enter the IP address manually.'
      });
      throw new Error('Device not found');
      
    } catch (error) {
      set({ isSearching: false });
      throw error;
    }
  },
  
  fetchChannels: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      set({ channels: DEMO_CHANNELS });
      return;
    }
    
    const response = await axios.get(`http://${espIP}/api/channels`);
    set({ channels: response.data.channels });
  },
  
  fetchSettings: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) return;
    
    const response = await axios.get(`http://${espIP}/api/settings`);
    set({ settings: response.data });
  },
  
  fetchHistory: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      set({ history: DEMO_HISTORY });
      return;
    }
    
    const response = await axios.get(`http://${espIP}/api/history`);
    set({ history: response.data.history || [] });
  },
  
  fetchSystemStatus: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      set({ systemStatus: { ...DEMO_STATUS, time: Math.floor(Date.now() / 1000) } });
      return;
    }
    
    const response = await axios.get(`http://${espIP}/api/status`);
    set({ systemStatus: response.data, isConnected: true });
  },
  
  manualDose: async (channelId: number, volume: number) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      // Simulate dosing in demo mode
      const channels = [...get().channels];
      channels[channelId] = { 
        ...channels[channelId], 
        is_dosing: true,
        status: 'dosing'
      };
      set({ channels });
      
      // Simulate completion after 2 seconds
      setTimeout(() => {
        const channels = [...get().channels];
        channels[channelId] = { 
          ...channels[channelId], 
          is_dosing: false,
          status: 'ready',
          remaining_volume: channels[channelId].remaining_volume - volume,
          daily_dosed_volume: channels[channelId].daily_dosed_volume + volume,
          last_dose_time: Date.now() / 1000
        };
        set({ channels });
      }, 2000);
      return;
    }
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/dose`, { volume });
    setTimeout(() => get().fetchChannels(), 500);
  },
  
  stopDose: async (channelId: number) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      const channels = [...get().channels];
      channels[channelId] = { ...channels[channelId], is_dosing: false, status: 'ready' };
      set({ channels });
      return;
    }
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/stop`);
    setTimeout(() => get().fetchChannels(), 500);
  },
  
  emergencyStop: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      const channels = get().channels.map(ch => ({ ...ch, is_dosing: false, status: 'ready' as const }));
      set({ channels });
      return;
    }
    
    await axios.post(`http://${espIP}/api/emergency-stop`);
    setTimeout(() => get().fetchChannels(), 500);
  },
  
  updateChannel: async (channelId: number, data: Partial<Channel>) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      const channels = [...get().channels];
      channels[channelId] = { ...channels[channelId], ...data };
      set({ channels });
      return;
    }
    
    await axios.put(`http://${espIP}/api/channel/${channelId}`, data);
    get().fetchChannels();
  },
  
  updateSettings: async (data: Partial<Settings>) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      set({ settings: { ...get().settings!, ...data } });
      return;
    }
    
    await axios.post(`http://${espIP}/api/settings`, data);
    get().fetchSettings();
  },
  
  getSchedule: async (channelId: number) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      return [
        { id: 0, day: 7, enabled: true, hour: 8, minute: 0, volume: 2.5 },
        { id: 1, day: 7, enabled: true, hour: 20, minute: 0, volume: 2.5 },
      ];
    }
    
    const response = await axios.get(`http://${espIP}/api/channel/${channelId}/schedule`);
    return response.data.schedules;
  },
  
  saveSchedule: async (channelId: number, schedules: ScheduleEntry[]) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) return;
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/schedule`, { schedules });
  },
  
  scanWiFiNetworks: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      return [
        { ssid: 'Home_WiFi', rssi: -45, encryption: 'secured', channel: 6, quality: 100 },
        { ssid: 'Neighbor_5G', rssi: -65, encryption: 'secured', channel: 36, quality: 60 },
        { ssid: 'Guest_Network', rssi: -75, encryption: 'open', channel: 11, quality: 40 },
      ];
    }
    
    const response = await axios.post(`http://${espIP}/api/wifi/scan`);
    return response.data.networks || [];
  },
  
  configureWiFi: async (ssid: string, password: string) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) return;
    
    await axios.post(`http://${espIP}/api/wifi/configure`, { ssid, password });
  },
  
  restartDevice: async () => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) return;
    
    await axios.post(`http://${espIP}/api/restart`);
  },
  
  startCalibration: async (channelId: number, seconds: number) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      const channels = [...get().channels];
      channels[channelId] = { ...channels[channelId], is_dosing: true };
      set({ channels });
      return;
    }
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/calibrate`, { 
      action: 'start', 
      seconds 
    });
  },
  
  stopCalibration: async (channelId: number) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      const channels = [...get().channels];
      channels[channelId] = { ...channels[channelId], is_dosing: false };
      set({ channels });
      return;
    }
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/calibrate`, { action: 'stop' });
  },
  
  setCalibrationFactor: async (channelId: number, factor: number) => {
    const { espIP, isDemoMode } = get();
    if (!espIP) throw new Error('No device connected');
    
    if (isDemoMode) {
      const channels = [...get().channels];
      channels[channelId] = { ...channels[channelId], calibration_factor: factor };
      set({ channels });
      return;
    }
    
    await axios.post(`http://${espIP}/api/channel/${channelId}/calibrate`, { 
      action: 'set_factor', 
      factor 
    });
    get().fetchChannels();
  },
}));
