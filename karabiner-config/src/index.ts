import { execFileSync } from 'child_process'
import { readFileSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import {
  ifApp,
  ifDevice,
  ifVar,
  map,
  mapConsumerKey,
  mapPointingButton,
  mapSimultaneous,
  rule,
  toSetVar,
  writeToProfile,
} from 'karabiner.ts'
import type { BasicManipulatorBuilder, DeviceIdentifier, FromKeyParam } from 'karabiner.ts'

const PROFILE = 'Default'
const RETURN_APP_SWITCHER_VAR = 'return-app-switcher'

const RIVAL_3_WIRELESS: DeviceIdentifier = {
  is_pointing_device: true,
  product_id: 6192,
  vendor_id: 4152,
}

// Karabiner ignores mice unless "Modify events" is enabled for the device, and karabiner.ts
// doesn't manage the profile's `devices` list. Must run before writeToProfile, which reads
// karabiner.json and writes it back asynchronously.
function enableModifyEvents(profileName: string, identifiers: DeviceIdentifier) {
  const path = join(homedir(), '.config/karabiner/karabiner.json')
  const config = JSON.parse(readFileSync(path, 'utf8'))
  const profile = config.profiles.find((p) => p.name === profileName)
  if (!profile) return // writeToProfile reports the missing profile

  const devices = (profile.devices ??= [])
  const sameDevice = (d) =>
    Object.entries(identifiers).every(([key, value]) => d.identifiers?.[key] === value)
  const device = devices.find(sameDevice)
  if (device?.ignore === false) return

  if (device) device.ignore = false
  else devices.push({ identifiers, ignore: false })
  writeFileSync(path, JSON.stringify(config, null, 2))
}

enableModifyEvents(PROFILE, RIVAL_3_WIRELESS)

type AppLauncher = {
  key: FromKeyParam
  label: string
} & ({ app: string } | { shell: string })

const appLaunchers: AppLauncher[] = [
  { key: 1, label: '1Password', app: '1Password' },
  { key: 'a', label: 'Arc', app: 'Arc' },
  { key: 'c', label: 'Chrome', app: 'Google Chrome' },
  { key: 'd', label: 'Dia', app: 'Dia' },
  { key: 'e', label: 'Editor', app: "Cursor" },
  { key: 'f', label: 'Finder', app: 'Finder' },
  { key: 'g', label: 'Git', app: 'Sublime Text' },
  { key: 'l', label: 'Slack', app: 'Slack' },
  { key: 'm', label: 'Mail', app: 'Mail' },
  { key: 'n', label: 'Notion', app: 'Notion' },
  { key: 'p', label: 'Confetti', shell: 'open "raycast://extensions/raycast/raycast/confetti"' },
  { key: 's', label: 'Sublime Text', app: 'Sublime Text' },
  { key: 't', label: 'iTerm', app: 'iTerm' },
  { key: 'v', label: 'Visual Studio Code', app: 'Visual Studio Code' },
  { key: 'w', label: 'WhatsApp', app: 'WhatsApp' },
  { key: 'y', label: 'YouTube Music', app: 'YouTube Music' },
  { key: 'x', label: 'XCode', app: 'XCode' },
]

function toLauncherTarget(builder: BasicManipulatorBuilder, launcher: AppLauncher) {
  return 'app' in launcher ? builder.toApp(launcher.app) : builder.to$(launcher.shell)
}

// After Spotify updates itself in place, the still-running process no longer matches its
// on-disk signature and macOS rejects Apple Events to it (-1743) until Spotify is restarted.
const SPOTIFY_PLAY_PAUSE =
  '/usr/bin/osascript -e \'tell application "Spotify" to playpause\'' +
  ' || /usr/bin/osascript -e \'display notification "Spotify probably updated in the background. Restart it." with title "Spotify play/pause failed"\''

// Update karabiner.json
writeToProfile(PROFILE, [
  rule('Toggle Spotify play/pause').manipulators([
    map('f8').to$(SPOTIFY_PLAY_PAUSE),
    mapConsumerKey('play_or_pause').to$(SPOTIFY_PLAY_PAUSE),
  ]),

  rule('cmd+t to cmd+p in Notion').manipulators([
    map('t', 'left_command')
      .to('p', 'left_command')
      .condition(ifApp('^notion\\.id$')),
  ]),

  rule('Caps Lock → LaunchBar, Return app leader').manipulators([
    map('return_or_enter')
      .toVar(RETURN_APP_SWITCHER_VAR, 1)
      .toIfAlone('return_or_enter')
      .toAfterKeyUp(toSetVar(RETURN_APP_SWITCHER_VAR, 0))
      .parameters({
        'basic.to_if_alone_timeout_milliseconds': 220,
      }),
    map('caps_lock')
      .to('l', ['left_command', 'left_option']),
    ...appLaunchers.map((launcher) =>
      toLauncherTarget(
        map(launcher.key).condition(ifVar(RETURN_APP_SWITCHER_VAR, 1)),
        launcher,
      ),
    ),

    map('caps_lock', 'right_shift')
      .to('k', 'left_command')
      .condition(ifApp('^com\\.linear$')),

    map('caps_lock', 'right_shift')
      .to('l', 'left_command')
      .condition(ifApp('^company\\.thebrowser\\.Browser$')),

    map('caps_lock', 'right_shift')
      .to('l', ['left_command', 'left_option', 'right_shift'])
      .condition(ifApp([
        '^com\\.exafunction\\.windsurf$',
        '^com\\.microsoft\\.VSCode$',
        '^com\\.todesktop\\.230313mzl4w4u92$',
      ]).unless()),

    map('caps_lock', 'right_shift')
      .to('p', ['left_command', 'right_shift'])
      .condition(ifApp([
        '^com\\.exafunction\\.windsurf$',
        '^com\\.microsoft\\.VSCode$',
        '^com\\.todesktop\\.230313mzl4w4u92$',
      ])),

    map('caps_lock', 'right_shift')
      .to('p', 'left_command')
      .condition(ifApp('^dev\\.warp\\.Warp-Stable$')),
  ]),

  rule('Thumbsense').manipulators([
    map('f', { optional: 'any' })
      .toPointingButton('button1')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
    map('d', { optional: 'any' })
      .toPointingButton('button2')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
    map('g')
      .toPointingButton('button1', 'left_command')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
    map('w')
      .to('w', 'left_command')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
    map('v')
      .to('v', 'left_command')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
    map('c')
      .to('c', 'left_command')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
    map('x')
      .to('x', 'left_command')
      .condition(ifVar('multitouch_extension_finger_count_total', 1)),
  ]),

  // Back/forward side buttons, which are easy to press by accident on this mouse.
  rule('Disable Rival 3 Wireless side buttons', ifDevice(RIVAL_3_WIRELESS)).manipulators([
    mapPointingButton('button4', { optional: 'any' }).toNone(),
    mapPointingButton('button5', { optional: 'any' }).toNone(),
  ]),
], {
  'basic.to_delayed_action_delay_milliseconds': 110,
  'basic.to_if_alone_timeout_milliseconds': 109,
  'basic.to_if_held_down_threshold_milliseconds': 110,
})

// ============================================================
// OLD / UNUSED CODE from karabiner.edn (kept for reference)
// ============================================================

// rule('mod-tap layers').manipulators([
//   map('spacebar')
//     .toIfAlone('spacebar')
//     .toIfHeldDown(toSetVar('homerow-mode', 1))
//     .toAfterKeyUp(toSetVar('homerow-mode', 0))
//     .condition(ifVar('tab-mode', 0)),
//
//   map('tab')
//     .toIfAlone('tab')
//     .toIfHeldDown(toSetVar('tab-mode', 1))
//     .toAfterKeyUp(toSetVar('tab-mode', 0))
//     .condition(ifVar('homerow-mode', 0)),
// ]),

// rule('Homerow Mode').manipulators([
//   // modifiers + cut/copy/paste
//   map('f', { optional: 'any' }).to('left_command').toIfAlone('v', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('d', { optional: 'any' }).to('left_option').toIfAlone('c', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('s', { optional: 'any' }).to('left_control').toIfAlone('x', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('a', { optional: 'any' }).to('left_shift').toIfAlone('s', 'left_control').condition(ifVar('homerow-mode', 1)),
//   map('g', { optional: 'any' }).to('left_shift').to('left_control').to('left_option').to('left_command').toIfAlone('d', ['left_control', 'left_shift']).condition(ifVar('homerow-mode', 1)),
//
//   // directional
//   map('i', { optional: 'any' }).to('up_arrow').condition(ifVar('homerow-mode', 1)),
//   map('k', { optional: 'any' }).to('down_arrow').condition(ifVar('homerow-mode', 1)),
//   map('j', { optional: 'any' }).to('left_arrow').condition(ifVar('homerow-mode', 1)),
//   map('l', { optional: 'any' }).to('right_arrow').condition(ifVar('homerow-mode', 1)),
//
//   // editing
//   map('u', { optional: 'any' }).to('delete_or_backspace').condition(ifVar('homerow-mode', 1)),
//   map('o', { optional: 'any' }).to('spacebar').condition(ifVar('homerow-mode', 1)),
//   map('p', { optional: 'any' }).to('delete_forward').condition(ifVar('homerow-mode', 1)),
//
//   // return / escape
//   map('semicolon', { optional: 'any' }).to('return_or_enter').condition(ifVar('homerow-mode', 1)),
//   map('quote', { optional: 'any' }).to('escape').condition(ifVar('homerow-mode', 1)),
//
//   // undo / redo
//   map('h', { optional: 'any' }).to('z', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('n', { optional: 'any' }).to('z', ['left_command', 'left_shift']).condition(ifVar('homerow-mode', 1)),
//
//   // other commands
//   map('slash', { optional: 'any' }).to('slash', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('backslash', { optional: 'any' }).to('backslash', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('t', { optional: 'any' }).to('t', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('e', { optional: 'any' }).to('f', 'left_command').condition(ifVar('homerow-mode', 1)),
//   map('w', { optional: 'any' }).to('w', 'left_command').condition(ifVar('homerow-mode', 1)),
// ]),

// rule('Tab Mode').manipulators([
//   // change app
//   map('l').to('tab', 'left_command').condition(ifVar('tab-mode', 1)),
//   map('j').to('tab', ['left_command', 'left_shift']).condition(ifVar('tab-mode', 1)),
//   map('quote').to('q', 'left_command').condition(ifVar('tab-mode', 1)),
//
//   // change windows
//   map('i').to('grave_accent_and_tilde', 'left_command').condition(ifVar('tab-mode', 1)),
//   map('k').to('grave_accent_and_tilde', ['left_command', 'left_shift']).condition(ifVar('tab-mode', 1)),
//
//   // change tabs
//   map('u').to('left_arrow', ['left_command', 'left_option']).condition(ifVar('tab-mode', 1)),
//   map('o').to('right_arrow', ['left_command', 'left_option']).condition(ifVar('tab-mode', 1)),
//   map('semicolon').to('slash').condition(ifVar('tab-mode', 1), ifApp('^com\\.linear$')),
//   map('semicolon').to('p', 'left_command').condition(ifVar('tab-mode', 1), ifApp('^notion\\.id$')),
//   map('semicolon').to('t', 'left_command').condition(ifVar('tab-mode', 1)),
//   map('y').to('w', 'left_command').condition(ifVar('tab-mode', 1)),
//   map('w').to('w', 'left_command').condition(ifVar('tab-mode', 1)),
//   map('h').to('t', ['left_command', 'left_shift']).condition(ifVar('tab-mode', 1)),
// ]),

// rule('Window Management Mode').manipulators([
//   map('l').to('right_arrow', ['left_control', 'left_option']).condition(ifVar('windowmode', 1)),
//   map('j').to('left_arrow', ['left_control', 'left_option']).condition(ifVar('windowmode', 1)),
//   map('i').to('up_arrow', ['left_control', 'left_option']).condition(ifVar('windowmode', 1)),
//   map('k').to('down_arrow', ['left_control', 'left_option']).condition(ifVar('windowmode', 1)),
//   map('semicolon').to('return_or_enter', ['left_control', 'left_option']).condition(ifVar('windowmode', 1)),
// ]),
