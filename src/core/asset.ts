/** Address of a file in public/. Works when the game is not at the site root. */
export const asset = (path: string): string => `${import.meta.env.BASE_URL}${path}`
