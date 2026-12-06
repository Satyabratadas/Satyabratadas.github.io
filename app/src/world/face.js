// "Drive with your face": on-device MediaPipe Face Landmarker.
//
//   turn / tilt head  -> steer
//   smile             -> gas
//   open mouth        -> brake (keep holding when stopped -> reverse)
//   raise eyebrows    -> boost (while driving)
//   pucker ("kiss")   -> jump
//
// Every gesture is measured relative to the user's own calibrated neutral face, so a resting
// smile or naturally raised brows don't trigger anything. Video never leaves the browser.

const MP_VERSION = '1.3.0'
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const ramp = (a, b, x) => clamp((x - a) / (b - a), 0, 1)
const ease = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt))

// thresholds are *deltas above the neutral face*
const T = {
  steerDead: 0.06, // after gain
  yawGain: 5.5, // nose offset / eye distance -> steer
  rollGain: 2.0, // radians -> steer
  smileOn: 0.1,
  smileFull: 0.42,
  jawOn: 0.16,
  jawFull: 0.4,
  browOn: 0.2,
  browOff: 0.12,
  puckerOn: 0.35,
  puckerOff: 0.2,
}
const CALIB_MS = 1500
const LOST_MS = 450

export class FaceControl {
  constructor({ video, canvas, onStatus }) {
    this.video = video
    this.canvas = canvas
    this.g = canvas.getContext('2d')
    this.onStatus = onStatus
    this.session = 0
    this.state = 'off' // off | loading | calibrating | ready | lost
    this.#resetOutputs()
  }

  get active() {
    return this.state !== 'off' && this.state !== 'loading'
  }
  get loading() {
    return this.state === 'loading'
  }
  /** True while the car should obey the face (calibrated and visible). */
  get driving() {
    return this.state === 'ready'
  }

