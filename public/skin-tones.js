// The same skin tones the office's people are drawn with, light to deep.
export const skinTones = Object.freeze([0xf1bb94, 0xe3a57d, 0xd38c60, 0xb5754e, 0x915239, 0x754331])
/** @param {unknown} [tone] */
export const skinTone = (tone) => skinTones.find((t) => t === tone) ?? skinTones[2]
