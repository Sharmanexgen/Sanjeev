# Premium Aquarium Dosing System - ESP8266 Firmware

## Hardware Setup

### Components
- ESP8266 D1 Mini V2
- 2x 12V Peristaltic Pumps
- 2x MOSFET Modules (for pump control)
- 1x WS2812 RGB LED
- 12V 2A Power Supply

### Wiring

```
ESP D1 Mini        MOSFET Module 1    Pump 1
  D5 (PWM) ------> PWM Input
  GND -----------> GND
                   V+ -----------> 12V+
                   OUT ----------> Pump1+
                   
ESP D1 Mini        MOSFET Module 2    Pump 2
  D6 (PWM) ------> PWM Input
  GND -----------> GND
                   V+ -----------> 12V+
                   OUT ----------> Pump2+

ESP D1 Mini        WS2812 LED
  D2 ------------> DIN
  5V ------------> VCC
  GND -----------> GND

Power Supply
  12V+ ----------> MOSFET V+ (both modules)
  GND -----------> Common GND
  
ESP Power:
  Use USB power OR
  Use 5V step-down from 12V supply
```

### Safety Notes

⚠️ **IMPORTANT SAFETY PRECAUTIONS:**

1. **Electrical Isolation**: Ensure proper isolation between 12V and 5V/3.3V circuits
2. **Common Ground**: All grounds must be connected (ESP GND, MOSFET GND, Power Supply GND)
3. **MOSFET Selection**: Use logic-level MOSFETs (gate voltage 3.3V-5V)
4. **Current Rating**: Ensure MOSFETs can handle pump current (typically 0.5-1A per pump)
5. **Pump Protection**: Add flyback diodes across pump terminals for inductive spike protection
6. **Water Protection**: Enclose electronics in waterproof case
7. **Pump Calibration**: Always calibrate pumps before use to ensure accurate dosing

## Firmware Upload Methods

### Method 1: PlatformIO (Recommended)

1. **Install PlatformIO:**
   - Download VS Code: https://code.visualstudio.com/
   - Install PlatformIO extension in VS Code

2. **Open Project:**
   ```bash
   cd /app/esp8266_firmware
   code .
   ```

3. **Connect ESP8266:**
   - Connect D1 Mini via USB cable
   - Update `upload_port` in `platformio.ini` if needed

4. **Upload:**
   - Click "Upload" button in PlatformIO toolbar
   - Or use terminal: `pio run -t upload`

5. **Monitor Serial Output:**
   - Click "Serial Monitor" in PlatformIO
   - Or use terminal: `pio device monitor`

### Method 2: Arduino IDE

1. **Install Arduino IDE:**
   - Download: https://www.arduino.cc/en/software

2. **Add ESP8266 Board:**
   - File → Preferences
   - Add to Additional Board Manager URLs:
     ```
     http://arduino.esp8266.com/stable/package_esp8266com_index.json
     ```
   - Tools → Board → Boards Manager
   - Search "esp8266" and install

3. **Install Required Libraries:**
   - Tools → Manage Libraries
   - Install:
     - ESPAsyncWebServer (by me-no-dev)
     - ESPAsyncTCP (by me-no-dev)
     - ArduinoJson (by Benoit Blanchon)
     - FastLED (by Daniel Garcia)
     - NTPClient (by Fabrice Weinberg)

4. **Configure Board:**
   - Tools → Board → ESP8266 Boards → LOLIN(WEMOS) D1 R2 & mini
   - Tools → Flash Size → 4MB (FS:1MB OTA:~1019KB)
   - Tools → Upload Speed → 921600
   - Tools → Port → Select your COM port

5. **Upload:**
   - Open `aquarium_doser.ino`
   - Click Upload button
   - Wait for "Done uploading" message

## First-Time Setup

### 1. Initial Power-On

1. Upload firmware to ESP8266
2. Power on the device
3. LED will show **BLUE** (WiFi not connected)
4. ESP creates WiFi Access Point:
   - SSID: `AquaDoser_Setup`
   - Password: `doser123`

### 2. WiFi Configuration

1. Connect phone/computer to `AquaDoser_Setup` WiFi
2. Open browser and go to: `http://192.168.4.1`
3. Use mobile app or send POST request:
   ```bash
   curl -X POST http://192.168.4.1/api/wifi/configure \
     -H "Content-Type: application/json" \
     -d '{"ssid":"YourWiFiName","password":"YourWiFiPassword"}'
   ```
4. Device will restart and connect to your WiFi
5. LED will show **GREEN** (WiFi connected)

### 3. Find Device on Network

