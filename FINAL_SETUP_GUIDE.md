# 🚀 FINAL SETUP GUIDE - Aquarium Doser

## 📦 What You Have:

✅ **Complete ESP8266 Firmware** - Ready to upload
✅ **Premium Mobile App** - Android & iOS ready
✅ **Full Documentation** - Setup & usage guides

---

## 1️⃣ HARDWARE SETUP

### Components Wired:
- ✅ Pump 1 → MOSFET → D5
- ✅ Pump 2 → MOSFET → D6
- ✅ WS2812 LED → D2
- ✅ **Reset Button → RST pin + GND**
- ✅ 12V 2A Power Supply

### Reset Button Function:
- **Short press (< 1 sec)**: Restart doser
- **Long press (> 5 sec)**: Factory reset (clears WiFi & all settings)

---

## 2️⃣ UPLOAD FIRMWARE TO DOSER

### Option A: Arduino IDE (Easiest)

1. **Download Firmware:**
   - File: `/app/esp8266_firmware/aquarium_doser.ino`
   - This is your FINAL firmware file

2. **Install Arduino IDE:**
   - Download: https://www.arduino.cc/en/software

3. **Add ESP8266 Board:**
   - File → Preferences → Additional Board Manager URLs:
   ```
   http://arduino.esp8266.com/stable/package_esp8266com_index.json
   ```
   - Tools → Board → Boards Manager → Search "esp8266" → Install

4. **Install Libraries (Tools → Manage Libraries):**
   - ESPAsyncWebServer
   - ESPAsyncTCP
   - ArduinoJson
   - FastLED
   - NTPClient

5. **Configure:**
   - Tools → Board → "LOLIN(WEMOS) D1 R2 & mini"
   - Tools → Flash Size → "4MB (FS:1MB OTA:~1019KB)"
   - Tools → Upload Speed → 921600
   - Tools → Port → Select your COM port

6. **Upload:**
   - Open `aquarium_doser.ino`
   - Click Upload ⬆️
   - Wait for "Done uploading"

### Option B: PlatformIO

```bash
cd /app/esp8266_firmware
pio run -t upload
```

---

## 3️⃣ FIRST BOOT

1. **Connect Doser to Power** (12V supply)
2. LED shows **BLUE** (WiFi not configured)
3. Doser creates WiFi network:
   - **Name:** `AquaDoser_Setup`
   - **Password:** `doser123`

---

## 4️⃣ GET MOBILE APP

### For Testing (EASIEST - No Build Needed):

**Android:**
1. Install "Expo Go" from Play Store
2. Run on computer:
   ```bash
   cd /app/frontend
   yarn install
   yarn start
   ```
3. Scan QR code with Expo Go app
4. App opens instantly! ✅

**iOS:**
1. Install "Expo Go" from App Store
2. Same steps as Android

### For Production APK (Standalone App):

**You need to build it:**

```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo (create free account)
eas login

# Build APK
cd /app/frontend
eas build --platform android --profile preview

# Download APK from link provided
```

**Build takes 10-20 minutes. Link will be shown in terminal.**

---

## 5️⃣ CONNECT APP TO DOSER

1. **Open Mobile App**
2. Tap **"Search for Device"**
3. App finds doser automatically
4. Enter your WiFi credentials
5. Doser restarts and connects
6. LED turns **GREEN** ✅

---

## 6️⃣ CALIBRATE PUMPS (CRITICAL!)

**DO THIS BEFORE USING FERTILIZERS:**

1. Fill bottles with **water** (not fertilizer yet!)
2. Open app → Channel → Manage
3. Start 5ml test dose
4. Measure actual volume in cylinder
5. Calculate: `Factor = Volume / Time`
6. Update calibration factor
7. Test again to verify
8. Repeat for second pump

**Example:**
- Dose: 5ml
- Actual: 4.2ml in 4 seconds
- Factor: 4.2 ÷ 4 = **1.05 ml/sec**

---

## 7️⃣ SET SCHEDULES

1. Open channel management
2. Enable days you want
3. Set time (24-hour format)
4. Set volume per dose
5. Save schedule
6. Done! ✅

---

## 🔧 RESET BUTTON USAGE

### Restart Doser:
- **Short press** reset button (< 1 sec)
- Doser restarts
- Settings preserved

### Factory Reset:
- **Long press** reset button (> 5 sec)
- Clears WiFi credentials
- Clears all settings
- Returns to `AquaDoser_Setup` mode
- Use when moving to new WiFi

---

## 📱 FINAL FILES LOCATIONS

### Firmware (READY):
```
/app/esp8266_firmware/aquarium_doser.ino
```
**This is your FINAL firmware file - upload this!**

### Mobile App Source (READY):
```
/app/frontend/
```
**Run with Expo Go or build APK with EAS**

### Documentation:
```
/app/esp8266_firmware/README.md     - Firmware details
/app/USAGE_GUIDE.md                 - Complete usage guide
/app/PROJECT_README.md              - Quick reference
/app/BUILD_APK_INSTRUCTIONS.md      - APK build guide
```

---

## 🎯 QUICK START CHECKLIST

- [ ] Wire all hardware (pumps, LED, reset button)
- [ ] Upload firmware (`aquarium_doser.ino`)
- [ ] Connect doser to power (LED shows blue)
- [ ] Install Expo Go app on phone
- [ ] Run `yarn start` in frontend folder
- [ ] Scan QR code
- [ ] Connect app to doser WiFi
- [ ] Configure your WiFi
- [ ] Doser connects (LED turns green)
- [ ] Calibrate pumps with water
- [ ] Set schedules
- [ ] Start dosing! 🐠

---

## ⚡ IMPORTANT NOTES

1. **Always test with WATER first** before using fertilizers
2. **Calibrate accurately** - fish safety depends on it
3. **Reset button** - Short press = restart, Long press = factory reset
4. **LED colors:**
   - 🔵 Blue = WiFi disconnected
   - 🟢 Green = Connected & ready
   - ⚪ Blinking White = Pumping
   - 🔴 Red = Error

---

## 🆘 TROUBLESHOOTING

### Can't upload firmware?
- Check USB cable connected
- Select correct COM port in Arduino IDE
- Press and hold FLASH button on D1 Mini while uploading

### Can't find doser?
- Check LED is green (connected to WiFi)
- Use reset button to restart
- Try manual IP entry in app
- Long press reset button to factory reset

### Pump not working?
- Check 12V power supply
- Verify wiring to MOSFETs
- Test pump with direct 12V

### Wrong dosing amount?
- Recalibrate pump
- Check for air bubbles
- Verify tube condition

---

## 🎉 YOU'RE READY!

Everything is complete and ready to use. Upload the firmware, run the app, and start dosing!

**Happy aquascaping! 🐠💚**
