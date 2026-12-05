// All sound is synthesized with the Web Audio API — no audio files. Engine hum,
// police sirens, pickups, gunshots and a small procedural music loop.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let sirenOsc = null;
  let sirenGain = null;
  let sirenOn = false;
  let sirenPhase = 0;
  let musicTimer = null;
  let musicStep = 0;
  let musicGain = null;
  let muted = false;

  // Chords: Am, F, C, G — bass root and three chord tones each (Hz).
  const CHORDS = [
    { bass: 110.0, tones: [220.0, 261.63, 329.63] },
    { bass: 87.31, tones: [174.61, 220.0, 261.63] },
    { bass: 130.81, tones: [261.63, 329.63, 392.0] },
    { bass: 98.0, tones: [196.0, 246.94, 293.66] },
  ];

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!ctx || !master || !noiseBuf) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  function startMusic() {
    if (!ctx || musicTimer) return;
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.1;
    musicGain.connect(master);
    const stepDur = 60 / 104 / 2; // 104 BPM, eighth notes
    musicTimer = setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      const chord = CHORDS[Math.floor(musicStep / 16) % 4];
      const step = musicStep % 16;
      const t0 = ctx.currentTime + 0.05;
      if (step === 0 || step === 8) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = chord.bass;
        gain.gain.setValueAtTime(0.5, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + stepDur * 3);
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start(t0);
        osc.stop(t0 + stepDur * 3 + 0.05);
      }
      if (step % 2 === 0) {
        const f = chord.tones[(step / 2) % 3];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f * 2;
        gain.gain.setValueAtTime(0.16, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + stepDur * 1.8);
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start(t0);
        osc.stop(t0 + stepDur * 1.8 + 0.05);
      }
      if (step % 4 === 2) noise(0.03, 0.05, 8000);
      musicStep += 1;
    }, stepDur * 1000);
  }

  return {
    ensure,
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    startMusic() {
      if (ensure()) startMusic();
    },
    stopMusic() {
      if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
    },
    // Engine hum follows the car's speed (0..1) and throttle (0..1).
    setEngine(speedNorm, throttle) {
      if (!ctx || !master) return;
      if (!engineOsc) {
        engineOsc = ctx.createOscillator();
        engineOsc2 = ctx.createOscillator();
        engineFilter = ctx.createBiquadFilter();
        engineGain = ctx.createGain();
        engineOsc.type = 'sawtooth';
        engineOsc2.type = 'square';
        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 900;
        engineGain.gain.value = 0;
        engineOsc.connect(engineFilter);
        engineOsc2.connect(engineFilter);
        engineFilter.connect(engineGain);
        engineGain.connect(master);
        engineOsc.start();
        engineOsc2.start();
      }
      const f = 55 + speedNorm * 160 + throttle * 30;
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
      engineOsc2.frequency.setTargetAtTime(f * 0.5, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05, ctx.currentTime, 0.1);
    },
    stopEngine() {
      if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    // Two-tone siren; call every frame with dt while police are near.
    updateSiren(dt, active) {
      if (!ctx || !master) return;
      if (active && !sirenOn) {
        sirenOsc = ctx.createOscillator();
        sirenGain = ctx.createGain();
        sirenOsc.type = 'sine';
        sirenOsc.frequency.value = 700;
        sirenGain.gain.value = 0.045;
        sirenOsc.connect(sirenGain);
        sirenGain.connect(master);
        sirenOsc.start();
        sirenOn = true;
        sirenPhase = 0;
      } else if (!active && sirenOn) {
        try { sirenOsc.stop(); } catch { /* already stopped */ }
        sirenOn = false;
      }
      if (sirenOn) {
        sirenPhase += dt;
        sirenOsc.frequency.setTargetAtTime(sirenPhase % 0.8 < 0.4 ? 700 : 950, ctx.currentTime, 0.02);
      }
    },
    click() { if (ensure()) tone(660, 0.06, 'sine', 0.15); },
    pickup() {
      if (!ensure()) return;
      tone(880, 0.09, 'sine', 0.2);
      tone(1320, 0.12, 'sine', 0.2, 0.08);
    },
    coin() {
      if (!ensure()) return;
      tone(988, 0.08, 'square', 0.12);
      tone(1319, 0.14, 'square', 0.12, 0.07);
    },
    shot() {
      if (!ensure()) return;
      noise(0.14, 0.5, 3200);
      tone(180, 0.1, 'square', 0.25, 0, 60);
    },
    punch() {
      if (!ensure()) return;
      noise(0.08, 0.3, 500);
    },
    crash() {
      if (!ensure()) return;
      noise(0.25, 0.4, 900);
    },
    skid() {
      if (!ensure()) return;
      noise(0.18, 0.12, 2400);
    },
    jingle() {
      if (!ensure()) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.11));
    },
    sting() {
      if (!ensure()) return;
      tone(220, 0.18, 'sawtooth', 0.2);
      tone(233, 0.3, 'sawtooth', 0.2, 0.16);
    },
  };
}
