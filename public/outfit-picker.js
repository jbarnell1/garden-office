import { faces, swatches, dressedLook } from './wardrobe.js'
import { icon } from './studio-ui.js'

export function outfitPicker(p, portraits) {
  return `<div class="wardrobe">
    <img class="fitting" width="104" height="104" alt="Outfit preview">
    <div>
      <div class="cast-options" role="radiogroup" aria-label="Appearance">${portraits
        .slice(0, faces)
        .map(
          (src, i) =>
            `<label><input type="radio" name="look" aria-label="Appearance ${i + 1}" value="${i}" ${p.sprite === i ? 'checked' : ''}><img alt="" src="${src}"></label>`,
        )
        .join('')}</div>
      <div class="knit-title">Knitwear · <output></output></div>
      <div class="skeins" role="radiogroup" aria-label="Knitwear">${swatches.map(({ name, knit }, i) => `<label title="${name}"><input type="radio" aria-label="${name}" name="knit" value="${i ? name : ''}" ${(p.knit ?? 'Original') === name ? 'checked' : ''}><span ${knit ? `style="--yarn:#${knit.toString(16).padStart(6, '0')}"` : ''}>${knit ? icon('check', 14) : icon('refresh-cw', 13)}</span></label>`).join('')}</div>
    </div>
  </div>`
}
export function bindOutfit(form, preview) {
  const update = () => {
    const { look, knit } = form.elements
    form.querySelector('.knit-title output').value = knit.value || 'Original'
    form.querySelector('.fitting').src = preview(dressedLook(Number(look.value), knit.value))
  }
  form.querySelector('.wardrobe').addEventListener('change', update)
  update()
}
