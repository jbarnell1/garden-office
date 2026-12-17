// Presentation only. These ids survive a floor change and never enter the
// list of workers, assignments or personalized portrait metadata.
export const officeCats = Object.freeze(
  [
    { id: 'marmalade', name: 'Marmalade', coat: 'Ginger tabby' },
    { id: 'juniper', name: 'Juniper', coat: 'Cascadia tuxedo' },
    { id: 'poppy', name: 'Poppy', coat: 'SoCal calico' },
    { id: 'harbor', name: 'Harbor', coat: 'New England blue point' },
  ].map((cat) => Object.freeze(cat)),
)

/** @param {unknown} [id] */
export const officeCat = (id) => officeCats.find((cat) => cat.id === id) ?? officeCats[0]
