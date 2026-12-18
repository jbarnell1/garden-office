import { roomTone } from './room-tone.js'
import { records } from './score.js'
import { fader, recordPlayer } from './turntable.js'

// Ambient audio is a player. Only an explicit Listen gesture can create a
// context. It is independent of notification chimes and never saved.
export function soundProfile({ region, rain, snow, fog = 0, clouds = 0 }) {
  const coast = region !== 'cascadia'
  const swell = region === 'socal' ? 0.104 : 0.133
  const veil = 1 - 0.38 * fog
  return {
    title: snow
      ? 'Wind in snow'
      : rain
        ? 'Rain on glass'
        : region === 'socal'
          ? 'Pacific surf'
          : coast
            ? 'Atlantic tide'
            : 'Cedar breeze',
    breeze: snow ? 0.17 : coast ? 0.11 : 0.21,
    cutoff: (snow ? 430 : coast ? 710 : 900 + clouds * 340) * veil,
    shore: coast ? (snow ? 0.03 : rain ? 0.09 : 0.22) * veil : 0,
    swell,
    rain: rain ? 0.073 : 0,
    drops: rain ? 0.17 : 0,
  }
}

// Short independent stereo buffers, shaped by slowly varying filters and
// gains on the audio thread. No per-frame work or streamed audio.
function noise(ctx, seconds, drops) {
  const buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    let energy = 0
    for (let i = 0; i < data.length; i++) {
      if (drops) {
        if (Math.random() < 48 / ctx.sampleRate) energy = Math.random() ** 2
        else energy *= 1 - 120 / ctx.sampleRate
      }
      data[i] = (Math.random() * 2 - 1) * (drops ? energy : 1)
    }
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.start()
  return source
}

export function windowMix(ctx, air, volume) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  function filter(input, type, hz) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = 0.67
    return input.connect(node)
  }
  // Slow drift keeps the tides from repeating on a metronomic beat.
  function drift(param, rate, depth) {
    const wave = ctx.createOscillator()
    wave.frequency.value = rate
    const amount = ctx.createGain()
    amount.gain.value = depth
    wave.connect(amount).connect(param)
    wave.start()
    return wave.frequency
  }
  function layer(input, frequency, depth) {
    const motion = ctx.createGain()
    const rate = drift(motion.gain, frequency, depth)
    const level = ctx.createGain()
    level.gain.value = 0
    input.connect(motion).connect(level).connect(master)
    return { gain: level.gain, rate }
  }
  const airNoise = filter(noise(ctx, 3.73, false), 'highpass', 110)
  const leaves = filter(airNoise, 'lowpass', 700)
  const breeze = layer(leaves, 0.073, 0.24)
  const shore = layer(filter(filter(noise(ctx, 4.31, false), 'highpass', 75), 'lowpass', 1250), 0.11, 0.76)
  const rain = layer(filter(filter(airNoise, 'highpass', 820), 'lowpass', 4600), 0.051, 0.1)
  const drops = layer(filter(filter(noise(ctx, 5.71, true), 'highpass', 560), 'lowpass', 3700), 0.19, 0.28)
  const terrace = layer(roomTone(ctx, true), 0.057, 0.18)
  filter(roomTone(ctx, false), 'lowpass', 1410).connect(master)
  drift(shore.rate, 0.025, 0.024)
  drift(breeze.rate, 0.017, 0.034)
  drift(leaves.frequency, 0.043, 93)
  function weather(air) {
    const p = soundProfile(air)
    for (const [param, value] of [
      [breeze.gain, p.breeze],
      [leaves.frequency, p.cutoff],
      [shore.gain, p.shore],
      [shore.rate, p.swell],
      [rain.gain, p.rain],
      [drops.gain, p.drops],
      [terrace.gain, air.rain || air.snow ? 0 : 0.74],
    ]) {
      param.setTargetAtTime(value, ctx.currentTime, 0.45)
    }
  }
  function level(value) {
    master.gain.setTargetAtTime(fader(value), ctx.currentTime, value === 0 ? 0.026 : 0.12)
  }
  weather(air)
  level(volume)
  return { weather, level }
}

