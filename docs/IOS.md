# Tidy Isles on the iPhone App Store

How to ship the web game as an iPhone app with [Capacitor](https://capacitorjs.com). Nothing of it is in the repository
yet beyond the seam it plugs into (`src/core/platform.ts`): no `ios/` project, no Capacitor packages. Building needs a
Mac, and shipping needs an Apple Developer account.

**How far to trust this page.** Written in December 2026 against Capacitor 9.2 (its published packages and their
source), its plugins' READMEs, and Apple's developer pages. The code below type-checks against those packages. **None of
it has run on an iPhone or a simulator.** Section 13 lists what could not be verified and has to be tried on a device.

## 1. What the app is

The same `dist/`, served from inside the app bundle to a full-screen `WKWebView`. No server, no account, no network
use. The web version stays as it is; the native parts arrive through `installNativePlatform()`:

| The game asks for | Web today | iPhone app |
|---|---|---|
| `playHaptic(kind, pattern)` | `navigator.vibrate` (does nothing on iPhone) | Taptic engine |
| `scheduleAppNotification` / `cancelAppNotification` | not possible | delivered with the app closed |
| `showAppNotification`, `notificationPermission`, `requestNotificationPermission` | service worker notification | local notification |
| `setAppBadge` | Badging API | needs a badge plugin (section 7) |
| `exportTextFile` | share sheet or download | share sheet |
| `mirrorSave` / `readSaveMirror` | nothing | second copy of the save in the app's folder |
| `onAppPause` / `onAppResume` | `visibilitychange`, `pagehide`, `pageshow` | the app's own pause and resume as well |

`isNativeApp()` is true once the shell is installed: no service worker is registered (`src/core/pwa.ts`) and Settings
stops offering "Add to Home Screen".

## 2. Setting up

Needs: Xcode 27 or newer and Node 24 or newer for Capacitor 9 iOS work (CI and the web build are fine on Node 22). The app runs
on iOS 16 and newer. Dependencies come through Swift Package Manager; CocoaPods is not needed.

```bash
npm i @capacitor/core @capacitor/app @capacitor/haptics @capacitor/local-notifications @capacitor/filesystem @capacitor/share
npm i -D @capacitor/cli @capacitor/ios @capacitor/assets
npm run build && npx cap add ios     # once; commit ios/
npm run build && npx cap sync ios    # after every web change
npx cap open ios
```

`capacitor.config.ts`:

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.tidyisles', // yours, and final: it cannot change after the first release
  appName: 'Tidy Isles',
  webDir: 'dist',
  backgroundColor: '#fdf6e9',
  ios: { contentInset: 'never', scrollEnabled: false, zoomEnabled: false, allowsLinkPreview: false },
  plugins: { LocalNotifications: { presentationOptions: ['banner', 'list'] } }
};
export default config;
```

- **Never change `appId`, `server.hostname` or `ios.scheme`/`server.iosScheme` after release.** The page's origin
  (`capacitor://localhost` by default) is the key to its storage: a new origin starts with an empty island.
- Do not set `server.url`: loading the game from a website is what review guideline 4.2 is about, and it breaks offline.
- `backgroundColor` should equal the splash colour in `index.html`.

## 3. The shell

`src/native/ios.ts` (new, only reached in the native app):

