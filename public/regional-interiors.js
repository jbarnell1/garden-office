// A tiny edition of travel prints for each studio. Artwork is drawn at
// postcard scale and shared between the desks, swatch book and café.
export const studios = {
  kyoto: {
    timber: '#9f6144',
    lacquer: '#cd775a',
    enamel: '#556e58',
    clay: '#9e5241',
    drinks: ['Uji matcha', 'Hojicha latte', 'Yuzu tea'],
    skies: ['#f4cebd', '#9ebdb3', '#dca69a', '#daa055'],
  },
  venice: {
    timber: '#ce8559',
    lacquer: '#63a79e',
    enamel: '#275958',
    clay: '#d56c53',
    drinks: ['Caffè lungo', 'Macchiato', 'Cioccolata'],
    skies: ['#ebad99', '#74c5c6', '#ffca95', '#c796af'],
  },
  cape: {
    timber: '#ce9c6c',
    lacquer: '#43827d',
    enamel: '#255f57',
    clay: '#d96c78',
    drinks: ['Red cappuccino', 'Flat white', 'Rooibos'],
    skies: ['#92c5ce', '#e3b191', '#fac697', '#bfa7cc'],
  },
  cascadia: {
    timber: '#c59168',
    lacquer: '#567c70',
    enamel: '#286055',
    clay: '#bd694d',
    drinks: ['Fir tip latte', 'Rainy day roast', 'Blackberry tea'],
    skies: ['#f2b296', '#97c4c4', '#aea8c4', '#f4ca87'],
  },
  socal: {
    timber: '#f3cf9f',
    lacquer: '#e8a481',
    enamel: '#df6b4f',
    clay: '#429693',
    drinks: ['Citrus cortado', 'Sunrise roast', 'Hibiscus tea'],
    skies: ['#f5907c', '#79c6d0', '#efa398', '#efb964'],
  },
  atlantic: {
    timber: '#d9b481',
    lacquer: '#62879b',
    enamel: '#365876',
    clay: '#c85543',
    drinks: ['Maple latte', 'Harbor roast', 'Blueberry tea'],
    skies: ['#90bfd4', '#e8b097', '#a7aece', '#d2bf95'],
  },
}

function polygon(c, color, ...points) {
  c.fillStyle = color
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.closePath()
  c.fill()
}

function menu(c, { enamel, drinks }) {
  c.fillStyle = enamel
  c.fillRect(0, 0, 384, 272)
  c.strokeStyle = '#f3cd87'
  c.lineWidth = 3
  c.strokeRect(10, 10, 364, 252)
  c.fillStyle = '#fff1d7'
  c.font = 'italic bold 43px Georgia, serif'
  c.fillText('Garden café', 35, 68)
  c.fillRect(36, 86, 310, 2)
  c.font = '27px Georgia, serif'
  for (const [i, drink] of drinks.entries()) {
    c.fillText(drink, 36, 133 + i * 43)
    c.fillText(['04', '03', '02'][i], 314, 133 + i * 43)
  }
  for (const [x, y, r] of [
    [320, 48, 15],
    [302, 61, 8],
    [338, 35, 6],
  ]) {
    polygon(c, '#f3cd87', [x, y - r], [x + r * 0.4, y], [x, y + r], [x - r * 0.4, y])
  }
}

