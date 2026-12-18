import * as T from './three.js'

// Each sleeve is an original little landscape print. Work at 256 units,
// then use mipmaps so its colours survive the long view across the room.
function print(size, draw) {
  const paper = document.createElement('canvas')
  paper.width = paper.height = size
  const g = paper.getContext('2d')
  g.scale(size / 256, size / 256)
  draw(g)
  const map = new T.CanvasTexture(paper)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function landscape(g, region) {
  const shape = (ink, outline) => {
    g.fillStyle = ink
    g.fill(new Path2D(outline))
  }
  function wash(top, bottom) {
    const sky = g.createLinearGradient(0, 0, 0, 191)
    sky.addColorStop(0, top)
    sky.addColorStop(1, bottom)
    g.fillStyle = sky
    g.fillRect(0, 0, 256, 256)
  }
  function disc(ink, x, y, r) {
    g.fillStyle = ink
    g.beginPath()
    g.arc(x, y, r, 0, 2 * Math.PI)
    g.fill()
  }
  const cream = '#ffefc3'
  if (region === 'kyoto') {
    wash('#e89580', '#ffe0b4')
    disc(cream, 168, 84, 54)
    shape('#977588', 'M0 141L52 109L155 151L256 120V256H0Z')
    shape('#405d5a', 'M0 128L102 165L256 133V256H0Z')
    for (let i = 0; i < 3; i++) {
      const y = 78 + 29 * i,
        w = 40 + 14 * i
      g.fillStyle = '#a54535'
      g.fillRect(82, y, 40, 71)
      shape(
        '#2b3747',
        'M' +
          (102 - w) +
          ' ' +
          y +
          'q' +
          w +
          ' 4 ' +
          w +
          ' -24q0 18 ' +
          w +
          ' 24q-' +
          w +
          ' 22 -' +
          2 * w +
          ' 0Z',
      )
    }
    shape('#f7cfb7', 'M0 192Q76 169 148 193T256 173V256H0Z')
    shape('#df4d36', 'M72 219Q115 189 148 221Q136 233 72 219L36 208L53 232Z')
  } else if (region === 'venice') {
    wash('#ef9d80', '#ffd994')
    disc(cream, 72, 104, 46)
    for (const [x, y, w] of [
      [0, 132, 56],
      [52, 152, 69],
      [118, 96, 71],
      [194, 61, 27],
      [216, 127, 46],
    ]) {
      disc('#508484', x + w / 2, y, w / 2)
      g.fillStyle = '#ffebc2'
      g.fillRect(x, y, w, 96)
      g.fillStyle = '#944939'
      g.fillRect(x, y, w, 9)
      for (let j = x + 5; j < x + w - 5; j += 13) g.fillRect(j, y + 18, 7, 23)
    }
    shape('#358890', 'M0 153H256V256H0Z')
    shape('#243344', 'M30 158Q92 204 204 170L216 142L210 189Q66 232 30 158Z')
    shape(cream, 'M33 216L144 212L87 220ZM136 228L213 218L189 231Z')
  } else if (region === 'cape') {
    wash('#7cc2cd', '#ffdd9b')
    disc(cream, 198, 95, 42)
    shape('#685b82', 'M0 121L54 57H151L191 128L227 80L256 121V256H0Z')
    shape('#2b7676', 'M0 122Q87 178 256 116V256H0Z')
    for (const sign of [-1, 1])
      shape(
        '#95b576',
        sign === 1 ? 'M138 252Q176 164 249 175Q218 232 138 252' : 'M120 252Q51 237 14 153Q94 159 120 252',
      )
    for (let j = -3; j <= 3; j++) {
      g.save()
      g.translate(127, 221)
      g.rotate(j * 0.32)
      shape(j % 2 ? '#e95864' : '#f99891', 'M0 0Q-36 -34 0 -115Q34 -39 0 0Z')
      g.restore()
    }
    disc(cream, 127, 196, 24)
  } else if (region === 'cascadia') {
    wash('#78c39e', '#f9f2cd')
    disc('#ffe794', 72, 58, 32)
    shape('#639386', 'M0 132L76 94L94 98L158 38L179 48L207 77L216 77L256 123V256H0Z')
    shape('#f3f6d7', 'M104 89L158 38L179 48L207 77L168 61L161 75L147 62L136 80L131 73Z')
    shape('#a5cfab', 'M0 107Q28 91 87 118Q132 139 218 97L256 89V256H0Z')
    shape('#e6efd0', 'M0 117Q64 99 98 125Q168 152 251 120Q164 174 0 143Z')
    const spruce =
      'M0 0Q-5 21 -16 34L-8 32Q-11 41 -24 54L-14 51Q-16 61 -30 73L-19 71Q-22 83 -36 96L-3 87V117H3V87L36 96Q22 83 19 71L30 73Q16 61 14 51L24 54Q11 41 8 32L16 34Q5 21 0 0Z'
    function tree(x, y, s, ink) {
      g.save()
      g.translate(x, y)
      g.scale(s * 0.82, s)
      shape(ink, spruce)
      g.restore()
    }
    for (let i = 0; i < 13; i++) tree(i * 22, 106 + 11 * Math.sin(i * 11), 0.52, '#699f89')
    shape('#428378', 'M0 138L102 170L256 141V256H0Z')
    shape('#9ad4bc', 'M0 166H256V256H0Z')
    shape('#f7ecb6', 'M59 174H128L94 178H59ZM110 184H180L141 188H103ZM81 195H164L128 199H86Z')
    for (const [x, y, h] of [
      [25, 43, 1.86],
      [68, 100, 1.31],
      [207, 89, 1.45],
      [240, 68, 1.8],
    ])
      tree(x, y, h, '#195653')
    for (const [x, y, h] of [
      [-4, 95, 1.57],
      [48, 125, 1.39],
      [95, 150, 0.9],
      [177, 135, 1.17],
      [234, 108, 1.67],
    ])
      tree(x, y, h, '#113d42')
    shape('#113d42', 'M0 195Q112 244 256 194V256H0Z')
  } else if (region === 'socal') {
    wash('#e95f52', '#ffb970')
    disc('#fff09f', 159, 95, 60)
    shape('#ec7659', 'M0 145Q33 104 105 129Q180 161 256 87V256H0Z')
    shape('#ad4645', 'M0 140L77 116V162L256 112V256H0Z')
    shape('#f9a66b', 'M0 170H161V103H244V135H256V256H0Z')
    shape('#ffe0a6', 'M155 100H250V110H155ZM67 138H217V247H67Z')
    shape('#c75b42', 'M60 132H226V144H60ZM127 155A16 16 0 0 1 159 155V222H127Z')
    for (const x of [83, 126, 169]) {
      g.save()
      g.translate(x, 157)
      shape('#84364a', 'M0 60V15A15 15 0 0 1 30 15V60Z')
      shape('#e87954', 'M8 60V19Q10 3 28 9L30 15V60Z')
      g.restore()
    }
    shape('#f6944c', 'M16 209H211V221H248V233H256V256H0Z')
    shape('#265555', 'M24 235Q68 110 65 70Q79 123 39 244Z')
    for (const angle of [-0.63, 0.14, 0.8, 1.34, 2.16, 2.97, 3.65]) {
      g.save()
      g.translate(69, 74)
      g.rotate(angle)
      shape('#244c51', 'M-3 2Q23 -32 65 7Q46 -1 40 4L28 0L32 5Q13 0 -3 6Z')
      g.restore()
    }
    shape('#294750', 'M0 195Q71 247 148 244L256 213V256H0Z')
  } else {
    wash('#5595c9', '#afe7df')
    disc('#ffd597', 178, 76, 38)
    shape(
      '#effbea',
      'M0 94H67Q67 85 55 85Q50 62 34 74Q28 81 23 84Q5 80 0 94ZM177 123Q196 114 206 115Q214 92 229 106Q250 93 256 110V123Z',
    )
    shape('#508bae', 'M0 151Q56 168 106 147Q191 117 256 150V256H0Z')
    shape('#1d5177', 'M0 119L54 149L61 170H0ZM156 153L256 114V172Z')
    shape('#38a6b2', 'M0 156H256V256H0Z')
    shape('#ffe29e', 'M205 167H163L186 171H206ZM199 182H144L126 185H178Z')
    shape('#254263', 'M104 38L108 172H101Z')
    shape('#e9614c', 'M104 40L143 48L104 55Z')
    shape('#fff8d7', 'M117 64Q172 103 185 155Q159 147 115 159ZM94 77Q63 128 42 153L96 156Q87 136 94 77Z')
    shape('#fba35c', 'M115 120L115 126L174 134L170 127ZM62 124L56 132L91 135L90 126Z')
    shape('#ee6049', 'M28 164Q134 178 201 159L175 193H51Z')
    shape('#113c6c', 'M39 177L186 177L175 193H51Z')
    shape('#236598', 'M0 186Q58 177 106 194T256 178V256H0Z')
    shape(cream, 'M11 192Q56 173 108 195Q59 188 11 192ZM128 214Q199 187 245 199Q197 198 128 214Z')
    shape('#113965', 'M0 206Q51 204 90 226T256 209V256H0Z')
  }
  g.strokeStyle = '#fff0cbbf'
  g.lineWidth = 2
  g.strokeRect(8, 8, 240, 240)
}

export const sleeve = (region) => print(256, (g) => landscape(g, region))

// Pressed grooves catch the same two narrow crescents of window light as
// the label turns. A single texture avoids fine, shimmering ring geometry.
export function grooves() {
  return print(512, (g) => {
    const sheen = g.createConicGradient(0.32, 128, 128)
    for (const turn of [0, 0.5]) {
      for (const [angle, ink] of [
        [0, '#18202f'],
        [0.07, '#394257'],
        [0.095, '#738097'],
        [0.127, '#303743'],
        [0.149, '#5c6676'],
        [0.18, '#262636'],
        [0.27, '#121924'],
        [0.47, '#202736'],
      ])
        sheen.addColorStop(turn + angle, ink)
    }
    g.fillStyle = sheen
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 43; i++) {
      g.beginPath()
      g.arc(128, 128, 47 + i * 1.86, 0, 2 * Math.PI)
      g.lineWidth = i % 9 === 0 ? 1.2 : 0.65
      g.strokeStyle = i % 9 === 0 ? '#101a27aa' : '#cddef53e'
      g.stroke()
    }
  })
}