**Option A: mDNS (Recommended)**
```
http://doser.local
```

**Option B: IP Address**
- Check your router's connected devices
- Look for "ESP_" or "AquaDoser"
- Use the IP address shown

**Option C: Serial Monitor**
- Connect via USB
- Open serial monitor (115200 baud)
- IP address will be printed on boot

## API Reference

### System Status
```bash
# Get system status
curl http://doser.local/api/status

# Response:
{
  "uptime": 123456,
  "wifi_connected": true,
  "wifi_ssid": "MyWiFi",
  "ip_address": "192.168.1.100",
  "time": 1672531200,
  "free_heap": 25000
}
```

### Channel Management
```bash
# Get all channels
curl http://doser.local/api/channels

# Response:
{
  "channels": [
    {
      "id": 0,
      "name": "Channel 1",
      "calibration_factor": 1.25,
      "remaining_volume": 85.5,
      "max_volume": 100,
      "last_dose_time": 1672531200,
      "is_dosing": false,
      "daily_dosed_volume": 5.0,
      "days_remaining": 17,
      "status": "ready"
    },
    ...
  ]
}

# Update channel
curl -X PUT http://doser.local/api/channel/0 \
  -H "Content-Type: application/json" \
  -d '{"name":"Macro Nutrients","remaining_volume":100,"max_volume":200}'
```

### Manual Dosing
```bash
# Start manual dose
curl -X POST http://doser.local/api/channel/0/dose \
  -H "Content-Type: application/json" \
  -d '{"volume":2.5}'

# Emergency stop
curl -X POST http://doser.local/api/channel/0/stop
```

### Schedule Management
```bash
# Get schedule
curl http://doser.local/api/channel/0/schedule

# Update schedule
curl -X POST http://doser.local/api/channel/0/schedule \
  -H "Content-Type: application/json" \
  -d '{
    "schedules": [
      {"day":1,"enabled":true,"hour":8,"minute":0,"volume":2.0},
      {"day":2,"enabled":true,"hour":8,"minute":0,"volume":2.0},
      {"day":3,"enabled":true,"hour":8,"minute":0,"volume":2.0}
    ]
  }'
```

### Settings
```bash
# Get settings
curl http://doser.local/api/settings

# Update settings
curl -X POST http://doser.local/api/settings \
  -H "Content-Type: application/json" \
  -d '{"device_name":"My Aquarium","led_brightness":50}'
```

### History
```bash
# Get dosing history
curl http://doser.local/api/history

# Response:
{
  "history": [
    {
      "timestamp": 1672531200,
      "channel_id": 0,
      "volume": 2.5,
      "type": "manual"
    },
    ...
  ]
}
```

### System Control
```bash
# Restart device
curl -X POST http://doser.local/api/restart

# Factory reset
curl -X POST http://doser.local/api/factory-reset
```

## Calibration Process

### Why Calibration is Critical

Peristaltic pumps can vary in flow rate due to:
- Tube diameter variations
- Tube age and wear
- Voltage fluctuations
- Back pressure from height differences

**Proper calibration ensures accurate, safe dosing for your fish!**

### Calibration Steps

1. **Prepare:**
   - Fill fertilizer bottle with water (for testing)
   - Get accurate measuring cylinder (10ml or 25ml)
   - Have stopwatch ready

2. **Run Calibration:**
   ```bash
   # Start pump for calibration (5ml test dose)
   curl -X POST http://doser.local/api/channel/0/dose \
     -H "Content-Type: application/json" \
     -d '{"volume":5.0}'
   ```

3. **Measure:**
   - Collect water in measuring cylinder
   - Note exact volume dispensed
   - Note time taken

4. **Calculate Factor:**
   ```
   Calibration Factor = Actual Volume / Time (seconds)
   
   Example:
   - Requested: 5.0ml
   - Actual: 4.2ml
   - Time: 4 seconds
   - Factor = 4.2 / 4 = 1.05 ml/sec
   ```

5. **Update Channel:**
   ```bash
   curl -X PUT http://doser.local/api/channel/0 \
     -H "Content-Type: application/json" \
     -d '{"calibration_factor":1.05}'
   ```

6. **Verify:**
   - Run another test dose
   - Measure again
   - Adjust if needed
   - Repeat for other channel

### Recommended Calibration Schedule

- **Initial setup**: Full calibration
- **Monthly**: Quick verification test
- **After tube change**: Full calibration
- **If dosing seems off**: Recalibrate immediately

## LED Status Indicators