function foothills(c, index) {
  const x = index % 2 ? 260 : 129
  polygon(
    c,
    '#758397',
    [0, 156],
    [x - 81, 126],
    [x - 38, 93],
    [x, 52],
    [x + 33, 92],
    [x + 125, 133],
    [384, 151],
    [384, 178],
    [0, 178],
  )
  polygon(
    c,
    '#fff6df',
    [x - 46, 99],
    [x, 52],
    [x + 33, 92],
    [x + 13, 85],
    [x + 7, 98],
    [x - 8, 80],
    [x - 20, 93],
    [x - 26, 88],
  )
  for (let j = 0; j < 2; j++) {
    const y = 132 + 16 * j
    const points = Array.from({ length: 49 }, (_, k) => [
      8 * k,
      y + 13 * Math.sin(k * 0.14 + j * 3 + index) + 6 * Math.sin(k * 0.33 + j),
    ])
    polygon(c, ['#8bb3a2', '#478679'][j], [0, 176], ...points, [384, 176])
  }
  for (let k = 0; k < 7; k++) {
    const x = index % 2 ? 343 - k * 15 : 18 + k * 16
    const h = 137 + 40 * Math.sin(k * 2.1 + index) - k * 8
    const color = k % 2 ? '#215951' : '#284c4d'
    c.fillStyle = color
    c.fillRect(x - 2, 272 - h, 5, h)
    for (let i = 1; i < 6; i++) {
      const y = 272 - h + i * h * 0.17
      const r = (i + 3) * h * 0.023
      polygon(c, color, [x - r, y], [x, y - h * 0.35], [x + r, y], [x, y - h * 0.035])
    }
  }
}

