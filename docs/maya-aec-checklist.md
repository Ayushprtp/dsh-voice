# Echo cancellation and barge-in: manual device checklist (Maya patch D2)

**This is a human task.** Automated tests cover the device classification and the barge-in floors only.
Whether the browser's native echo cancellation really removes the AI's voice on a given device can only be
checked by a person speaking next to that device. Fill in one row per device/browser and attach it to the
stage review.

## What the plugin does (for reference)

- Microphone request (in `src/asr.ts`, the `getUserMedia` call in the recorder start):
  `echoCancellation: true`, `noiseSuppression: false`, `autoGainControl: false`, mono. NS and AGC stay off on
  purpose: they are non-linear and would break the linear echo path that both the browser AEC and the
  plugin's own NLMS echo canceller (`src/aec.ts`) assume. Unchanged by D2.
- After the mic opens, the plugin reads `track.getSettings().echoCancellation`. `false` → in `detect` barge-in
  mode, barge-in falls back to manual (hold the mic button / Ctrl), and a console warning is logged.
- D2 (when `deviceTuning` is on: default `auto`, i.e. only when `remoteAsr` is set; the host then sends the
  flag in `/config`): the device is classified from the default
  input/output device labels and the user agent, and barge-in gets stricter floors:

  | Device | Echo gate floor | Speech before barge-in |
  |---|---|---|
  | Headset (any) | none (your setting) | none (your setting) |
  | Desktop / laptop speakers | 8 dB | 0.3 s (3 frames) |
  | Phone (not on a headset) | 9 dB | 0.4 s (4 frames) |
  | Unknown desktop (no labels) | none | none |

  Floors never lower a stricter setting. Labels are empty until the mic was allowed once, so the first
  session on a new browser may classify as "unknown".

## How to run one check (about 5 minutes per row)

1. Open dsh with the telemetry flag on: in the browser console run
   `localStorage.setItem('dsh-voice-mode.telemetry','1')`, reload.
2. Enter voice mode. In the console, find the `enter` debug line: note `device` (e.g. `desktop/speaker`) and
   `echoGateDb`. In Settings → Voice → barge-in, note the device hint text (if any).
3. **Self-interrupt test:** ask for a long answer (e.g. "Explain pay per lead in ten sentences"). Stay silent.
   Pass = the whole answer is read with no barge-in and no "VAD detected speech" flicker.
4. **Barge-in test:** during a long answer, say "ruko" / "stop" at normal volume, three times in three answers.
   Pass = reading stops within about 0.5 s each time.
5. **Office noise test:** with colleagues talking nearby (not to the mic), listen to one long answer.
   Pass = no false barge-in.
6. **Echo in the transcript:** after a barge-in, check that the sent text contains only what you said, not
   words of the AI's answer.

## Results

Fill in: P = pass, F = fail (add a note), n/a = not possible on this device.

| # | Device and browser | Output (headset / speaker) | `device` in log | Native AEC (`echoCancellation`) | 3. No self-interrupt | 4. Barge-in works (x/3) | 5. Office noise | 6. Clean transcript | Tester / date | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Desktop Chrome (Windows) | headset | | | | | | | | |
| 2 | Desktop Chrome (Windows) | laptop / desk speakers | | | | | | | | |
| 3 | Desktop Edge (Windows) | headset | | | | | | | | |
| 4 | Desktop Edge (Windows) | speakers | | | | | | | | |
| 5 | Desktop Chrome (macOS) | AirPods / headset | | | | | | | | |
| 6 | Desktop Chrome (macOS) | MacBook speakers | | | | | | | | |
| 7 | Android Chrome over Tailscale HTTPS | wired / Bluetooth headset | | | | | | | | |
| 8 | Android Chrome over Tailscale HTTPS | phone speaker | | | | | | | | |
| 9 | Android Chrome over Tailscale HTTPS | phone at the ear (earpiece) | | | | | | | | |
| 10 | dsh Desktop | headset | | | | | | | | |
| 11 | dsh Desktop | speakers | | | | | | | | |

## What to do with a failure

| Symptom | First step |
|---|---|
| Self-interrupts on speakers although `device` is `…/speaker` | Raise `echoGateDb` in Settings (the floor is a minimum), or use manual barge-in. Report the row; the floor may need to go up. |
| Self-interrupts and `device` is `…/unknown` | Labels were empty (first use) or not recognised. Reload once after allowing the mic; if still unknown, report the exact device label from `navigator.mediaDevices.enumerateDevices()`. |
| Barge-in too slow on a phone (needs > 1 s) | Report it; the 0.4 s phone floor may be too strict for that device. |
| `echoCancellation` is `false` | The browser could not enable AEC (some Bluetooth profiles, some Linux setups). Use a headset or manual barge-in. |
| AI words appear in the sent text | Echo leaked into the segment. Report the row with the telemetry log. |
