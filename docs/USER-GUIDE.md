# Recording Fixer for Serato DJ: user guide

Recording Fixer finds the recordings Serato DJ made, fixes the ones that Serato never closed properly, lets you trim and join them, and saves the result as AIFF, MP3 or AAC. It is free, open source, and collects nothing about you (see [Privacy](#privacy-and-updates)).

It is not affiliated with or endorsed by Serato.

Contents: [Installing](#installing) · [The first minute](#the-first-minute) · [Repairing](#repairing-a-recording) · [The editor](#the-editor) · [Exporting](#exporting) · [Loudness](#loudness) · [Fades](#fades) · [Playing and audio output](#playing-and-audio-output) · [ffmpeg](#ffmpeg-and-using-your-own) · [Settings](#settings) · [Problems](#when-something-goes-wrong) · [Questions](#questions) · [Contributing](#for-developers)

---

## Installing

**Windows 10 or 11 (64-bit).** Run the `Recording Fixer for Serato DJ_…_x64-setup.exe` from the [Releases page](https://github.com/djryanj/recording-fixer/releases). It installs for your user only (no administrator rights) and adds a Start menu entry. The installer sets up Microsoft's WebView2 if your PC does not have it yet.

**macOS 11 or newer (Apple silicon and Intel).** Open the `.dmg` and drag the app into Applications.

**ffmpeg is included.** MP3 and AAC export use ffmpeg, and a copy comes with the app, so there is nothing else to install. (You can also use your own: see [ffmpeg](#ffmpeg-and-using-your-own).)

**A smaller download without ffmpeg.** Each release also has a file with `no-ffmpeg` in its name: the same app without the ffmpeg copy, a much smaller download. Choose it if you already have ffmpeg, or want to supply your own. Everything works except MP3 and AAC export, which stay switched off until the app finds an ffmpeg (see [ffmpeg](#ffmpeg-and-using-your-own)).

### "Windows protected your PC" / "can't be opened because Apple cannot check it"

Early builds may not be signed with a publisher certificate yet. That makes the system show a warning for any program it has not seen many times; it does not mean the file is damaged. To check you have the real file, compare its SHA-256 with `SHA256SUMS.txt` on the release page:

- Windows: in PowerShell, `Get-FileHash` on the downloaded file, for example `Get-FileHash "$HOME\Downloads\Recording Fixer for Serato DJ_0.1.0_x64-setup.exe"`
- macOS: in Terminal, `shasum -a 256 Recording-Fixer….dmg`

Then:

- **Windows:** in the blue window choose **More info**, then **Run anyway**.
- **macOS:** Control-click (right-click) the app, choose **Open**, then **Open** again. Or: System Settings → Privacy & Security → scroll down → **Open Anyway**.

You only need to do this once.

### Updating and uninstalling

The app tells you when a newer version exists, in a dialog that shows what is new (it never installs anything by itself: **Download…** opens the release page, and you run the new installer over the old one). **Skip this version** stops it announcing that version (a later one is announced again), **Remind me tomorrow** waits a day, and **Turn off update checks** switches the check off. The dialog never opens while you are in the editor or an export is running; it waits. A small "Update available" button stays in the status bar either way, and brings the dialog back. To uninstall use Windows' Apps list, or drag the app to the Bin on macOS. Your recordings are never touched by either.

---

## The first minute

Start the app. It lists the recordings in Serato's folders, newest first:

- `Music\_Serato_\Recording`: sets Serato saved when you stopped recording normally.
- `Music\_Serato_\Recording temp`: recordings Serato was still writing. If Serato closed or crashed first, they stay here and usually need repair.
- A `_Serato_` folder on an external drive, if there is one.

Use **+ Add folder…** for anywhere else, and tick or untick the folders under **Show recordings from**. The list updates when you come back to the window, or press **Rescan**.

Each row shows a **status**:

| Status                       | Meaning                                                                     | What you can do                                                          |
| ---------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **OK**                       | The file is fine.                                                           | Play, edit, export.                                                      |
| **Needs repair**             | Serato never wrote the length into the file header. The audio is all there. | Repair it, or export it straight away (the editor can read it as it is). |
| **In use**                   | Serato may still be recording it (it is open, or was just changed).         | Nothing. The app will never touch a file Serato might be writing.        |
| **Unreadable / Unsupported** | Not an AIFF file the app understands.                                       | Nothing.                                                                 |

Click ▶ on a row to listen to the whole file. **Space** plays and pauses.

![The recording list. Two files are ticked; one in Recording temp needs repair](images/list.png)

---

## Repairing a recording

Select the file(s) marked **Needs repair** and press **Repair…**. You choose:

- **Save a repaired copy** (recommended). A new file `name (fixed).aif` appears next to the original, which is left exactly as it was.
- **Fix in place.** Quicker and needs no extra disk space. The original header is first saved as `name.aif.hdrbak`, so it can be undone.

![Choosing how to repair: a copy next to the original, or in place](images/repair.png)

The repair only writes three numbers into the file's header; it does not re-encode anything, so it is lossless and takes a moment even for a 3 GB set.

You do not have to repair a file before editing or exporting it.

---

## The editor

Select one or more recordings and press **Edit & export…**. The editor shows every selected recording as a **clip** on a waveform timeline, in the order they were recorded. Nothing is changed in your files: the editor only keeps a list of what to include, and nothing is written until you export.

![The editor: the waveform timeline with the clip below it, and the export settings on the right](images/editor.png)

### Moving around

- **Click** the waveform (or the ruler) to put the playhead there; if the audio is playing it carries on from that point. **Space** plays and pauses.
- **Drag across** a waveform to zoom to that stretch. **Ctrl + mouse wheel** zooms at the pointer, the wheel scrolls, **Fit** shows everything. You can zoom right down to single samples.
- Arrow keys move the playhead by a few pixels of the timeline, so a press is a big step when zoomed out and shrinks as you zoom in, down to a single sample when zoomed right in (hold **Shift** for ten times as far, **Alt** for a tenth, **Ctrl** for exactly one sample).
- Zooming (the **+** and **−** buttons and keys, a pinch, or Ctrl+wheel) keeps the playhead in the middle of the view. Drag across a waveform to zoom to just that stretch instead.

### Cutting

| To…                                 | Do this                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Trim** the start or end of a clip | Drag its edge, or **Trim start here** / **Trim end here** at the playhead.                       |
| **Split** a clip in two             | Put the playhead where you want the cut and press **Split at playhead** (`S`).                   |
| **Cut a section out**               | Split at the start, split at the end, then select the middle piece and **Remove** it (`Delete`). |
| **Undo / redo** an edit           | **Undo** and **Redo** buttons, or `Ctrl+Z` and `Ctrl+Shift+Z` (`Ctrl+Y`). Covers split, trim, remove and reorder. |
| **Reorder** clips                   | Drag the clip by its name bar at the top.                                                        |
| Type an exact position              | Edit the time fields, or enter `#12345` for sample number 12345.                                 |

What you hear in the editor is what you have cut.

### One file or many

Choose **Combine into one file**, or **One file per clip**, which is handy for turning a long set into separate tracks.

Clips you combine must have the same sample rate, bit depth and number of channels (resampling is not built yet). The editor tells you if they do not match.

---

## Exporting

Press **Export**. The settings are in tabs on the right of the editor, and the app remembers what you chose last time.

### Format & quality

| Format         | Good for                                          | Notes                                                                                                                                                                                                |
| -------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AIFF**       | An exact, lossless copy; further editing.         | Large. A single AIFF cannot be bigger than 4 GB (about 6 hours of CD-quality stereo); the app warns you. No tags.                                                                                    |
| **MP3**        | Sharing and phones; works everywhere.             | **Constant** (CBR, 320 kbps is the safe choice), **Variable** (VBR, V0 is the best quality for its size) or **Average** (ABR). ID3 tags version 2.3 (most compatible) or 2.4, optionally also ID3v1. |
| **AAC** (.m4a) | Same quality as MP3 in less space; Apple devices. | Constant or variable quality. On a Mac the encoder is Apple's own; on Windows see [Apple's AAC encoder](#apples-aac-encoder-windows-optional).                                                       |

![The Format & quality tab with MP3 chosen](images/format.png)

The estimated size is shown under the options.

### Loudness and fades

Two more tabs: [Loudness](#loudness) and [Fades](#fades), described below.

### Name, folder & tags

- **File name**: a template such as `{date} {time} - {name}`. The placeholders are `{name}` `{date}` `{time}` `{clock}` `{datetime}` `{year}` `{n}` `{n2}` `{count}` `{ext}` `{quality}`. Date and time come from the recording itself, not from today. The preview below shows the result for each file. The same placeholders work in the tag fields.
- **Folder** to save into (it defaults to the recording's folder). Existing files are never overwritten: a number is added to the name instead.
- **Tags** (MP3 and AAC): title, artist, album, album artist, genre, date, track and comment.
- **Cover art** (MP3 and AAC): choose a JPEG or PNG (up to 8 MB) and it is embedded as is, as the front cover, in every file of that export. It is not remembered for the next export, since it belongs to one album or set. AIFF has no standard place for cover art, so it is not offered there.

Progress is shown at the bottom of the window, with **Cancel**. A cancelled or failed export leaves no half-written file behind. When it finishes there is a **Show** button that opens the folder.

---

## Loudness

DJ sets recorded from Serato are often quiet, and uneven: a beatmix, where two tracks play at once, is louder than a single track, and now and then one track was simply played at a lower level than the rest. The **Loudness** tab fixes that on export, as part of the same step as the conversion. It is **off** unless you choose it, and when off the audio is exported exactly as recorded.

![The Loudness tab: a target of -14 LUFS, and under the waveform the loudness graph with the target as a dashed line](images/loudness.png)

### The choices

- **Leave as recorded**: no change.
- **Match a loudness**: brings the whole set to a target loudness. **−14 LUFS** is the usual level for streaming services; **−16** is quieter, **−11** louder. (LUFS is the standard unit of perceived loudness; more negative is quieter.)
- **Raise to a peak limit**: one steady change in volume so that the highest peak just reaches the limit (for example −0.1 dB). Nothing else is altered.

For _Match a loudness_ you also choose:

- **Evening out**: _None_ applies one volume change to the whole set. _Gentle_, _Medium_ (recommended) and _Strong_ also turn down the stretches that are much louder than their surroundings and turn up the stretches that are much quieter, by a fraction of the difference. A breakdown that is quiet on purpose is left alone, and so is the slow build of a set, so the shape of your set survives.
- **Peak limit** (a "true peak" in dBTP): nothing will go above this. A limiter catches the occasional peak that would otherwise exceed it. **−1 dBTP** is a good value, especially for MP3 and AAC, which can overshoot a little when they are encoded.

The result keeps the recording's own bit depth: 16-bit stays 16-bit (with a tiny amount of dither added, which is the standard way to do this cleanly).

### Seeing and hearing it first

With the Loudness tab open, a **graph appears under the waveform**: the loudness over time as recorded (grey) and, once you choose a mode, what it will be afterwards (amber), with the target as a dashed line. You can see the beatmixes that stick out and the tracks that are too quiet.

And you can **hear it**: with _Hear this when playing in the editor_ ticked, playing (and seeking anywhere) in the editor is processed the same way as the export will be. Untick it to compare with the original. It is accurate to about half a LU; the export makes one more check pass to land exactly on the target.

The first time a recording is used, it has to be measured from start to end: about 12 seconds for a three-hour set. The graph fills in as that happens, a progress bar shows how far it has got, and the original keeps playing until it finishes. It is remembered afterwards, even when you restart.

When an export finishes, the message under the file name says what happened, for example _"Loudness −14.0 LUFS (was −19.6), peak −1.0 dBTP; the limiter averaged 0.0 dB and reached 4.4 dB at most."_

### A word on how far to push it

A set that is already loud has little room. If the message shows the limiter averaging more than about 1–2 dB, the target is high for this material and it will start to sound squashed: choose a lower target. Recordings that have already been clipped by Serato cannot be repaired by any limiter.

---

## Fades

![The Fades tab with a 2 second fade in and a 5 second fade out; the timeline shows both over the waveform](images/fades.png)

The **Fades** tab adds a fade in at the start and a fade out at the end of each exported file, in seconds, for every format. A set that stops abruptly (or starts mid-track) sounds finished with a few seconds of fade. The timeline shows the fades as dimmed ramps over the waveform. Fades are applied on export; they are not played in the editor.

---

## Playing and audio output

**Output** (in the bar at the bottom) chooses where the sound goes. Devices are grouped by how they talk to the system:

- **ASIO**: low-delay drivers, which is what DJ interfaces such as the Pioneer DJM-S7 and DDJ-SX provide. You can pick which pair of channels to play on (for example 3–4 for a booth output) and a buffer size. Most ASIO drivers serve only one program at a time, so if a device will not open, close Serato (or choose another output); the app shows the driver's own message.
- **WASAPI** (Windows) or **CoreAudio** (macOS): the normal system output.

Your choice is remembered. If that device is gone next time, the app uses the system default. Recordings are resampled while playing if the device wants a different rate; exports are never resampled.

### Apple's AAC encoder (Windows, optional)

On a Mac, AAC uses Apple's high-quality encoder automatically. On Windows it is available if you have **iTunes** installed (Apple does not offer the encoder on its own): the app finds it there and uses it by itself. You can see what it found under Settings → ffmpeg → AAC. Without it, a good built-in encoder is used instead.

---

## ffmpeg, and using your own

**ffmpeg** is a free, widely used audio converter. The app runs it in the background to make MP3 and AAC files (and, when Apple's encoder is used on Windows, to pack its output into an `.m4a`). You never open it yourself. Repairing, playing, editing and saving as AIFF do **not** use it.

### Which one is used

The app looks in this order and uses the first it finds:

1. **The one you chose** in Settings → ffmpeg (see below).
2. **The copy that came with the app**, which sits in the app's own folder. It is an LGPL build with MP3 (LAME) and AAC encoders, and on macOS Apple's AAC encoder as well.
3. **One on your system path**, for example one installed with a package manager.

Settings → ffmpeg shows what was found: its version, where it lives, whether it can make MP3, and the AAC encoders it has, best first (Apple's, then Fraunhofer's, then ffmpeg's own, then Windows'). The "best" one is used unless you pick another under **AAC** in the export settings.

### If you installed the version without ffmpeg

Settings → ffmpeg says **Not found**, the Settings button shows "needs ffmpeg", and MP3 and AAC are switched off. Nothing else is affected: repairing, playing, editing, loudness, fades and AIFF export all work. To switch MP3 and AAC on:

- **Windows:** `winget install Gyan.FFmpeg` in a terminal, or download a build from the [ffmpeg download page](https://ffmpeg.org/download.html).
- **macOS:** `brew install ffmpeg` (with [Homebrew](https://brew.sh/)), or download a build.

Then reopen Settings: a program on your system path is found automatically. If you put it somewhere else, use **Choose a different ffmpeg…**.

### Why use your own

- You want an AAC encoder the included build cannot ship: **`libfdk_aac`** (Fraunhofer) is not allowed in a freely redistributable build, but if _your_ ffmpeg has it the app finds it and offers it.
- You prefer a newer or differently built ffmpeg, or one you already keep up to date.
- On Windows, you want to check a problem against a known ffmpeg.

### How

1. **Settings → ffmpeg → Choose a different ffmpeg…** and pick the program itself: `ffmpeg.exe` on Windows, `ffmpeg` on a Mac (not a folder, and not `ffprobe` or `ffplay`).
2. The status updates at once. Check it says **Found**, shows your version, and that **MP3** and **AAC** are ticked as available.
3. Your choice is remembered. **Use the automatic one** goes back to the included copy.

Your ffmpeg needs, for MP3, an encoder called **`libmp3lame`**, and for AAC at least one AAC encoder (ffmpeg's built-in `aac` is in every normal build). Most full builds have both (a minimal one may not). The [ffmpeg download page](https://ffmpeg.org/download.html) lists where to get builds. To see what yours has, run this in a terminal:

```
ffmpeg -hide_banner -encoders
```

and look for `libmp3lame` and for lines that mention `aac` (for example `aac`, `aac_at`, `libfdk_aac`).

If the file you chose is moved or deleted, the app quietly falls back to the included copy, then to the system path. If MP3 or AAC is greyed out in the export settings, the ffmpeg in use lacks that encoder: open Settings and use the automatic one.

The included ffmpeg is separate software under its own licence (LGPL); its exact build is listed in the app's folder in `FFMPEG-BUILD.txt` and in [THIRD-PARTY.md](THIRD-PARTY.md). If you supply your own, its licence terms are yours to follow.

---

## Settings

![The Settings window](images/settings.png)

The **⚙ Settings** button holds:

- **Default export**: the format, quality, fades and loudness that a new export starts with.
- **ffmpeg**: shows which ffmpeg is used and where it was found. The one included with the app is used unless you point the app at another with **Choose a different ffmpeg…**: see [ffmpeg](#ffmpeg-and-using-your-own).
- **Playback**: opens the audio output window.
- **Updates and privacy**: whether the app looks for a newer version at start-up, a **Check now** button (which overrides an earlier skip or "remind me"), and, if you skipped a version, a button to stop skipping it.
- **Troubleshooting**: **Show log file**, **Copy log to clipboard** and **Debug mode**.
- **About**: the version, licence and a link to report a problem.

The colour theme (Auto, Dark or Light) is the button next to Settings.

![The same recording list in the light theme](images/list-light.png)

---

## Privacy and updates

The app collects nothing, ever: no usage statistics, no crash reports, no account. Your recordings and their names never leave your computer. The full statement is in [PRIVACY.md](../PRIVACY.md).

The one thing it can do online is ask GitHub whether a newer version exists: a plain web request with no identifier, at most once a day, which you can turn off in Settings. It never downloads or installs anything on its own.

---

## When something goes wrong

**The app keeps a log** of what it did and any errors, on your computer only. Settings → Troubleshooting → **Show log file** opens its folder; **Copy log to clipboard** copies the end of it so you can paste it into a bug report. It can contain the names of the recordings you worked with, so have a look before you share it. (On Windows the folder is `%LOCALAPPDATA%\com.ryanjjacobs.recording-fixer\logs`.)

**Debug mode** (Settings → Troubleshooting) is for tracking down a problem, usually only when the project maintainers ask for it. While it is on, the log gets much more detail (audio devices and formats, what each folder scan found, how long slow steps took, ffmpeg's settings and output, and a short trail of what you did) and a small green panel at the bottom-left of the window lists the touch, touchpad and mouse-wheel events the app receives; do the thing that fails, then use **Copy log to clipboard** and send it with your report. It stays on until you turn it off, and the log grows rapidly while it is on, so only turn it on when absolutely required and turn it off afterwards.

**Report a problem** with the button in Settings → About (or the link at the bottom of the window): [github.com/djryanj/recording-fixer/issues](https://github.com/djryanj/recording-fixer/issues). Say what you did, what you expected, and what happened, and attach the log.

| Problem                                              | Try                                                                                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| A file says **In use**                               | Close Serato (or wait: it was changed in the last few minutes). The app will not touch it until Serato is done.                              |
| A recording is missing from the list                 | Is its folder ticked under **Show recordings from**? Add the folder with **+ Add folder…**, then **Rescan**.                                 |
| MP3 or AAC is greyed out                             | Open Settings → ffmpeg. The included ffmpeg should be found automatically; if you pointed the app at another one, **Use the automatic one**. |
| The output device will not open                      | Close Serato or other audio programs that hold the device (especially ASIO), then choose it again in **Output**.                             |
| No sound                                             | Check **Output** shows the device you expect and that the volume slider is up.                                                               |
| Export says it is over 4 GB                          | AIFF cannot hold that much. Choose MP3 or AAC, or export one file per clip.                                                                  |
| The first waveform of a very long file takes a while | It is built once, from the start, and you can see it grow. Afterwards it is cached.                                                          |
| The window is blank                                  | Please report it with the log. Restarting the app often clears it.                                                                           |

---

## Questions

**Does it change my original recordings?** No. Repair makes a copy by default (and in-place repair keeps a backup of the header). Editing is a list of instructions until you export, and exports are always new files.

**Is anything uploaded?** No. See [Privacy](#privacy-and-updates).

**Why does a repaired file open everywhere now?** Serato writes placeholders for the file's length at the start of a recording and fills them in when you stop. If Serato exits first, the audio is complete but the placeholders stay at zero and players see an empty file. The repair fills in the three numbers; see [ANALYSIS.md](ANALYSIS.md) for the details.

**Can it use VST/AU plug-ins?** No, and this is not planned. The loudness tab covers the usual "make the set loud and even" job without one.

**Which licence is it under?** GNU GPL v3 or later. See [LICENSE](../LICENSE) and [THIRD-PARTY.md](THIRD-PARTY.md) for the components included, such as ffmpeg.

---

## For developers

Want to fix something, add a feature, or just build it yourself? Everything you need is in the repository: [CONTRIBUTING.md](../CONTRIBUTING.md) explains how to propose changes (issues, branches, pull requests, what the checks are and how to run them), and the developer setup (installing the tools, `just` commands, tests) is in the [README](../README.md#developer-setup). The design notes are in [ANALYSIS.md](ANALYSIS.md) and the loudness feature in [MAXIMIZER.md](MAXIMIZER.md). Please read [PRIVACY.md](../PRIVACY.md) before adding anything that touches the network: the app collects nothing and that is a promise.