```ts
import { App } from '@capacitor/app';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { emitAppPause, emitAppResume, emitNotificationOpen, installNativePlatform, type HapticKind, type NotifyPermission } from '../core/platform';

const MIRROR = { path: 'Tidy Isles backup.json', directory: Directory.Documents, encoding: Encoding.UTF8 } as const;

/** The plugin wants a number; the game names notifications by text. The same text always gives the same number. */
const idOf = (tag: string) => [...tag].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

const HAPTICS: Record<HapticKind, () => Promise<void>> = {
  tick: () => Haptics.impact({ style: ImpactStyle.Light }),
  select: () => Haptics.impact({ style: ImpactStyle.Medium }),
  success: () => Haptics.notification({ type: NotificationType.Success }),
  big: () => Haptics.impact({ style: ImpactStyle.Heavy }),
  error: () => Haptics.notification({ type: NotificationType.Error })
};

export async function installIos(): Promise<void> {
  const asPermission = (display: string): NotifyPermission => (display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default');
  let permission = asPermission((await LocalNotifications.checkPermissions()).display);

  installNativePlatform({
    haptic: (kind) => {
      void HAPTICS[kind]().catch(() => undefined);
      return true;
    },
    storagePersisted: () => Promise.resolve(false),
    mirrorSave: async (data) => void (await Filesystem.writeFile({ ...MIRROR, data })),
    readSaveMirror: async () => {
      const { data } = await Filesystem.readFile(MIRROR);
      return typeof data === 'string' ? data : null;
    },
    exportFile: async (name, text) => {
      const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
      try {
        await Share.share({ title: name, files: [uri] });
        return 'shared';
      } catch {
        return 'cancelled';
      }
    },
    notifications: {
      permission: () => permission,
      request: async () => (permission = asPermission((await LocalNotifications.requestPermissions()).display)),
      show: async (n) => {
        await LocalNotifications.schedule({ notifications: [{ id: idOf(n.tag), title: n.title, body: n.body }] });
        return true;
      },
      schedule: async (n) => {
        await LocalNotifications.schedule({ notifications: [{ id: idOf(n.tag), title: n.title, body: n.body, schedule: { at: new Date(n.at) } }] });
        return true;
      },
      cancel: async (tag) => void (await LocalNotifications.cancel({ notifications: [{ id: idOf(tag) }] }))
    }
  });

  await App.addListener('pause', emitAppPause);
  await App.addListener('resume', () => {
    void LocalNotifications.checkPermissions().then((p) => (permission = asPermission(p.display)));
    emitAppResume();
  });
  await LocalNotifications.addListener('localNotificationActionPerformed', emitNotificationOpen);
}
```

It must be in place before the game boots, and the web bundle must not carry it. In `src/core/main.tsx`, before
anything else runs:

```ts
if ('Capacitor' in window) await import('../native/ios').then((m) => m.installIos());
```

Capacitor's bridge defines `window.Capacitor` before the page's scripts start. If `installIos()` throws, catch it and boot
anyway: every part of the seam falls back to the browser behaviour.

`storagePersisted` answers `false` on purpose: it is the honest answer (section 4).

## 4. The save

**Web storage in the app is not a safe place on its own.** Capacitor's storage guide says that IndexedDB and local storage in
the web view must be considered transient, because the system may reclaim them when the device is short of space. So:

1. IndexedDB stays the live save. Nothing about `src/core/save.ts` changes; its worker, journal and backups all apply.
2. Each time the app leaves the screen with changes since the last copy, `mirrorSave` gets the whole save as text and the
   shell writes it to the app's Documents folder. Documents is not purged by the system and is part of the device's backup.
3. At boot, only when IndexedDB and the journal hold no usable save, `readSaveMirror` is asked for that copy, and the
   player is told their island was brought back. A copy from a newer version is refused, like any save.

iOS gives an app only a short time after it leaves the screen, and a two-year save is 4.3 MB of text: measure this first.
If the copy can be cut off half-way, have the shell write to a second file and rename it. A damaged copy is ignored at boot.

**A crash of the web content process** (memory pressure is the usual cause) is handled by Capacitor: it resets its
bridge and reloads the page. The save is then at most the last write behind; the browser tests kill the renderer in the
middle of a write to check that what remains is whole.

**Leaving the app.** `pause` reaches `emitAppPause()`, which takes the same path as `pagehide`: a journal in local storage at
once, and a direct write of the whole save behind it. Do not start a background task for it.

**Moving from the web version.** The home-screen web app and the App Store app do not share storage. The way across is
Export save in one and Import save in the other. Say so in the App Store description and in the web app when the native
app is released.

**Files app (optional).** Setting `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` to `YES` makes the
Documents folder, and so the backup file, visible under "On My iPhone". Capacitor's Filesystem README asks for both.

## 5. Service worker and updates

The files are in the bundle, so there is nothing to precache and the app starts offline by definition. Service workers
are not registered in the native app. Updates come from the App Store only. Do not add a "live update" service: this game does
not need one, and guideline 2.5.2 wants apps to be self-contained.

`dist/sw.js` and `dist/manifest.webmanifest` still end up in the bundle and do nothing.

The security headers of `vercel.json` are not sent inside the app. If the policy is wanted there, a build step has to
write it into a `<meta http-equiv="Content-Security-Policy">` tag and Capacitor's injected scripts must be tested
against it.

