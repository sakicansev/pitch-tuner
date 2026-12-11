// Pitch-detection and note math for the tuner. No DOM access, so it can be tested in Node.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TunerCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  // Standard string tunings (low to high), as MIDI note numbers.
  const INSTRUMENTS = {
    chromatic: { label: "Chromatic", strings: null },
    guitar: { label: "Guitar (EADGBE)", strings: [40, 45, 50, 55, 59, 64] },
    bass: { label: "Bass (EADG)", strings: [28, 33, 38, 43] },
    ukulele: { label: "Ukulele (GCEA)", strings: [67, 60, 64, 69] },
    violin: { label: "Violin (GDAE)", strings: [55, 62, 69, 76] },
  };

  function midiToFreq(midi, a4) {
    return a4 * Math.pow(2, (midi - 69) / 12);
  }

  // Convert a frequency to the nearest note, with the deviation in cents.
  function freqToNote(freq, a4) {
    const midiFloat = 69 + 12 * Math.log2(freq / a4);
    const midi = Math.round(midiFloat);
    const cents = Math.round((midiFloat - midi) * 100);
    const name = NOTE_NAMES[((midi % 12) + 12) % 12];
    const octave = Math.floor(midi / 12) - 1;
    return { midi, name, octave, label: name + octave, cents };
  }

  // Pick the instrument string closest in pitch to the detected frequency.
  function nearestString(freq, a4, strings) {
    let best = null;
    for (const midi of strings) {
      const target = midiToFreq(midi, a4);
      const cents = 1200 * Math.log2(freq / target);
      if (!best || Math.abs(cents) < Math.abs(best.cents)) {
        const n = freqToNote(target, a4);
        best = { midi, label: n.label, targetFreq: target, cents };
      }
    }
    return best;
  }

  // YIN pitch detector (de Cheveigné & Kawahara, 2002).
  // Returns a frequency in Hz, or null when the signal is too quiet or unclear.
  function detectPitch(buf, sampleRate, opts) {
    const o = Object.assign({ minFreq: 40, maxFreq: 2000, threshold: 0.15, minRms: 0.01 }, opts || {});
    const N = buf.length;

    let sum = 0;
    for (let i = 0; i < N; i++) sum += buf[i] * buf[i];
    if (Math.sqrt(sum / N) < o.minRms) return null;

    const minTau = Math.max(2, Math.floor(sampleRate / o.maxFreq));
    const maxTau = Math.min(Math.floor(sampleRate / o.minFreq), Math.floor(N / 2));
    if (maxTau <= minTau + 2) return null;

    const W = N - maxTau;
    const d = new Float32Array(maxTau + 1);
    for (let tau = 1; tau <= maxTau; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) {
        const diff = buf[j] - buf[j + tau];
        s += diff * diff;
      }
      d[tau] = s;
    }

    // Cumulative mean normalised difference.
    const cmnd = new Float32Array(maxTau + 1);
    cmnd[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= maxTau; tau++) {
      running += d[tau];
      cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
    }

    // First dip below the threshold, slid down to its local minimum.
    let tau = -1;
    for (let t = minTau; t <= maxTau; t++) {
      if (cmnd[t] < o.threshold) {
        while (t + 1 <= maxTau && cmnd[t + 1] < cmnd[t]) t++;
        tau = t;
        break;
      }
    }
    // Fall back to the global minimum if nothing dipped below the threshold.
    if (tau === -1) {
      let bestVal = Infinity;
      for (let t = minTau; t <= maxTau; t++) {
        if (cmnd[t] < bestVal) { bestVal = cmnd[t]; tau = t; }
      }
      if (bestVal > 0.5) return null; // too aperiodic to trust
    }

    // Sub-sample refinement: search fractional lags around the integer peak,
    // comparing the difference function at each lag via linear interpolation.
    let refined = tau;
    if (tau > 0 && tau < maxTau) {
      const dAt = (lag) => {
        const i0 = Math.floor(lag), frac = lag - i0;
        let s = 0;
        for (let j = 0; j < W; j++) {
          const a = buf[j + i0], b = buf[j + i0 + 1];
          const shifted = a + (b - a) * frac;
          const diff = buf[j] - shifted;
          s += diff * diff;
        }
        return s;
      };
      let bestLag = tau, bestVal = Infinity;
      for (let k = -20; k <= 20; k++) {
        const lag = tau + k / 20;
        const v = dAt(lag);
        if (v < bestVal) { bestVal = v; bestLag = lag; }
      }
      refined = bestLag;
    }
    return sampleRate / refined;
  }

  // Simple smoothing: median of recent readings, to stop the needle jittering.
  function median(values) {
    if (!values.length) return null;
    const s = values.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  return { NOTE_NAMES, INSTRUMENTS, midiToFreq, freqToNote, nearestString, detectPitch, median };
});
