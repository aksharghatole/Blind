# Blind — Colour Lens v1.2

A privacy-first colour assistant for Android and the web.

- Live camera and photo colour sampling, 242 named references, exact sampled HEX/RGB/HSL and approximate CMYK.
- Speech, simple colour families, flashlight where supported, saved colours and CSV export.
- Vision assistance: approximate protanopia, deuteranopia, tritanopia and greyscale previews; original sample stays unchanged.
- Clothing: compare two garment colours, brightness contrast, subjective coordination suggestions and spoken results.
- Offline PWA and installable Android APK project.

## Web
https://aksharghatole.github.io/Blind/

Optional neutral-reference calibration is available during a live camera session. Point at a matte neutral grey or white reference under the same lighting and calibrate explicitly; unsuitable, clipped or strongly coloured samples are rejected. The approximate calibrated estimate is displayed separately while the original sampled HEX/RGB/HSL remains unchanged. Calibration is cleared when the camera session ends and is never applied automatically to photos. Lighting changes require a new calibration. This is a bounded visual aid, not a colour-accuracy guarantee.

## Android APK
Open [Build Android APK](https://github.com/aksharghatole/Blind/actions/workflows/android.yml). After a successful run, download the Blind-Android-debug artifact, unzip it and install app-debug.apk on Android. If Android blocks installation, review the app source and grant install permission only to the trusted file manager used to open the APK. Debug signing is for testing only. See [Android build instructions](android/README.md).

Android uses a native Java shell and local WebView UI. Device testing is required. Colour simulations are not diagnostic or medical tools; do not rely on camera colour identification for safety-critical decisions. Lighting affects measurements. Live camera and photo sampling flags very dark, clipped or mixed-colour regions as reasons to try again; these warnings are guidance, not accuracy guarantees. Optional stable-reading mode waits for three similar camera samples before updating the displayed colour; Speak colour remains available for an immediate manual read. Clothing advice is subjective. Saved colours remain in local device storage; web and APK have separate collections.