  #resetOutputs() {
    this.face = false
    this.steer = 0
    this.throttle = 0
    this.brake = 0
    this.boost = false
    this.jumpQueued = false
    this.fps = 0
    this.inferMs = 0
    this.metrics = { steer: 0, smile: 0, jaw: 0, brow: 0, pucker: 0 }
    this.calib = null
    this.calibFrames = []
    this.calibProgress = 0
    this.lastVideoTime = -1
    this.lastInfer = 0
    this.lastSeen = 0
    this.lastNow = 0
    this.browOn = false
    this.puckerOn = false
    this.errors = 0
  }

  async start() {
    if (this.state !== 'off') return this.active
    const session = ++this.session
    const alive = () => session === this.session
    this.state = 'loading'
    this.#resetOutputs()
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no camera access.')
      this.onStatus('Requesting camera…')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false })
      if (!alive()) return stream.getTracks().forEach((t) => t.stop()), false
      this.stream = stream
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (alive()) {
          this.stop()
          this.onStatus('Camera disconnected.', true)
        }
      })
      this.video.srcObject = stream
      await this.video.play()

      this.onStatus('Loading face model (runs on your device)…')
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      this.FaceLandmarker = FaceLandmarker
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL)
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      })
      let lm
      try {
        lm = await FaceLandmarker.createFromOptions(fileset, opts('GPU'))
      } catch {
        lm = await FaceLandmarker.createFromOptions(fileset, opts('CPU'))
      }
      if (!alive()) return lm.close?.(), false
      this.lm = lm
      this.state = 'calibrating'
      this.onStatus('Look at the screen with a relaxed face…')
      return true
    } catch (err) {
      if (!alive()) return false
      this.stop()
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow it in the address bar to use face drive.'
          : err?.name === 'NotFoundError'
            ? 'No camera found.'
            : `Face drive unavailable: ${err?.message ?? err}`
      this.onStatus(msg, true)
      return false
    }
  }

  stop() {
    this.session++
    this.state = 'off'
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.video.srcObject = null
    try {
      this.lm?.close?.()
    } catch {
      /* ignore */
    }
    this.lm = null
    this.#resetOutputs()
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  recalibrate() {
    if (!this.active) return
    this.calib = null
    this.calibFrames = []
    this.calibProgress = 0
    this.state = 'calibrating'
    this.onStatus('Look at the screen with a relaxed face…')
  }

  consumeJump() {
    const j = this.jumpQueued
    this.jumpQueued = false
    return j
  }

  /** Call once per animation frame with performance.now(). */
  update(now) {
    if (!this.active || !this.lm || this.video.readyState < 2) return
    const dt = clamp((now - (this.lastNow || now)) / 1000, 0, 0.1)
    this.lastNow = now

    // safety: if we haven't seen a face recently, stop the car
    if (this.state === 'ready' && now - this.lastSeen > LOST_MS) {
      this.state = 'lost'
      this.onStatus('Face lost. Car is stopping. Look back at the camera.', true)
    }
    if (this.state === 'lost') {
      this.throttle = ease(this.throttle, 0, 12, dt)
      this.brake = ease(this.brake, 1, 12, dt)
      this.steer = ease(this.steer, 0, 8, dt)
      this.boost = false
    }

    if (this.video.currentTime === this.lastVideoTime || now - this.lastInfer < 30) return
    const idt = clamp((now - (this.lastInfer || now)) / 1000, 0.001, 0.25)
    this.fps = this.lastInfer ? this.fps * 0.85 + (1 / idt) * 0.15 : 0
    this.lastInfer = now
    this.lastVideoTime = this.video.currentTime

    let res
    const t0 = performance.now()
    try {
      res = this.lm.detectForVideo(this.video, now)
      this.errors = 0
    } catch {
      if (++this.errors > 30) {
        this.stop()
        this.onStatus('Face tracking crashed on this device. Try reloading.', true)
      }
      return
    }
    this.inferMs = this.inferMs ? this.inferMs * 0.9 + (performance.now() - t0) * 0.1 : performance.now() - t0

    const L = res.faceLandmarks?.[0]
    this.face = !!L
    if (!L) {
      this.draw(null)
      return
    }
    this.lastSeen = now
    const raw = this.#measure(L, res.faceBlendshapes?.[0]?.categories ?? [])

    if (this.state === 'calibrating') {
      this.#calibrate(raw, now)
      this.draw(L)
      return
    }
    if (this.state === 'lost') {
      this.state = 'ready'
      this.onStatus('Tracking. Smile to drive 😄')
    }
    this.#drive(raw, idt, now)
    this.draw(L)
  }

  #measure(L, cats) {
    // outer eye corners (33 = subject's right / image-left, 263 = subject's left / image-right), nose tip (1)
    const a = L[33]
    const b = L[263]
    const n = L[1]
    const eyeD = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const bs = {}
    for (const c of cats) bs[c.categoryName] = c.score
    return {
      // turning your head to your left moves the nose toward image-right (+x)
      yaw: (n.x - (a.x + b.x) / 2) / eyeD,
      // tilting your head to your left drops your left eye (image-right) -> +roll
      roll: Math.atan2(b.y - a.y, b.x - a.x),
      smile: ((bs.mouthSmileLeft ?? 0) + (bs.mouthSmileRight ?? 0)) / 2,
      jaw: bs.jawOpen ?? 0,
      brow: Math.max(bs.browInnerUp ?? 0, ((bs.browOuterUpLeft ?? 0) + (bs.browOuterUpRight ?? 0)) / 2),
      pucker: Math.max(bs.mouthPucker ?? 0, bs.mouthFunnel ?? 0),
      size: eyeD,
    }
  }

  #calibrate(raw, now) {
    const frames = this.calibFrames
    // restart if the head moves a lot: we want a still, neutral pose
    const prev = frames.at(-1)
    if (prev && (Math.abs(raw.yaw - prev.yaw) > 0.08 || Math.abs(raw.roll - prev.roll) > 0.08)) {
      frames.length = 0
      this.onStatus('Hold still for a moment…')
    }
    if (!frames.length) this.calibStart = now
    frames.push(raw)
    this.calibProgress = clamp((now - this.calibStart) / CALIB_MS, 0, 1)
    if (this.calibProgress >= 1 && frames.length >= 6) {
      const med = (k) => {
        const v = frames.map((f) => f[k]).sort((x, y) => x - y)
        return v[Math.floor(v.length / 2)]
      }
      this.calib = { yaw: med('yaw'), roll: med('roll'), smile: med('smile'), jaw: med('jaw'), brow: med('brow'), pucker: med('pucker') }
      this.state = 'ready'
      this.onStatus('Calibrated ✓ Smile to drive, open your mouth to brake.')
    }
  }

  #drive(raw, dt, now) {
    const c = this.calib
    let s = (raw.yaw - c.yaw) * T.yawGain + (raw.roll - c.roll) * T.rollGain
    s = Math.sign(s) * ramp(T.steerDead, 1, Math.abs(s))
    this.steer = ease(this.steer, s, 14, dt)

    const smile = raw.smile - c.smile
    const jaw = raw.jaw - c.jaw
    const brow = raw.brow - c.brow
    const pucker = raw.pucker - c.pucker

    // brake wins over gas: an open-mouth "O" can also register a little smile
    const brake = ramp(T.jawOn, T.jawFull, jaw)
    const gas = brake > 0.05 ? 0 : ramp(T.smileOn, T.smileFull, smile)
    this.brake = ease(this.brake, brake, 16, dt)
    this.throttle = ease(this.throttle, gas, 10, dt)

    // hysteresis so the gestures don't flicker on and off
    if (!this.browOn && brow > T.browOn) this.browOn = true
    else if (this.browOn && brow < T.browOff) this.browOn = false
    this.boost = this.browOn && this.throttle > 0.2

    if (!this.puckerOn && pucker > T.puckerOn && brake < 0.3) {
      this.puckerOn = true
      if (now - (this.lastJump ?? 0) > 700) {
        this.jumpQueued = true
        this.lastJump = now
      }
    } else if (this.puckerOn && pucker < T.puckerOff) this.puckerOn = false

    this.metrics = {
      steer: this.steer,
      smile: ramp(T.smileOn, T.smileFull, smile),
      jaw: brake,
      brow: ramp(0, T.browOn, brow),
      pucker: ramp(0, T.puckerOn, pucker),
    }
  }

  draw(L) {
    const { g, canvas } = this
    const W = Math.round((canvas.clientWidth || 160) * 2)
    const H = Math.round((canvas.clientHeight || 120) * 2)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
    }
    g.clearRect(0, 0, W, H)
    if (!L) {
      g.fillStyle = 'rgba(248,113,113,0.95)'
      g.font = '600 22px "JetBrains Mono", monospace'
      g.textAlign = 'center'
      g.fillText('no face detected', W / 2, H / 2)
      return
    }
    // mirrored to match the mirrored <video>
    const X = (p) => (1 - p.x) * W
    const Y = (p) => p.y * H
    const FL = this.FaceLandmarker
    g.lineWidth = 1.2
    g.strokeStyle = 'rgba(34, 211, 238, 0.35)'
    g.beginPath()
    for (const { start, end } of FL.FACE_LANDMARKS_TESSELATION) {
      if ((start + end) % 3) continue
      g.moveTo(X(L[start]), Y(L[start]))
      g.lineTo(X(L[end]), Y(L[end]))
    }
    g.stroke()
    const line = (conns, color, w = 2.5) => {
      if (!conns) return
      g.strokeStyle = color
      g.lineWidth = w
      g.beginPath()
      for (const { start, end } of conns) {
        g.moveTo(X(L[start]), Y(L[start]))
        g.lineTo(X(L[end]), Y(L[end]))
      }
      g.stroke()
    }
    line(FL.FACE_LANDMARKS_FACE_OVAL, 'rgba(167, 139, 250, 0.9)')
    line(FL.FACE_LANDMARKS_LEFT_EYE, '#67e8f9')
    line(FL.FACE_LANDMARKS_RIGHT_EYE, '#67e8f9')
    line(FL.FACE_LANDMARKS_LIPS, this.brake > 0.3 ? '#f87171' : this.throttle > 0.2 ? '#4ade80' : '#f472b6')
    line(FL.FACE_LANDMARKS_LEFT_IRIS, '#fde68a', 2)
    line(FL.FACE_LANDMARKS_RIGHT_IRIS, '#fde68a', 2)

    if (this.state === 'calibrating') {
      // progress ring around the face
      const n = L[1]
      g.strokeStyle = '#fde68a'
      g.lineWidth = 6
      g.beginPath()
      g.arc(X(n), Y(n), H * 0.36, -Math.PI / 2, -Math.PI / 2 + this.calibProgress * Math.PI * 2)
      g.stroke()
      return
    }
    // steering arrow from the nose (screen-left = steer left, matching the mirror)
    const n = L[1]
    g.strokeStyle = '#4ade80'
    g.lineWidth = 6
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(X(n), Y(n))
    g.lineTo(X(n) - this.steer * 110, Y(n))
    g.stroke()
  }
}
