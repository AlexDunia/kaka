// Respect the Vite base path when loading local PNG assets.
export const pngIconUrl = (name) => `${import.meta.env?.BASE_URL ?? '/'}icons/3d/${name}.png`
export const fieldIconStyle = (name) => ({ '--rh-field-icon': `url("${pngIconUrl(name)}")` })
