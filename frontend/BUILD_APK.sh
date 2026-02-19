#!/bin/bash

# 📱 Build APK Script for Aquarium Doser
# This script helps you build the Android APK

echo "🐠 Aquarium Doser - APK Build Script"
echo "====================================="
echo ""

# Check if EAS CLI is installed
if ! command -v eas &> /dev/null
then
    echo "⚠️  EAS CLI not found. Installing..."
    npm install -g eas-cli
fi

echo "📦 Building APK..."
echo ""
echo "Choose build type:"
echo "1) Preview (for testing - faster)"
echo "2) Production (for Play Store)"
echo ""
read -p "Enter choice (1 or 2): " choice

case $choice in
    1)
        echo "Building preview APK..."
        eas build --platform android --profile preview
        ;;
    2)
        echo "Building production APK..."
        eas build --platform android --profile production
        ;;
    *)
        echo "Invalid choice. Run script again."
        exit 1
        ;;
esac

echo ""
echo "✅ Build started!"
echo "📥 Download link will appear in ~10-20 minutes"
echo "🔗 Or check: https://expo.dev"
