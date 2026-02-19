# 🎯 Complete Setup & Usage Guide

## Hardware Setup & Firmware Upload

### 1. Prepare Hardware

**Required Components:**
- ESP8266 D1 Mini V2
- 2x 12V Peristaltic Pumps
- 2x MOSFET Modules (logic-level)
- 1x WS2812 RGB LED
- 12V 2A Power Supply
- Silicone tubing (aquarium-safe)
- Breadboard or PCB for wiring
- USB cable for ESP8266

**Wiring Connections:**

```
ESP8266 D1 Mini:
- D5 → MOSFET 1 PWM Input (Pump 1)
- D6 → MOSFET 2 PWM Input (Pump 2)
- D2 → WS2812 LED Data pin
- 5V → WS2812 VCC
- GND → Common ground (all components)

MOSFET Modules:
- PWM Input → D5 or D6
- V+ → 12V from power supply
- GND → Common ground
- OUT → Pump positive terminal

Pumps:
- Positive → MOSFET OUT
- Negative → Common ground

Power Supply:
- 12V+ → MOSFET V+ terminals
- GND → Common ground
```

### 2. Upload ESP8266 Firmware

**Method A: Using PlatformIO (Recommended)**

1. Install VS Code and PlatformIO extension
2. Open `/app/esp8266_firmware` in VS Code
3. Connect ESP8266 via USB
4. Update `upload_port` in `platformio.ini` if needed
5. Click "Upload" in PlatformIO toolbar
6. Wait for "SUCCESS" message

**Method B: Using Arduino IDE**

1. Install Arduino IDE
2. Add ESP8266 board support:
   - File → Preferences
   - Additional Board Manager URLs: `http://arduino.esp8266.com/stable/package_esp8266com_index.json`
   - Tools → Board → Boards Manager → Search "esp8266" → Install

3. Install Libraries (Tools → Manage Libraries):
   - ESPAsyncWebServer
   - ESPAsyncTCP
   - ArduinoJson
   - FastLED
   - NTPClient

4. Configure Board:
   - Tools → Board → ESP8266 Boards → LOLIN(WEMOS) D1 R2 & mini
   - Tools → Flash Size → 4MB (FS:1MB OTA:~1019KB)
   - Tools → Upload Speed → 921600
   - Tools → Port → Select your COM port

5. Open `aquarium_doser.ino`
6. Click Upload
7. Monitor serial output (115200 baud)

### 3. First Boot & WiFi Setup

1. **Power On:**
   - Connect 12V power supply
   - LED will show **BLUE** (WiFi disconnected)
   - ESP creates Access Point: `AquaDoser_Setup`
   - Password: `doser123`

2. **View Serial Output (Optional but helpful):**
   ```
   === Aquarium Doser System Starting ===
   Device: AquaDoser
   Channels: 2
   Starting AP mode...
   AP started: AquaDoser_Setup
   IP: 192.168.4.1
   Web server started
   === System Ready ===
   ```

3. **Configure WiFi:**

   **Option A: Using Mobile App (Easiest)**
   - Run mobile app (see next section)
   - App will detect AP mode
   - Enter your WiFi credentials
   - Device restarts and connects

   **Option B: Using Browser**
   - Connect phone/computer to `AquaDoser_Setup` WiFi
   - Open browser to `http://192.168.4.1`
   - Send POST request:
     ```bash
     curl -X POST http://192.168.4.1/api/wifi/configure \
       -H "Content-Type: application/json" \
       -d '{"ssid":"YourWiFiName","password":"YourWiFiPassword"}'
     ```

4. **Device Connects:**
   - ESP restarts automatically
   - Connects to your WiFi
   - LED turns **GREEN**
   - Device available at `http://doser.local` (mDNS)

## Mobile App Setup

### 1. Install Dependencies

```bash
cd /app/frontend
yarn install
```

### 2. Start Expo Development Server

```bash
yarn start
```

This will:
- Start Metro bundler
- Generate QR code
- Open Expo Dev Tools

### 3. Run on Your Phone

**Option A: Expo Go App (Easiest)**
1. Install "Expo Go" from App Store or Play Store
2. Scan QR code from terminal
3. App loads on your phone

**Option B: Development Build**
```bash
# iOS
yarn ios

# Android
yarn android
```

### 4. Connect to Your Doser

1. **Ensure Prerequisites:**
   - Phone and ESP8266 on same WiFi network
   - ESP8266 powered on (LED should be GREEN)

2. **Launch App:**
   - Opens to connection screen
   - Shows "Aquarium Doser" title
   - Setup instructions displayed

3. **Find Device:**
   - Tap "Search for Device"
   - App tries `doser.local` first
   - Falls back to IP scanning if needed
   - Shows success message when found

4. **Manual IP Entry (if auto-search fails):**
   - Tap "Enter IP Manually"
   - Enter: `doser.local` or `192.168.1.xxx`
   - Tap "Connect"

## Pump Calibration (CRITICAL!)

**Why Calibration is Essential:**
- Ensures accurate dosing
- Prevents over/under-dosing
- Protects your fish
- Accounts for tube variations

