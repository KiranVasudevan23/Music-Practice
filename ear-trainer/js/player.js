// Plays notes through the speakers using the browser's built-in Web Audio.
(function (root) {
  let ctx, output;
  let playing = [];       // sounds that can still be heard
  let timers = [];        // screen updates waiting for their moment
  const cache = new Map(); // finished notes, so each is only built once

  function setup() {
    if (!ctx) {
      // On newer iPhones, this lets the app be heard in silent mode.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      ctx = new AudioContext();
      output = ctx.createDynamicsCompressor(); // stops big chords from distorting
      output.threshold.value = -10;
      output.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();
  }

  function noteBuffer(instrument, midi) {
    const key = instrument + midi;
    if (!cache.has(key)) {
      const samples = Synth[instrument](midi, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      cache.set(key, buffer);
    }
    return cache.get(key);
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    for (const { source, gain } of playing) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      source.stop(ctx.currentTime + 0.15);
    }
    playing = [];
  }

  // steps: [{ notes: [60, 64, 67], length: seconds, tag: 'any label' }], played in order.
  // onStep(tag) is called as each step starts, and onStep(null) at the end.
  function play(instrument, steps, onStep = () => {}) {
    setup();
    stop();
    for (const step of steps) step.notes.forEach(midi => noteBuffer(instrument, midi));
    const start = ctx.currentTime + 0.06;
    let offset = 0;
    for (const { notes, length, tag } of steps) {
      // Chords get a little quieter per note so they match single notes.
      const level = 1 / Math.sqrt(notes.length);
      notes.forEach((midi, i) => {
        const strum = instrument === 'guitar' ? i * 0.018 : 0;
        const at = start + offset + strum;
        const source = ctx.createBufferSource();
        source.buffer = noteBuffer(instrument, midi);
        const gain = ctx.createGain();
        gain.gain.value = level;
        gain.gain.setValueAtTime(level, at);
        gain.gain.setTargetAtTime(0, start + offset + length, 0.05);
        source.connect(gain).connect(output);
        source.start(at);
        source.stop(start + offset + length + 0.4);
        playing.push({ source, gain });
      });
      timers.push(setTimeout(onStep, (offset + 0.06) * 1000, tag));
      offset += length;
    }
    timers.push(setTimeout(onStep, (offset + 0.06) * 1000, null));
  }

  root.Player = { play, stop };
})(this);
