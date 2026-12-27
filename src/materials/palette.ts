/**
 * The locked palette, from ASSETS.md. Store as constants, never hardcode a
 * colour in a material.
 */

export const EXTERIOR = {
  renderCream: 0xd8cdba,
  renderStain: 0x8a7c68,
  marbleStep: 0xc9c4b8,
  ironLace: 0x2e2a26,
  neonPink: 0xff3e8a,
  neonCyan: 0x3ee8ff,
  tapeBlue: 0x1b3a6b,
  /**
   * Not in ASSETS.md, same class of assumption as the glove colour.
   *
   * `bitumen` is Fitzroy Street, which ASSETS.md asks to read wet even though
   * it has not rained. `sky` is 3pm February and is deliberately pale and hot
   * rather than a postcard blue, for the same reason `ROOM_1A.daylight` is
   * blown: it is the exposure reference for every exterior shot.
   *
   * `signBoard` is the dark backing the neon is mounted on.
   */
  bitumen: 0x2b2b2e,
  sky: 0xf1f4f3,
  signBoard: 0x241f1c,
  /**
   * The back yard. Same class of assumption again, all of it flagged in
   * CLAUDE.md.
   *
   * `grassDry` is St Kilda at the end of February, so it is khaki and not
   * green. `weed` is what is still alive in the shade of the fence.
   */
  grassDry: 0x8f8b5e,
  weed: 0x5f6b3e,
  paling: 0x6b5c47,
  corrugate: 0x969a94,
  rust: 0x7a4526,
} as const

export const INTERIOR = {
  nicotine: 0xc4b393,
  carpetBrown: 0x5c4433,
  timberDark: 0x3b2a1e,
  brassVerdigris: 0x7a8a6b,
  curtainMaroon: 0x5a2730,
} as const

export const ROOM_1A = {
  wallpaperFloral: 0xb8a48c,
  sunWarm: 0xffe0b0,
  /**
   * ASSETS.md lists `sun-shadow` as `#6E6croll`, which is not a colour. The
   * note in that table gives `#6E6255` as the intended value. Using that.
   */
  sunShadow: 0x6e6255,
  bedspreadRose: 0x9c6b72,
  crystalDress: 0xe8e2d6,
  /**
   * What you see through the sash at 3pm. Not in ASSETS.md, so it is an
   * assumption like the glove colour.
   *
   * It is deliberately near white rather than sky blue. A real photograph of a
   * sunlit room blows its windows out, and BRIEF.md asks room 1A to photograph
   * like a real estate listing. A correctly exposed sky outside would make the
   * interior read as the dark thing in frame, which is the opposite of the point.
   */
  daylight: 0xfff6e6,
} as const

/**
 * St Kilda Police Station, after hours. A 1994 squad room under fluorescent
 * light: green-grey lino, cream walls with a dark dado, timber desks and beige
 * computer plastic. Scene 2 assumptions, kept together so the room can be
 * regraded in one place.
 */
export const POLICE = {
  floor: 0x5a675f,
  floorDark: 0x4c5851,
  floorLine: 0x6b7a71,
  wall: 0xc2bfa9,
  wainscot: 0x4d5e57,
  trim: 0x45352a,
  desk: 0x6d533c,
  deskEdge: 0x543e2c,
  metal: 0x727b78,
  cabinet: 0x68736e,
  beige: 0xc9c2ae,
  beigeDark: 0xa69f8d,
  screen: 0x03140b,
  phosphor: 0x8dff9e,
  night: 0x0d1830,
  lampGreen: 0x1f4a36,
  paper: 0xe4dcc4,
  cork: 0x9a7b55,
  chair: 0x533b36,
  bin: 0x343b39,
  copBlue: 0x1e3f66,
  glass: 0x9eb5a8,
  warmGlow: 0xffd9a0,
} as const

/**
 * Mahoney's Bar, Fitzroy Street, before the lunch crowd. A 1994 St Kilda
 * public bar: warm ochre wallpaper over a dark timber dado, worn floorboards,
 * a burgundy runner, brass rails and glass, and late-morning daylight through
 * the front window. Scene 3 assumptions, kept together so the room can be
 * regraded in one place.
 */
export const BAR = {
  wall: 0xb39162,
  wainscot: 0x4a2c1c,
  trim: 0x32200f,
  timber: 0x6a4226,
  timberDark: 0x3e2514,
  counterTop: 0x7a5330,
  brass: 0xb58a45,
  burgundy: 0x5c1f24,
  burgundyDark: 0x3d1418,
  vinyl: 0x7a2428,
  green: 0x264a38,
  paper: 0xece2c8,
  black: 0x181411,
  mirror: 0x93a29b,
  chrome: 0xb9bfc0,
  bottleGreen: 0x2f5a3a,
  bottleAmber: 0x9a5a1e,
  bottleClear: 0xc7d0c4,
  bottleRed: 0x7a2420,
  glass: 0xbfd0cf,
  chalkboard: 0x1f2a24,
  chalk: 0xe6e0cf,
  lampGreen: 0x244535,
  lampWarm: 0xffc47a,
  stoolVinyl: 0x6e1f22,
} as const