### Calibration Process

1. **Prepare Materials:**
   - Measuring cylinder (10ml or 25ml, graduated)
   - Clean water (don't use fertilizer yet!)
   - Stopwatch or phone timer
   - Calculator

2. **Run Test Dose:**
   - Open app → Select channel
   - Tap "Manage"
   - Note current calibration factor (default: 1.0)
   - Go back → Tap "Manual Dose"
   - Enter 5.0 ml
   - Confirm dosing
   - **Start timer when pump starts**
   - Collect water in measuring cylinder
   - **Stop timer when pump stops**

3. **Measure Results:**
   - Read exact volume in cylinder (e.g., 4.2ml)
   - Note time taken (e.g., 4 seconds)
   - Calculate: `Factor = Volume / Time`
   - Example: `4.2 / 4 = 1.05 ml/sec`

4. **Update Calibration:**
   - Open channel management
   - Update "Calibration Factor" to 1.05
   - Tap "Save Channel Info"

5. **Verify:**
   - Run another 5ml test
   - Should now be accurate (±0.1ml)
   - If still off, recalculate and update
   - **Repeat for second channel**

### Calibration Tips

- Use room temperature water
- Ensure no air bubbles in tube
- Check tube is properly seated on pump rollers
- Measure at eye level for accuracy
- Recalibrate if you change tubing
- Recalibrate monthly for best accuracy

## Daily Usage

### 1. Dashboard Overview

**Home Screen shows:**
- Both channels with status indicators
- Remaining volume
- Days remaining
- Last dose time
- Today's volume dosed
- Quick access buttons

**Status Indicators:**
- 🟢 **Green "Ready"**: Normal operation
- 🔵 **Blue "Dosing"**: Currently pumping
- 🟠 **Orange "Running Low"**: < 10ml remaining
- 🔴 **Red "Empty"**: 0ml remaining

### 2. Manual Dosing

**When to Use:**
- Initial tank setup
- After water change
- Catch-up doses
- Testing/calibration

**How to Dose:**
1. Tap channel's "Manual Dose" button
2. Enter volume (0.1 - 10ml)
3. Review confirmation dialog
4. Tap "Dose" to start
5. LED turns blinking white
6. Pump runs for calculated time
7. Confirmation when complete

**Safety Features:**
- Cannot exceed 10ml per dose
- Cannot exceed 50ml daily total
- Confirmation required
- Auto-timeout after 10 seconds
- Emergency stop available

### 3. Schedule Management

**Setting Up Schedules:**

1. **Navigate:**
   - Home → Tap "Manage" on channel
   - Scroll to "Weekly Schedule" section

2. **Configure Days:**
   - Toggle switch to enable/disable each day
   - Set hour (0-23, 24-hour format)
   - Set minute (0-59)
   - Set volume (0.1-10ml)

3. **Quick Setup:**
   - Configure Monday fully
   - Tap "Apply Monday to All"
   - All days get Monday's settings
   - Enable/disable individual days as needed

4. **Save:**
   - Scroll down
   - Tap "Save Schedule"
   - Confirmation shown

**Schedule Tips:**
- Morning dosing (8-10 AM) is common
- Avoid dosing right before lights off
- Split large doses across multiple days
- Use lower volumes initially
- Monitor tank parameters

### 4. Volume Management

**Tracking Volume:**
- Check "Remaining Volume" on channel cards
- "Days Remaining" calculated automatically
- Low warnings when < 10ml

**Refilling Bottle:**
1. Open channel management
2. Update "Remaining Volume" to actual amount
3. Update "Max Volume" if changed bottle size
4. Save changes

**Best Practices:**
- Refill before reaching 0ml
- Clean bottle when refilling
- Use distilled/RO water for mixing
- Label bottles clearly
- Date when opened

## Advanced Features

### 1. System Settings

**Access:** Home → Settings icon (top right)

**Available Settings:**
- Device name
- LED brightness (0-100%)
- Power LED on/off
- View system info (IP, uptime, memory)
- Restart device
- Disconnect

### 2. Dosing History

**Access:** Home → "View Dosing History" button

**Information Shown:**
- Last 100 doses
- Grouped by date
- Type (manual vs scheduled)
- Channel, volume, timestamp
- Statistics (totals, averages)

**Using History:**
- Verify schedules running
- Track consumption
- Troubleshoot issues
- Export data (future feature)

### 3. Emergency Stop

**When to Use:**
- Pump running continuously
- Wrong channel activated
- Suspected malfunction
- Need to stop immediately

**How to Stop:**

**Method 1: In-App**
- Open channel management
- Tap red "EMERGENCY STOP" button
- Pump stops instantly

**Method 2: Power Cycle**
- Turn off power supply
- Pump stops immediately
- Safe and effective

### 4. LED Status Monitoring

**LED Colors:**

| Color | Meaning | Action |
|-------|---------|--------|
| 🔵 **Blue** | WiFi disconnected | Check WiFi, restart device |
| 🟢 **Green** | Connected, ready | Normal operation |
| ⚪ **Blinking White** | Pump running | Dosing in progress |
| 🔴 **Red** | Error/timeout | Check pump, reset if needed |

## Maintenance

### Daily
- ✅ Check LED status (should be green)
- ✅ Verify schedules executed (check history)
- ✅ Monitor remaining volume

### Weekly
- ✅ Refill fertilizer bottles as needed
- ✅ Check tube connections
- ✅ Verify dosing accuracy (visual check)
- ✅ Review dosing history

### Monthly
- ✅ Run calibration test
- ✅ Clean fertilizer bottles
- ✅ Inspect tubes for wear
- ✅ Check pump rollers
- ✅ Verify WiFi connection stable

### Quarterly
- ✅ Replace tubing if worn
- ✅ Clean pump heads
- ✅ Check MOSFET connections
- ✅ Update firmware if available

## Troubleshooting

### App Can't Find Device

**Symptoms:** "Device not found" error

**Solutions:**
1. Verify ESP powered on (LED should glow)
2. Check ESP and phone on same WiFi
3. Try manual IP entry
4. Check router settings (device isolation disabled)
5. Restart ESP8266
6. Check router's DHCP list for ESP IP

### Pump Not Running

**Symptoms:** Manual dose starts but pump doesn't run

**Check:**
1. 12V power supply connected and on
2. Pump tubes not kinked
3. MOSFET connections secure
4. Try direct 12V to pump (bypass MOSFET)
5. Check ESP serial output for errors

**If pump runs direct but not through ESP:**
- MOSFET might be damaged
- Check PWM pin connections (D5/D6)
- Verify MOSFET is logic-level type

### Inaccurate Dosing

**Symptoms:** Requested 5ml but actual is 4ml or 6ml

**Solutions:**
1. Recalibrate pump (see calibration section)
2. Check for air bubbles in tube
3. Verify tube properly seated on rollers
4. Check 12V supply voltage is stable
5. Inspect tube for stretching/wear

### WiFi Connection Drops

**Symptoms:** App shows offline, LED turns blue

**Solutions:**
1. Check WiFi signal strength at ESP location
2. Move ESP closer to router
3. Reduce WiFi interference
4. Use static IP for ESP
5. Update WiFi credentials if changed

### LED Not Working

**Symptoms:** No LED light at all

**Check:**
1. WS2812 connections (5V, GND, D2)
2. LED orientation (DIN pin correct)
3. Try different LED
4. Check 5V power supply
5. Verify in serial monitor (firmware loads?)

### Schedules Not Running

**Symptoms:** Scheduled time passed but no dose

**Check:**
1. Schedule enabled (toggle switched on)
2. Time set correctly (24-hour format)
3. WiFi connected (needs NTP time)
4. Check history to confirm
5. Verify daily limit not exceeded
6. Check remaining volume > 0

### Emergency: Pump Won't Stop

**Immediate Actions:**
1. **Cut power** to 12V supply
2. OR tap Emergency Stop in app
3. OR power cycle ESP8266

**After stopping:**
- Check firmware uploaded correctly
- Verify timeout safety working
- Inspect MOSFET for failures
- Test with water only
- Contact support if persists

## Safety Guidelines

### Dos ✅

- ✅ Calibrate accurately before using fertilizers
- ✅ Test with water first
- ✅ Set conservative dose limits
- ✅ Monitor tank parameters regularly
- ✅ Keep electronics away from water
- ✅ Use aquarium-safe tubing
- ✅ Label fertilizer bottles clearly
- ✅ Check equipment weekly
- ✅ Have backup power plan

### Don'ts ❌

- ❌ Never exceed manufacturer's fertilizer recommendations
- ❌ Don't ignore low volume warnings
- ❌ Don't use damaged tubing
- ❌ Don't bypass safety limits
- ❌ Don't dose medicated tanks without checking
- ❌ Don't leave malfunctioning system running
- ❌ Don't use near saltwater (corrosion risk)
- ❌ Don't expose electronics to moisture

## Getting Help

### Serial Monitor Debugging

Connect ESP via USB and open serial monitor (115200 baud):

```
=== Aquarium Doser System Starting ===
Device: AquaDoser
Channels: 2
Connecting to WiFi: YourWiFiName
....
Connected! IP: 192.168.1.105
mDNS started: http://doser.local
Web server started
=== System Ready ===
```

Errors will show here with descriptions.

### Common Error Messages

- `ERROR: Dose exceeds max single dose` → Reduce volume
- `ERROR: Daily limit exceeded` → Wait for next day
- `ERROR: Insufficient volume` → Refill bottle
- `SAFETY TIMEOUT: Channel X` → Check pump/tubes

### Support Resources

1. Check `/app/esp8266_firmware/README.md`
2. Review `/app/PROJECT_README.md`
3. Check serial monitor output
4. Test hardware connections
5. Try factory reset

---

**Remember: Fish safety always comes first! When in doubt, dose conservatively and monitor tank closely. Happy aquascaping! 🐠**