function palms(c, index) {
  polygon(
    c,
    '#d27664',
    [0, 142],
    [80, 118],
    [131, 135],
    [225, 99],
    [285, 139],
    [384, 105],
    [384, 164],
    [0, 164],
  )
  polygon(c, '#a15b59', [0, 156], [122, 136], [188, 153], [283, 126], [384, 143], [384, 174], [0, 174])
  polygon(c, '#f5c57c', [0, 259], [126, 227], [252, 247], [384, 218], [384, 272], [0, 272])
  if (index % 2) {
    c.translate(384, 0)
    c.scale(-1, 1)
  }
  const ink = '#315d5e'
  for (const [x, y, s] of [
    [93, 60, 1],
    [151, 118, 0.7],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    c.fillStyle = ink
    c.beginPath()
    c.moveTo(-4, 0)
    c.quadraticCurveTo(-37, 75, -68, 230)
    c.lineTo(-43, 230)
    c.quadraticCurveTo(-29, 80, 4, 0)
    c.fill()
    for (const a of [-2.95, -2.48, -1.75, -0.77, -0.25, 0.35, 1.02, 1.95, 2.53]) {
      c.save()
      c.rotate(a)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(58, -35, 88, 20)
      c.quadraticCurveTo(53, 2, 0, 0)
      c.fill()
      c.restore()
    }
    c.restore()
  }
}

function harbor(c, index) {
  if (index % 2) {
    c.translate(384, 0)
    c.scale(-1, 1)
  }
  polygon(c, '#728a9a', [0, 141], [88, 130], [189, 151], [304, 127], [384, 137], [384, 166], [0, 166])
  polygon(c, '#436780', [0, 148], [97, 151], [210, 137], [323, 155], [384, 144], [384, 175], [0, 175])
  for (const [x, y, s] of [
    [72, 201, 0.46],
    [151, 236, 0.85],
  ]) {
    polygon(
      c,
      '#344e67',
      [x - s * 63, y - 17 * s],
      [x + 60 * s, y - 17 * s],
      [x + 36 * s, y],
      [x - s * 45, y],
    )
    polygon(c, '#fff4d9', [x - 50 * s, y - 24 * s], [x - 6 * s, y - 126 * s], [x - 6 * s, y - 24 * s])
    polygon(c, '#df7356', [x + 2 * s, y - 24 * s], [x + 2 * s, y - 107 * s], [x + 44 * s, y - 24 * s])
  }
  polygon(c, '#48566a', [211, 272], [250, 214], [326, 175], [384, 181], [384, 272])
  polygon(c, '#819374', [247, 225], [266, 178], [317, 166], [384, 169], [384, 213])
  polygon(c, '#fff4dd', [275, 185], [291, 85], [315, 85], [332, 185])
  polygon(c, '#c84c42', [281, 148], [286, 121], [322, 121], [326, 148])
  c.fillStyle = '#35495c'
  c.fillRect(282, 68, 42, 30)
  c.fillStyle = '#ffe18b'
  c.fillRect(290, 71, 26, 19)
  polygon(c, '#be483c', [276, 68], [303, 45], [330, 68])
}

function teahouse(c, index) {
  const x = index % 2 ? 237 : 118
  for (let j = 0; j < 3; j++) {
    const y = 126 - 36 * j,
      w = 110 - j * 17
    c.fillStyle = '#b8543f'
    c.fillRect(x - 45, y, 90, 35)
    polygon(
      c,
      '#343f47',
      [x - w, y],
      [x - 42, y - 10],
      [x, y - 31],
      [x + 42, y - 10],
      [x + w, y],
      [x + 51, y + 9],
      [x - 51, y + 9],
    )
  }
  polygon(c, '#476d57', [0, 150], [127, 175], [259, 143], [384, 166], [384, 208], [0, 183])
  for (let j = 0; j < 30; j++) {
    c.fillStyle = j % 2 ? '#f39593' : '#f9c9af'
    c.beginPath()
    c.arc((index % 2 ? 48 : 352) + 68 * Math.sin(j * 5), 70 + Math.cos(j * 7) * 77, 20, 0, 2 * Math.PI)
    c.fill()
  }
}
function canal(c, index) {
  for (let i = 0; i < 8; i++) {
    const x = i * 48,
      y = 82 + 33 * Math.cos(i * 2 + index)
    c.fillStyle = ['#ffc481', '#eb8561', '#f3deae'][i % 3]
    c.fillRect(x, y, 48, 173 - y)
    c.fillStyle = '#ab473a'
    c.fillRect(x - 3, y, 54, 9)
    c.fillStyle = '#376d68'
    for (const k of [10, 29]) c.fillRect(x + k, y + 19, 11, 29)
  }
  polygon(c, '#244352', [84, 178], [143, 203], [288, 195], [311, 159], [302, 207], [163, 225], [111, 210])
}
function bay(c, index) {
  polygon(
    c,
    '#665c7e',
    [0, 162],
    [81, 66],
    [215, 67],
    [254, 143],
    [322, 82],
    [384, 153],
    [384, 166],
    [0, 177],
  )
  polygon(
    c,
    '#418275',
    [0, 119],
    [97, 157],
    [238, 159],
    [384, 100],
    [384, 162],
    [303, 168],
    [150, 165],
    [0, 198],
  )
  for (let i = 0; i < 4; i++) {
    const x = (index % 2 ? 315 : 57) + 19 * i
    polygon(c, i % 2 ? '#f4a490' : '#ed6b74', [104, 272], [x - 30 * i, 171 + 14 * i], [x - 48 * i, 261])
  }
}
export function drawPrint(c, region, index) {
  const palette = studios[region]
  c.save()
  if (index === 4) menu(c, palette)
  else {
    const x = index % 2 ? 94 : 269
    c.fillStyle = palette.skies[index]
    c.fillRect(0, 0, 384, 272)
    c.fillStyle = '#ffebb0'
    c.beginPath()
    c.arc(x, 99, 53, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = region === 'socal' ? '#54aea9' : '#6ea2af'
    c.fillRect(0, 160, 384, 112)
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#e3ebd0' : '#aaD9cb'
      c.fillRect((i * 83 + index * 36) % 370, 171 + ((i * 27) % 100), 25 + (i % 4) * 11, 3)
    }
    const draw =
      { socal: palms, atlantic: harbor, kyoto: teahouse, venice: canal, cape: bay }[region] ?? foothills
    draw(c, index)
  }
  c.restore()
}

// One sheet keeps every frame on a gallery rail in the same draw as the
// woodwork. The blank spot between the four prints is pure white, so
// unillustrated surfaces keep their vertex colours.
export function drawAlbum(canvas, region) {
  const c = canvas.getContext('2d')
  for (let i = 0; i < 4; i++) {
    c.save()
    c.translate((i % 2) * 384, Math.floor(i / 2) * 272)
    c.beginPath()
    c.rect(0, 0, 384, 272)
    c.clip()
    drawPrint(c, region, i)
    c.restore()
  }
  c.fillStyle = '#ffffff'
  c.fillRect(380, 268, 8, 8)
}

export function postcardUV(geometry, index) {
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      (index % 2) * 0.5 + 0.014 + uv.getX(i) * 0.472,
      Math.floor(index / 2) * -0.5 + 0.514 + uv.getY(i) * 0.472,
    )
  }
}