/**
 * The Paradise Lodge, Fitzroy Street, reception and stair hall. Chapter 2,
 * scene 4. A warm Edwardian guesthouse lobby: sage-cream striped wallpaper
 * over a dark timber dado, oak boards under a burgundy rug, a polished
 * reception desk and key rack, and afternoon light through lace curtains.
 * Scene 4 assumptions, kept together so the room can be regraded in one place.
 */
export const LODGE = {
  floor: 0x6a4a2f,
  wall: 0xb1a584,
  wallDark: 0x9d9173,
  wainscot: 0x4a3626,
  trim: 0x35261a,
  timber: 0x6b4b2f,
  timberDark: 0x3e2b1c,
  deskTop: 0x704d2f,
  brass: 0xb48a46,
  carpet: 0x5c2730,
  carpetDark: 0x3f1a21,
  carpetGold: 0xb08a52,
  cream: 0xe8dfca,
  lace: 0xf2eee2,
  paper: 0xe9e0c8,
  black: 0x1b1612,
  leather: 0x6e3b25,
  leatherDark: 0x4a2517,
  green: 0x2f4a3b,
  plant: 0x3f5f3a,
  pot: 0x8a5a32,
  lampShade: 0xf0d49a,
  lampWarm: 0xffd08a,
  key: 0xc9a85a,
  glass: 0xbfd0cf,
  maroon: 0x5c3038,
  olive: 0x5f5a3e,
} as const

/**
 * Sterling & Co., solicitors. Chapter 2, scene 5.
 *
 * A Victorian professional office in the late afternoon: bottle-green walls
 * with gold paper, dark mahogany trim and desk, oxblood leather, cream
 * parchment, brass fittings and a warm green-shaded desk lamp.
 */
export const OFFICE = {
  floor: 0x5b3e29,
  wall: 0x415345,
  wallDark: 0x36463a,
  wainscot: 0x3b2a1d,
  trim: 0x2d2016,
  mahogany: 0x5a3523,
  mahoganyDark: 0x392015,
  deskTop: 0x643a26,
  leatherTop: 0x2e4a3a,
  brass: 0xb48a46,
  brassDark: 0x866630,
  carpet: 0x5a242b,
  carpetDark: 0x3b161c,
  carpetGold: 0xc0a066,
  cream: 0xe9dfc8,
  paper: 0xebe2cc,
  parchment: 0xe6d9b8,
  black: 0x1a1613,
  leather: 0x5c2a25,
  leatherDark: 0x3c1c19,
  green: 0x24402f,
  lampShade: 0x1f5a3c,
  lampWarm: 0xffd28a,
  plant: 0x3d5e39,
  pot: 0x8a6a34,
  steel: 0x34403c,
  steelDark: 0x232c29,
  coat: 0x4b3f36,
  blind: 0xd8ccb0,
  sky: 0xf2c98a,
} as const

/**
 * The National Bank, Fitzroy Street branch. Chapter 2, scene 6.
 *
 * A bright 1960s banking chamber on the Monday morning: cream plaster above
 * a dark green dado, terrazzo tiles, mahogany and cream marble at the counter,
 * plenty of brass, Steel grey for the vault and warm morning light.
 */
export const BANK = {
  floor: 0xd8cfb6,
  wall: 0xe2d8bf,
  wainscot: 0x2f4439,
  wainscotDark: 0x24362d,
  trim: 0x2a2118,
  mahogany: 0x5a3523,
  mahoganyDark: 0x392015,
  marble: 0xdcd3bd,
  brass: 0xb9924c,
  brassDark: 0x866630,
  steel: 0x34403c,
  steelMid: 0x46534f,
  steelDark: 0x232c29,
  steelLight: 0x5f6f6a,
  paper: 0xefe6d0,
  black: 0x1a1613,
  green: 0x2f5a45,
  leather: 0x2e4a3a,
  leatherDark: 0x3c1c19,
  plant: 0x3d5e39,
  pot: 0x9a7a3c,
  blind: 0xe4d9bc,
} as const

/**
 * Miller's hands. The only part of him the player sees until the last shot.
 *
 * ASSETS.md gives no glove colour and the palette has no token for one, so
 * `glove` is an assumption: pale cream latex, which is what a 1994 Victorian
 * crime scene would actually have. Change this one value if that is wrong.
 *
 * `cuff` is not an assumption. IMAGE-PROMPTS.md puts Miller in a white
 * business shirt with the sleeves buttoned at the wrist, and CLAUDE.md's
 * ageing table has scene 1 cuffs clean and buttoned.
 */
export const HANDS = {
  glove: 0xd9d2be,
  gloveSeam: 0xc7bfa8,
  cuff: 0xf2f0ea,
  cuffShadow: 0xd8d4c8,
} as const

/**
 * Test room only. Never ships. Deliberately outside the locked palette so a
 * grey box is never mistaken for authored geometry.
 */
export const GREYBOX = {
  floor: 0x6f6f6f,
  wall: 0x9a9a9a,
  prop: 0xb4b4b4,
  propAlt: 0x808080,
} as const