## 6. Sound

- The game makes all sound with Web Audio after the first touch. Capacitor's view controller already allows inline
  playback and playback without a gesture; the game's unlock on first touch stays and is harmless.
- **Silent switch.** For a cosy game the switch should win, and other people's music should keep playing underneath.
  That is `AVAudioSession` category `ambient`, which Apple documents as silenced by the switch and by locking the
  screen and as mixing with other audio. Capacitor's core does not touch the audio session, so set it in the native project at
  launch:

  ```swift
  import AVFoundation
  try? AVAudioSession.sharedInstance().setCategory(.ambient)
  ```

  Whether the web view keeps to the app's category or sets its own has to be heard on a device.
- **Interruptions** (a call, Siri, an alarm) move the audio context to `suspended` or `interrupted`. The engine
  (`src/juice/audio/engine.ts`) watches the state, resumes when it can and otherwise at the next touch, and drops sounds that
  would arrive late.
- Do not enable the audio background mode: nothing should play once the app is left.

## 7. Touch feedback, notifications, badge

**Haptics.** The game has five kinds (`HapticKind`); the shell maps them as in section 3. Taps use impacts, results use
the notification types. The Vibration switch in Settings keeps working because the callers check it first.

**Local notifications** are the real gain over the web version, which can only remind while it is open.

- Permission is asked when the player switches reminders on, never at launch.
- Schedule on `onAppPause` and when a due time changes: one notification per task with a due time, plus the good-morning
  note. Cancel by the same `tag` when the task is done, deleted, moved or snoozed. This is work for
  `src/ui/reminders.ts`: it only shows notifications today.
- iOS keeps only a limited number of pending notifications per app, commonly given as 64. Schedule the next few dozen,
  soonest first, and refill on every resume.
- Times are absolute dates: after a time-zone change, reschedule on resume.
- Opening one arrives as `localNotificationActionPerformed` and goes to `emitNotificationOpen()`, which opens the quest log.
- These are not push notifications: no entitlement, no server, no certificate.

**Badge.** None of the plugins above sets the icon's number by itself (a scheduled notification can carry one). Either
add a small Swift plugin around `UNUserNotificationCenter.setBadgeCount`, or leave `setBadge` out at first.

## 8. Screen, keyboard, gestures

- **Safe areas.** `index.html` has `viewport-fit=cover` and the interface uses `env(safe-area-inset-*)`. With
  `contentInset: 'never'` the page gets the whole screen and the insets, as in the home-screen web app.
- **Status bar.** The world runs behind it. Choose the text colour that reads on the sky, once, with
  `UIStatusBarStyle` in `Info.plist`, or with `@capacitor/status-bar` if it should follow day and night.
- **Keyboard.** Without the keyboard plugin nothing is resized by Capacitor and the game's own handling applies: it
  follows `visualViewport` and lifts sheets by `--kb-inset`. If the plugin is added for its events, set
  `resize: 'none'`; in `native` mode the view shrinks as well and the sheet would be lifted twice.
- **Zoom and bounce.** Capacitor switches off bouncing and, by default, pinch zoom of the page. The game's own pinch
  works on pointer events.
- **Back swipe.** `WKWebView` has it off unless `allowsBackForwardNavigationGestures` is set. Leave it off: the game
  has no page history.
- **The home indicator** competes with the joystick at the bottom edge. Override
  `preferredScreenEdgesDeferringSystemGestures` to return `.bottom` in a `CAPBridgeViewController` subclass if thumbs trigger it.
- **Orientation and iPad.** The layout works in both. iPadOS 26 places window controls over the top left corner;
  an iPhone-only first release avoids that and the iPad screenshots.
- **Frame rate.** Animation in a web view is expected at 60 Hz. The game's frame governor caps the idle world at about 30.

## 9. Share target and shortcuts

The web app's manifest has two shortcuts and a share target. iOS reads neither from the bundle.

- **Home-screen quick actions** ("Add a task", "Quest log"): `UIApplicationShortcutItems` in `Info.plist`; the
  app's scene delegate passes the choice on.
