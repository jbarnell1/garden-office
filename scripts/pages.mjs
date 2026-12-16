import { assembleSite, writeSite } from './site.mjs'

await writeSite(new URL('../dist/', import.meta.url), await assembleSite())