export function windowSounds(
  changed,
  create = () => new AudioContext(),
  mix = windowMix,
  player = recordPlayer,
) {
  let ctx,
    output,
    music,
    station = 'off',
    reverse = false,
    inBackground = false,
    isVisible = true,
    musicVolume = 62,
    musicFailed = false,
    timer,
    enabled = false,
    volume = 32,
    failed = false
  let attenuation = 1
  function duck(on) {
    attenuation = on ? 0.45 : 1
    if (!enabled) return
    output.level(volume * attenuation)
    if (station !== 'off') music?.level(musicVolume * attenuation)
  }
  function close() {
    clearTimeout(timer)
    inBackground = false
    music?.stop()
    ctx?.close().catch(() => {})
    station = 'off'
    ctx = output = music = undefined
    enabled = false
  }
  function unavailable(active) {
    if (active !== ctx) return
    close()
    failed = true
    changed()
  }
  function visible(show) {
    isVisible = show
    if (!enabled) return
    const playing = isVisible || inBackground
    music?.visible(playing, playing && !isVisible)
    const active = ctx
    const pending = playing ? active.resume() : active.suspend()
    pending.catch(() => unavailable(active))
  }
  function tune(air) {
    if (!enabled || station === 'off') return
    const region = station === 'auto' ? air.region : station
    if (!Object.hasOwn(records, region)) return
    try {
      if (!music) {
        music = player(ctx, ctx.destination)
        if (!isVisible && !inBackground) music.visible(false)
      }
      music.play(region, musicVolume * attenuation, reverse)
    } catch {
      music?.stop()
      inBackground = false
      musicFailed = true
      if (!isVisible) visible(false)
      station = 'off'
      changed()
    }
  }
  function toggle(air) {
    clearTimeout(timer)
    if (enabled) {
      enabled = false
      station = 'off'
      inBackground = false
      music?.stop()
      output.level(0)
      timer = setTimeout(close, 200)
    } else {
      failed = musicFailed = false
      try {
        if (!ctx) {
          ctx = create()
          output = mix(ctx, air, volume * attenuation)
        } else {
          output.weather(air)
          output.level(volume * attenuation)
        }
        enabled = true
        visible(isVisible)
        tune(air)
      } catch {
        unavailable(ctx)
        return
      }
    }
    changed()
  }
  return {
    duck,
    toggle,
    visible,
    close,
    get enabled() {
      return enabled
    },
    get failed() {
      return failed
    },
    get volume() {
      return volume
    },
    get inBackground() {
      return inBackground
    },
    allowBackground(allow) {
      inBackground = enabled && station !== 'off' && allow === true
      if (!isVisible) visible(false)
    },
    get station() {
      return station
    },
    get musicVolume() {
      return musicVolume
    },
    get musicFailed() {
      return musicFailed
    },
    select(value, air, sideB = false) {
      if (!enabled || (!['off', 'auto'].includes(value) && !Object.hasOwn(records, value))) return
      station = value
      reverse = sideB === true
      musicFailed = false
      if (station === 'off') {
        music?.stop()
        inBackground = false
        if (!isVisible) visible(false)
      } else tune(air)
      changed()
    },
    setMusicVolume(value) {
      if (!Number.isFinite(value)) return
      musicVolume = Math.min(100, Math.max(1, value))
      if (enabled && station !== 'off') music?.level(musicVolume * attenuation)
    },
    weather(air) {
      if (enabled) {
        output.weather(air)
        tune(air)
      }
    },
    setVolume(value) {
      if (!Number.isFinite(value)) return
      volume = Math.min(100, Math.max(0, value))
      if (enabled) output.level(volume * attenuation)
    },
  }
}