- **Share sheet**: needs a Share Extension, a second small target in Swift with an App Group for handing over the text.
- Both should end in the web app as the same thing: a URL such as `tidyisles://add?text=…` that `appUrlOpen` turns into the
  query parameters `src/ui/launch.ts` already understands. Leave both for a second release.

## 10. Icon and splash

- `@capacitor/assets` generates all sizes from an icon of at least 1024 px and a splash of at least 2732 px.
  `scripts/gen-icons.mjs` draws the icon at any size, so let it write a 1024 px one: square, opaque, no rounded corners
  (the system rounds them).
- Dark and tinted icon variants are optional. Without them the system derives its own.
- Make the launch screen the same plain colour as the splash in `index.html`, so that the change from one to the other
  is invisible. With `@capacitor/splash-screen`, hide it when the interface is drawn.

## 11. Privacy

- **Privacy manifest** (`PrivacyInfo.xcprivacy` in the app target). The game collects nothing and tracks nobody:
  `NSPrivacyTracking` false, no tracking domains, no collected data types. Using the Filesystem plugin needs a declared reason:

  ```xml
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array><string>C617.1</string></array>
    </dict>
  </array>
  ```

  Adding `@capacitor/preferences` would need `NSPrivacyAccessedAPICategoryUserDefaults` with `CA92.1` too.
- **App Privacy answers** in App Store Connect: "Data Not Collected". True only while there are no analytics, no crash
  reporter and no server.
- **A privacy policy is required even so** (guideline 5.1.1(i)): a link in App Store Connect and one inside the app. It
  does not exist yet. A short page and a row in Settings are enough.
- Local notifications need no usage description in `Info.plist`. Camera, photos, location and tracking are not used, so
  their keys must not appear.
- Export compliance: the app has no encryption of its own; `ITSAppUsesNonExemptEncryption` = `NO` in `Info.plist` skips the
  question at each upload.

## 12. App review

- **4.2 Minimum functionality.** The risk for any web view app is being judged a repackaged website. In favour: it is a complete game, works in
  flight mode, and has haptics, scheduled reminders and share-sheet export. Ship those in the first version, and say in
  the review notes that everything runs on the device.
- **No account:** say so in the review notes, so the reviewer does not look for a login. There is no account to delete either.
- **2.5.2:** no code is downloaded.
- **4.5.4** is about push; keep reminders gentle, opt-in and free of advertising anyway.
- **Payments:** coins are earned and never sold. If that ever changes, they must be In-App Purchases.
- **2.3.3:** screenshots must show the game in use, not a title card.
- **Reset** exists in Settings, which answers "how do I delete my data".
- **SDK:** since 28 April 2026 uploads must be built with Xcode 26 or newer and the iOS 26 SDK. Capacitor 9 asks for more anyway.

Order of work: seam call sites (docs/CONTRACTS.md §10) → shell and mirror → a week on real devices through
TestFlight with the list below → scheduled reminders → privacy page → submission.

## 13. Not verified: try these on a device

The WebKit site was not reachable while this was written, so claims about WebKit rest on bug reports or on general knowledge, not on its documentation.

| Claim or question | Based on | How to check |
|---|---|---|
| Service workers do not work on `capacitor://` pages | WebKit bug 206741 | not needed: the app does not register one |
| The save worker (a module worker) starts on `capacitor://` | nothing | finish a task, read `saveStats`; if it fails, the game writes on the main thread, so only smoothness is at stake |
| Web Audio is silent with the switch on; `navigator.audioSession.type = 'playback'` changes that | forum and bug reports | listen, with each audio session category |
| Sound comes back after a call, Siri, an alarm, headphones | bugs 237322, 261554 and others | do each of them |
| How soon, if ever, the system clears the web view's storage | Capacitor's guide only | fill the phone; at least delete the web data and see the mirror restore |
| The home-screen web app is exempt from the seven-day storage limit of Safari | widely reported | use it, leave it for ten days |
| Web storage quota in an app | nothing | import a two-year save, export it again |
| 64 pending notifications | widely reported | schedule 70, list what is pending |
| Time available to save after `pause` | nothing | lock the phone right after finishing a task, then kill the app |
| Memory limit of the web view with eight islands visited | nothing | sail for ten minutes on the oldest supported iPhone, watch for reloads |
| Joystick against the home indicator; keyboard following with `visualViewport`; frame rate and heat | nothing | play |