| Color | Status |
|-------|--------|
| 🔵 **Blue** | WiFi disconnected / AP mode |
| 🟢 **Green** | WiFi connected, system ready |
| ⚪ **Blinking White** | Pump running |
| 🔴 **Red** | Error / Safety timeout |

## Safety Features

### Built-in Protection

1. **Maximum Single Dose**: 10ml (configurable)
2. **Maximum Daily Dose**: 50ml per channel (configurable)
3. **Pump Timeout**: 10 seconds (hard limit)
4. **Volume Tracking**: Prevents dosing when empty
5. **Emergency Stop**: Immediate pump shutdown
6. **Daily Reset**: Resets daily counters at midnight

### Safety Best Practices

✅ **DO:**
- Calibrate pumps accurately
- Set appropriate daily limits for your tank size
- Monitor remaining volume
- Test with water before using fertilizers
- Check tubes for kinks/blockages regularly
- Use aquarium-safe tubing
- Keep electronics away from water

❌ **DON'T:**
- Exceed recommended dose for your tank
- Ignore low volume warnings
- Use damaged or worn tubing
- Dose into recently medicated tanks
- Leave system unattended for long periods
- Bypass safety limits

## Troubleshooting

### WiFi Issues

**Problem**: Can't connect to WiFi
- Check SSID and password are correct
- Ensure 2.4GHz WiFi (ESP8266 doesn't support 5GHz)
- Check router allows new device connections
- Try factory reset and reconfigure

**Problem**: Can't find `doser.local`
- Use IP address instead
- Check mDNS is supported on your network
- Try installing Bonjour/Avahi
- Check device and phone on same network

### Pump Issues

**Problem**: Pump not running
- Check MOSFET connections
- Verify 12V power supply working
- Check tube not kinked/blocked
- Test pump with direct 12V connection
- Check GPIO pin assignments

**Problem**: Inaccurate dosing
- Recalibrate pump
- Check for air bubbles in tube
- Ensure tube properly seated on pump rollers
- Check for tube wear/stretching
- Verify voltage stable at 12V

**Problem**: Pump doesn't stop
- Press emergency stop in app
- Power cycle device
- Check firmware uploaded correctly
- Verify GPIO pins correct

### LED Issues

**Problem**: LED not lighting
- Check WS2812 connections
- Verify 5V power to LED
- Check data pin connection (D2)
- Test with different LED

**Problem**: Wrong colors
- Check if using correct LED type (WS2812 vs WS2812B)
- Try changing color order in code (GRB vs RGB)

### Data Loss

**Problem**: Settings/schedules lost after restart
- File system may be corrupted
- Factory reset and reconfigure
- Check flash size settings correct
- May need to reflash firmware

## OTA Updates

### Over-The-Air Firmware Updates

After initial USB upload, you can update firmware wirelessly:

**Method 1: PlatformIO**
```ini
; In platformio.ini, uncomment:
upload_protocol = espota
upload_port = doser.local
upload_flags = 
    --auth=doser123
```
Then click Upload as normal.

**Method 2: Arduino IDE**
- Tools → Port → doser at doser.local
- Click Upload

**Method 3: Python Script**
```bash
python espota.py -i doser.local -p 8266 -a doser123 -f firmware.bin
```

### OTA Safety

- Pumps automatically stop during OTA
- All data saved before update
- If update fails, previous firmware remains
- Use stable power during OTA
- Don't interrupt update process

## Technical Specifications

### Hardware Limits

- **Channels**: 2 (expandable to 4 with code modification)
- **PWM Resolution**: 10-bit (0-1023)
- **PWM Frequency**: 1kHz
- **Max Schedules**: 14 (7 days × 2 channels)
- **History Entries**: 100 (circular buffer)
- **Flash Storage**: ~1MB for LittleFS
- **RAM Usage**: ~25KB free during operation

### Timing Accuracy

- **Schedule Check**: Every 30 seconds
- **NTP Sync**: Every 1 hour
- **Time Accuracy**: ±1 minute
- **Dose Accuracy**: ±0.1ml (after calibration)
- **Safety Check**: Every 1 second

### Network

- **WiFi**: 802.11 b/g/n (2.4GHz only)
- **AP Mode IP**: 192.168.4.1
- **mDNS Name**: doser.local
- **Web Server Port**: 80
- **OTA Port**: 8266

## Support

For issues or questions:
1. Check this README thoroughly
2. Review serial monitor output
3. Test hardware connections
4. Try factory reset if software issue
5. Reflash firmware if persistent problems

## License

This firmware is part of the Premium Aquarium Dosing System.
For aquarium hobbyist use. Always prioritize fish safety!

---

**Made with 💙 for healthy aquariums and happy fish! 🐠**
