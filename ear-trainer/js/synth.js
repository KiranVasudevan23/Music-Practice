// Builds piano and guitar notes from maths: each function returns raw audio samples.
(function (root) {
  const SECONDS = 3.2;
  const frequency = midi => 440 * Math.pow(2, (midi - 69) / 12);

  // Piano: many sine waves stacked up. Higher ones are quieter and fade sooner.
  // sustained: fades more slowly, for singing over (also used by the guitar).
  function piano(midi, rate, seconds = SECONDS, sustained = false) {
    const f0 = frequency(midi);
    const out = new Float32Array(Math.floor(seconds * rate));
    const stiffness = 0.00035; // real strings have slightly sharp overtones
    const brightness = 1.25;
    for (let n = 1; n <= 16; n++) {
      const f = f0 * n * Math.sqrt((1 + stiffness * n * n) / (1 + stiffness));
      if (f > rate * 0.45 || f > 9000) break;
      // The hammer hits about 1/8 along the string, which weakens every 8th overtone.
      const level = Math.abs(Math.sin(Math.PI * n / 8.2)) / Math.pow(n, brightness);
      const fade = (1.1 + 0.45 * n) * Math.pow(f0 / 261.6, 0.5) * (sustained ? 0.55 : 1);
      for (const detune of [-0.00022, 0.00022]) { // two strings, nearly in tune
        const w = 2 * Math.PI * f * (1 + detune) / rate;
        const phase = n * 1.3;
        // Shortcut: each sine sample can be worked out from the previous two,
        // which is much faster than calling Math.sin every time.
        const turn = 2 * Math.cos(w);
        let previous = Math.sin(phase - w), current = Math.sin(phase);
        let fast = (sustained ? 0.4 : 0.7) * level, slow = (sustained ? 0.6 : 0.3) * level;
        const fastStep = Math.exp(-fade * 1.9 / rate), slowStep = Math.exp(-fade * 0.45 / rate);
        for (let i = 0; i < out.length; i++) {
          out[i] += (fast + slow) * current;
          const following = turn * current - previous;
          previous = current; current = following;
          fast *= fastStep; slow *= slowStep;
        }
      }
    }
    // Soft thump of the hammer.
    let low = 0;
    for (let i = 0; i < rate * 0.04; i++) {
      low += 0.12 * ((Math.random() * 2 - 1) - low);
      out[i] += low * 0.5 * Math.exp(-i / (rate * 0.009));
    }
    return finish(out, rate, 0.004);
  }

  // Guitar: the Karplus-Strong method. A burst of noise runs round a loop whose
  // length sets the pitch, and gets softer on every lap, like a plucked string.
  function guitar(midi, rate, seconds = SECONDS, sustained = false) {
    const period = rate / frequency(midi);
    const out = new Float32Array(Math.floor(seconds * rate));
    // Averaging two samples softens the note on every lap. Mixing in less of the
    // second one softens it more slowly, so it rings for longer.
    const mix = sustained ? 0.12 : 0.5, ring = sustained ? 14 : 4.5;
    // Averaging also delays by "mix" samples; an all-pass filter adds the leftover fraction.
    let whole = Math.floor(period - mix);
    let fraction = period - mix - whole;
    if (fraction < 0.1) { whole--; fraction++; }
    const c = (1 - fraction) / (1 + fraction);
    const loss = Math.pow(10, -3 * period / (rate * ring));

    const burst = new Float32Array(whole + 1);
    let low = 0;
    for (let i = 0; i < burst.length; i++) {
      low += 0.45 * ((Math.random() * 2 - 1) - low);
      burst[i] = low;
    }
    const mean = burst.reduce((a, b) => a + b, 0) / burst.length;
    const pick = Math.floor(burst.length * 0.2); // plucked 1/5 along the string
    let lastIn = 0, lastOut = 0;
    for (let i = 0; i < out.length; i++) {
      let x = i < burst.length ? burst[i] - mean : 0;
      if (i >= pick && i - pick < burst.length) x -= 0.8 * (burst[i - pick] - mean);
      const a = i >= whole ? out[i - whole] : 0;
      const b = i > whole ? out[i - whole - 1] : 0;
      const averaged = loss * ((1 - mix) * a + mix * b);
      const tuned = c * averaged + lastIn - c * lastOut;
      lastIn = averaged; lastOut = tuned;
      out[i] = x + tuned;
    }
    return finish(out, rate, 0.002);
  }

  // Strings: one main player, and others very slightly out of tune for warmth.
  // Every wave fits a whole number of times, so the sound can repeat forever without a click.
  function strings(midi, rate) {
    const seconds = 3, out = new Float32Array(seconds * rate), f0 = frequency(midi);
    for (const [cents, share] of [[0, 1], [-7, 0.35], [5, 0.35], [11, 0.2]]) {
      for (let n = 1; n <= 14; n++) {
        const f = Math.round(f0 * Math.pow(2, cents / 1200) * n * seconds) / seconds;
        if (f > 6000) break;
        const level = share / n / (1 + Math.pow(f / 1700, 2)); // softens the buzzy top end
        const w = 2 * Math.PI * f / rate, phase = Math.random() * 2 * Math.PI;
        const turn = 2 * Math.cos(w);
        let previous = Math.sin(phase - w), current = Math.sin(phase);
        for (let i = 0; i < out.length; i++) {
          out[i] += level * current;
          const following = turn * current - previous;
          previous = current; current = following;
        }
      }
    }
    let sum = 0;
    for (const x of out) sum += x * x;
    const gain = 0.07 / Math.sqrt(sum / out.length);
    return out.map(x => x * gain);
  }

  // Same loudness for every note, so volume never gives the answer away.
  function finish(out, rate, attack) {
    let sum = 0;
    const window = Math.floor(rate * 0.5);
    for (let i = 0; i < window; i++) sum += out[i] * out[i];
    const gain = 0.08 / Math.sqrt(sum / window);
    const fadeIn = attack * rate, fadeOut = 0.15 * rate;
    for (let i = 0; i < out.length; i++) {
      out[i] *= gain * Math.min(1, i / fadeIn, (out.length - 1 - i) / fadeOut);
    }
    return out;
  }

  const Synth = { piano, guitar, strings, frequency };
  root.Synth = Synth;
})(this);
