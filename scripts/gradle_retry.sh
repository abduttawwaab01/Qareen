#!/usr/bin/env bash
# Retry gradle assembleRelease until success or N attempts (429s are transient).
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
export ANDROID_HOME=/home/z/android-sdk
export ANDROID_SDK_ROOT=/home/z/android-sdk
cd /home/z/my-project/qareen-mobile/android
for i in $(seq 1 12); do
  echo "=== attempt $i $(date +%T) ==="
  ./gradlew assembleRelease --no-daemon >> /tmp/gradle-build.log 2>&1
  if grep -q "BUILD SUCCESSFUL" /tmp/gradle-build.log; then echo "SUCCESS after attempt $i"; exit 0; fi
  sleep 25
done
echo "FAILED after all attempts"
exit 1
