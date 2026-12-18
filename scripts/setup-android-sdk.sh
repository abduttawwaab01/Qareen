#!/usr/bin/env bash
# Reinstall Android SDK to /home/z/android-sdk (matches android/local.properties)
set -e
SDK=/home/z/android-sdk
mkdir -p "$SDK/cmdline-tools"
cd /tmp
echo "[sdk] downloading cmdline-tools..."
curl -sSL -o cmdtools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q -o cmdtools.zip -d "$SDK/cmdline-tools"
mv "$SDK/cmdline-tools/cmdline-tools" "$SDK/cmdline-tools/latest" 2>/dev/null || true
export ANDROID_HOME=$SDK
export PATH="$SDK/cmdline-tools/latest/bin:$SDK/platform-tools:$PATH"
yes | sdkmanager --licenses > /tmp/sdk-licenses.log 2>&1 || true
echo "[sdk] installing platform + build-tools..."
sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0" > /tmp/sdk-install.log 2>&1
echo "[sdk] DONE"
ls "$SDK"
