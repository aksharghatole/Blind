# Physical camera validation

This checklist is a manual release gate for camera behaviour. Automated canvas fixtures use synthetic pixels and cannot establish colour accuracy or replace testing on the target Android device.

## Setup and safety

- Use the same phone, camera, and app build for each session. Record the device model, Android version, app commit, camera (front/rear), and approximate environment.
- Use a matte neutral grey or white reference card. Avoid glossy paper, screens, metallic surfaces, direct reflections, and mixed illumination.
- Keep the reference and the object being sampled under the same light. Recalibrate after moving to a different room, changing the light source, or changing camera settings.
- Do not use the app for safety-critical colour decisions. The displayed result is an approximate visual aid, not a calibrated instrument.

## Repeatable conditions

Run the steps below separately under:
1. Diffuse daylight near a window (avoid direct sun).
2. Warm indoor lighting.
3. Low indoor light.

For each condition:

1. Open the live camera and sample a uniform matte object. Record the raw HEX/RGB and whether a quality warning appears.
2. Sample a dark area and a bright reflective/highlight area. Confirm the app gives a descriptive warning when the region is very dark or clipped; move to a better-lit, non-reflective area and confirm the warning clears when appropriate.
3. Sample a boundary containing two visibly different colours using the selected sampling area. Confirm mixed-region feedback; reduce the area or move to a uniform patch and compare.
4. Enable **Stabilize live readings**. Hold the camera steady until a reading appears, then move across a colour boundary. Confirm the displayed value waits for a stable run and does not repeatedly announce each fluctuating frame. Use **Speak colour** to request an immediate manual reading.
5. Point at the matte neutral reference under the same light and explicitly calibrate. Record the raw sample and the separate approximate calibrated estimate. Confirm the raw HEX/RGB remains unchanged.
6. Try a coloured, very dark, or clipped reference. Confirm calibration is rejected with an explanation.
7. Stop the camera, reopen it, and confirm the previous calibration is cleared. Repeat the photo workflow and confirm calibration is not silently applied to photos.

## Record results

| Field | Result |
| --- | --- |
| Device / Android version | |
| App commit / build | |
| Camera | |
| Lighting condition | |
| Reference card / object | |
| Raw sample HEX/RGB | |
| Quality warning observed | |
| Stable-reading behaviour | |
| Calibration accepted/rejected | |
| Separate adjusted estimate | |
| Raw value remained unchanged | |
| Calibration cleared on camera stop | |
| Photo workflow remained uncalibrated | |
| Notes / limitations | |

Repeat each condition at least three times. Record observations and failures rather than averaging them into a claim of accuracy. Do not mark this gate complete from browser fixtures, emulator output, or synthetic samples.
