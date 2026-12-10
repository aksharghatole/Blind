# StrangeUtility migration

Blind is intended to become the canonical standalone application. Keep the existing StrangeUtility app and URLs working until parity and migration are verified.

## Source comparison

Compared standalone index.html blob e11ba78cd5cb794ba496cef87e208a259e720718 with StrangeUtility apps/blind/index.html blob 3e4a72215a676ac43c528b3947b63b248e6216f5.

- Preserve standalone sampleQuality UI and setQuality logic.
- Port contrast assistance, palette backup/import/export, received palette review, and background camera suspension from StrangeUtility after reviewing dependencies and tests.
- Adapt suite navigation to the standalone deployment; do not copy relative sibling links blindly.
- Resolve StrangeUtility issue #66 (sample validity and speech) without losing standalone calibration work.
- Review local storage keys and provide explicit export/import for users moving between app paths; do not assume storage compatibility.
- Verify browser tests, Android asset packaging, service worker cache scope, and deployed standalone URL before portal cutover.
- Preserve legacy URLs and parked code until rollback and migration are verified. No service decommissioning in this change.

Sources: https://github.com/aksharghatole/StrangeUtility/issues/66 and https://github.com/aksharghatole/StrangeUtility/blob/main/docs/product-focus.md

This is an inventory and release plan, not a completed feature migration.
