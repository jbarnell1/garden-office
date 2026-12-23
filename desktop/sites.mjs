import { siteRules } from '../public/site-policy.js'

// Private builds replace only this array during reviewed packaging.
// Never load policy from a project, agent output, URL, or a web page.
export const sites = siteRules([])
