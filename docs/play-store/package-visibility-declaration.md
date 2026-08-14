# Package Visibility Declaration

SinglePanel uses `android.permission.QUERY_ALL_PACKAGES` only for its core on-device channel picker.

- Purpose: show user-installed apps so the user can enable any app as a local notification source.
- Processing: package names, labels, icons, and selection state remain on the device.
- Excluded uses: no advertising, analytics, sale, or server-side sharing of the installed-app inventory.
- Play Console: complete the Package Visibility Permission Declaration Form before publishing.

The review flow should demonstrate opening Channels, tapping Add channel, selecting an installed app, receiving its notification locally, and opening the original notification target from SinglePanel.
