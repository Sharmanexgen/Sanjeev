# 🐠 Premium Aquarium Dosing System

A complete, professional-grade aquarium fertilizer dosing system with ESP8266 firmware and React Native mobile app. Built for precision, safety, and ease of use.

## 📱 System Overview

This system consists of three main components:

1. **ESP8266 Firmware** - Controls pumps, LED feedback, schedules, and safety features
2. **Mobile App** - Premium React Native/Expo app for iOS and Android
3. **Local Communication** - Direct device-to-device communication on your WiFi network

### ✨ Key Features

#### Hardware Control
- ✅ Dual-channel peristaltic pump control with PWM
- ✅ WS2812 RGB LED status feedback
- ✅ Precise calibration system
- ✅ Real-time dosing monitoring

#### Safety First
- ✅ Maximum single dose limit (10ml)
- ✅ Maximum daily dose limit (50ml per channel)
- ✅ 10-second pump timeout protection
- ✅ Volume tracking and low alerts
- ✅ Emergency stop functionality

#### Scheduling
- ✅ Weekly scheduling (7 days x multiple times)
- ✅ Enable/disable individual days
- ✅ Precise time and volume control
- ✅ Missed dose compensation
- ✅ "Apply to all days" quick setup

#### Smart Features
- ✅ Automatic device discovery (mDNS)
- ✅ Manual IP entry fallback
- ✅ Dosing history (last 100 entries)
- ✅ Days remaining calculation
- ✅ Daily usage tracking
- ✅ OTA firmware updates

#### Premium Mobile App
- ✅ Modern, intuitive interface
- ✅ Real-time status updates
- ✅ Pull-to-refresh
- ✅ Manual dosing with confirmation
- ✅ Schedule management
- ✅ System settings
- ✅ Dosing analytics
- ✅ PlayStore/AppStore ready

## 🚀 Quick Start Guide

### Step 1: Flash ESP8266 Firmware

See detailed instructions in `/esp8266_firmware/README.md`

```bash
cd /app/esp8266_firmware
# Use PlatformIO or Arduino IDE to upload firmware
```

### Step 2: Setup WiFi

1. Power on ESP8266
2. Connect to WiFi AP: `AquaDoser_Setup` (password: `doser123`)
3. Open mobile app or browser to configure WiFi

### Step 3: Calibrate Pumps

**CRITICAL for accurate dosing!**

1. Run test dose with water
2. Measure actual volume
3. Calculate: Factor = Volume / Time
4. Update in app

### Step 4: Configure Schedules

1. Open channel management
2. Set days, times, and volumes
3. Save and monitor

## 📱 Run Mobile App

```bash
cd /app/frontend
yarn install
yarn start

# Scan QR code with Expo Go app
```

## 🔧 Hardware Requirements

- ESP8266 D1 Mini V2
- 2x Peristaltic Pumps (12V)
- 2x MOSFET Modules
- 1x WS2812 LED
- 12V 2A Power Supply

See full wiring diagram in main README.

## 📚 Documentation

- **ESP Firmware**: `/esp8266_firmware/README.md`
- **Mobile App**: `/frontend/README.md`
- **API Reference**: In ESP firmware README
- **Troubleshooting**: See main README

## 🛠️ Project Structure

```
/app
├── esp8266_firmware/          # ESP8266 Arduino firmware
│   ├── aquarium_doser.ino     # Main firmware file
│   ├── platformio.ini         # PlatformIO config
│   └── README.md              # Firmware documentation
├── frontend/                   # React Native mobile app
│   ├── app/                   # Expo Router screens
│   │   ├── index.tsx          # Home screen
│   │   ├── settings.tsx       # Settings screen
│   │   ├── history.tsx        # History screen
│   │   └── channel/[id].tsx   # Channel management
│   ├── store/                 # Zustand state management
│   ├── components/            # Reusable components
│   └── package.json
└── README.md                  # This file
```

## 🎯 Features Implemented

### ESP8266 Firmware ✅
- [x] Dual PWM pump control
- [x] WS2812 LED status
- [x] WiFi AP setup mode
- [x] REST API server
- [x] Schedule management
- [x] NTP time sync
- [x] Safety limits
- [x] Dosing history
- [x] OTA updates
- [x] SPIFFS data storage

### Mobile App ✅
- [x] Device discovery
- [x] Home dashboard
- [x] Channel cards with status
- [x] Manual dosing with confirmation
- [x] Emergency stop
- [x] Channel management
- [x] Weekly scheduling
- [x] Calibration settings
- [x] System settings
- [x] Dosing history
- [x] Statistics
- [x] Pull-to-refresh
- [x] Modern UI/UX

## 🔒 Safety Features

1. **Maximum Single Dose**: 10ml
2. **Maximum Daily Dose**: 50ml per channel
3. **Pump Timeout**: 10 seconds auto-stop
4. **Volume Tracking**: Prevents empty bottle dosing
5. **Confirmation Dialogs**: For all manual actions
6. **Emergency Stop**: Immediate pump shutdown

## 📊 LED Status

| Color | Meaning |
|-------|---------|
| 🔵 Blue | WiFi disconnected |
| 🟢 Green | Connected & ready |
| ⚪ Blinking White | Pump running |
| 🔴 Red | Error/timeout |

## 🐛 Quick Troubleshooting

### Can't find device
- Check WiFi connection
- Try manual IP entry
- Use router IP address

### Pump not working
- Check 12V power
- Verify wiring
- Test pump directly

### Inaccurate dosing
- Recalibrate pump
- Check for air bubbles
- Verify tube condition

## 📈 Recommended Usage

| Tank Size | Max Daily | Start With |
|-----------|-----------|------------|
| 10-30L | 2-5ml | 1ml/day |
| 30-60L | 5-10ml | 2ml/day |
| 60-120L | 10-20ml | 5ml/day |
| 120L+ | 20-40ml | 10ml/day |

## 🙏 Credits

Inspired by Chihiros Aqua Studio. Built for the aquarium hobby community.

---

**Made with 💙 for healthy aquariums and happy fish! 🐠**
