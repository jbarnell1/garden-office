// Quick questions, such as the version or a list, need nothing extra.
export const lookupEnv = () => ({
  ...process.env,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_AUTOUPDATER: '1',
})

// Someone's work gets the Claude Code they have in a terminal. The setting
// above also hides commands and agents, so it stays out unless they set it.
// Updates wait, because the office has checked this exact program.
export const workEnv = () => ({ ...process.env, DISABLE_AUTOUPDATER: '1' })
