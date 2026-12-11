# Pitch Tuner

A free, browser-based tuner for guitar, bass, ukulele, violin, or a chromatic tuner for any instrument.
It runs entirely on your device: microphone audio is analysed in the browser and never uploaded.

## Features

- Chromatic mode plus presets for guitar (EADGBE), bass (EADG), ukulele (GCEA) and violin (GDAE)
- Tuning meter in cents, with in-tune, sharp and flat states
- Adjustable reference pitch (A4 from 410 to 470 Hz), so you can tune to 432 Hz or other standards
- Tap a string to hear its reference tone
- Median smoothing over recent readings so the needle does not jitter

## Use it

Open the GitHub Pages site, press **Start**, and allow microphone access. Microphone access needs HTTPS or `localhost`.

To run locally:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Files

- `index.html` - page, styles and UI
- `tuner-core.js` - pitch detection (YIN algorithm) and note math, with no DOM code

## Notes on accuracy

Detection works best with one note sounding at a time and a quiet room. Place the phone or laptop close to the instrument. Very low notes (below about 40 Hz) are outside the detection range.
