# 📱 Build APK for Android

## Method 1: EAS Build (Recommended for PlayStore)

### Prerequisites:
1. Create Expo account: https://expo.dev/signup
2. Install EAS CLI:
   ```bash
   npm install -g eas-cli
   ```

### Build APK:
```bash
cd /app/frontend

# Login to Expo
eas login

# Configure EAS
eas build:configure

# Build APK (development)
eas build --platform android --profile preview

# Build APK (production/PlayStore)
eas build --platform android --profile production
```

### Download:
- Link will be shown in terminal
- Or check: https://expo.dev/accounts/[your-account]/projects/aquarium-doser/builds

---

## Method 2: Local APK Build (No Expo Account Needed)

### Install Android Studio:
1. Download: https://developer.android.com/studio
2. Install Android SDK

### Build:
```bash
cd /app/frontend

# Create native Android project
npx expo prebuild

# Build APK
cd android
./gradlew assembleRelease

# APK location:
# android/app/build/outputs/apk/release/app-release.apk
```

---

## Method 3: Expo Go (Testing Only - No Build Needed)

### For Testing/Development:
1. Install "Expo Go" from Play Store
2. Run: `cd /app/frontend && yarn start`
3. Scan QR code
4. App runs instantly!

**Note:** Expo Go is for testing. For real deployment, use Method 1 or 2.

---

## Quick Comparison:

| Method | Time | Size | Use Case |
|--------|------|------|----------|
| Expo Go | Instant | 150MB | Testing only |
| EAS Build | 10-20 min | ~50MB | PlayStore ready |
| Local Build | 30 min | ~50MB | Custom builds |

---

## For PlayStore Submission:

1. Build with EAS (production profile)
2. Download signed APK/AAB
3. Upload to Google Play Console
4. Fill app details
5. Submit for review

**App is already configured for PlayStore:**
- ✅ Package name: `com.aquariumdoser.app`
- ✅ Permissions declared
- ✅ Icons ready
- ✅ Splash screen configured
