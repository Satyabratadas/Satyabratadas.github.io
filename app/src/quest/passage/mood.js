// The light of the valley, from its golden evening (0) to the violet dusk the portal brings (1).
import * as THREE from 'three'
import { weather } from '../nature/weather.js'

const DUSK = {
  sun: new THREE.Color('#a48cff'),
  sunLevel: 1.15,
  above: new THREE.Color('#7f86ff'),
  below: new THREE.Color('#22386a'),
  fog: new THREE.Color('#38348c'),
  environment: 0.24,
}

export class Mood {
  constructor({ sun, sky, scene }) {
    Object.assign(this, { sun, sky, scene })
    this.day = {
      sun: sun.color.clone(),
      sunLevel: sun.intensity,
      above: sky.color.clone(),
      below: sky.groundColor.clone(),
      fog: scene.fog.color.clone(),
      environment: scene.environmentIntensity,
    }
    this.value = 0
  }

  set(k) {
    if (k === this.value) return
    this.value = k
    const { day, sun, sky, scene } = this
    const mix = (key) => day[key] + (DUSK[key] - day[key]) * k
    weather.uMood.value = k
    sun.color.lerpColors(day.sun, DUSK.sun, k)
    sun.intensity = mix('sunLevel')
    sky.color.lerpColors(day.above, DUSK.above, k)
    sky.groundColor.lerpColors(day.below, DUSK.below, k)
    scene.fog.color.lerpColors(day.fog, DUSK.fog, k)
    scene.environmentIntensity = mix('environment')
  }
}
