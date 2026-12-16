// Project and postcard vocabulary. Each first choice is the original room.
// This module stays free of scene imports for server-side preference checks.
export const decorChoices = Object.freeze({
  gallery: Object.freeze(['books', 'vinyl', 'terrarium', 'model']),
  planter: Object.freeze(['seasonal', 'herbs', 'birdhouses', 'lanterns']),
  rug: Object.freeze(['classic', 'sunrise', 'tide', 'quilt']),
  nook: Object.freeze(['linen', 'indigo', 'rose', 'moss']),
})

function record(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const proto = Object.getPrototypeOf(input)
  return proto === Object.prototype || proto === null
}

export function validDecor(input) {
  return (
    record(input) &&
    Object.entries(input).every(
      ([key, value]) => Object.hasOwn(decorChoices, key) && decorChoices[key].includes(value),
    )
  )
}

export function cleanDecor(input) {
  const result = {}
  if (!record(input)) return result
  for (const [key, choices] of Object.entries(decorChoices)) {
    if (Object.hasOwn(input, key) && choices.indexOf(input[key]) > 0) result[key] = input[key]
  }
  return result
}
