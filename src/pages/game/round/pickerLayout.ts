// Pure sizing of the category picker: the largest type at which every tile still shows its
// whole name and a useful part of its description. Text is measured by estimated character
// widths instead of the DOM, so a layout is known before the first tile is rendered.
//
// The `em` constants mirror the tile markup; change them together with it.

/** Space between tiles, in px. The rendered grids must use the same values. */
export const COLUMNS_TILE_GAP = 10
export const LIST_TILE_GAP = 8

/** Groups stand clearly further apart than tiles, more so on a wide screen. */
const GROUP_GAP = { ratio: 1 / 28, min: 32, max: 72 }

const FONT_STEP = 0.5
const COLUMNS_FONT = { min: 14, max: 38 }
const COLUMNS_ROW = { min: 44, max: 180 }
/** Row of the scrolling fallback: height is no longer scarce, so tiles get a comfortable one. */
const FALLBACK_ROW_HEIGHT = 72

/** A phone is tapped at arm's length: a long list scrolls instead of shrinking below these. */
const LIST_FONT = { min: 20, max: 26 }
/** A name on one line reads better than a wrapped one, even at slightly smaller type. */
const LIST_ONE_LINE_FONT = { min: 18, max: LIST_FONT.max }
const LIST_ROW = { min: 72, max: 92 }

const MAX_NAME_LINES = 3
/** Longer descriptions are clamped (the tile's tooltip has the rest) rather than shrink the type. */
const MIN_DESCRIPTION_LINES = 2

/** Average glyph widths; the name is semibold, so it runs wider than the description. */
const NAME_CHAR_EM = 0.59
const DESCRIPTION_CHAR_EM = 0.56
const BADGE_CHAR_EM = 0.6

const NAME_LINE_HEIGHT = 1.17
const DESCRIPTION_LINE_HEIGHT = 1.3
const DESCRIPTION_FONT = { ratio: 0.6, min: 12, max: 20 }

const RING_EM = 2.2
const RING_TEXT_EM = 0.8
/** Keeps the count inside the ring when the row, not the font, limits the ring. */
const RING_TEXT_RATIO = 0.4

/** Everything beside the text column: ring, its gap, horizontal padding and border. */
const TILE_CHROME_EM = RING_EM + 1.7
const DICE_ICON_EM = 1.4
/** The badge's padding and its gap to the name, in the name's em. */
const BADGE_CHROME_EM = 1.2
const BADGE_FONT_RATIO = 0.8
/** The star after the badge text with its gap, in the badge's em. */
const BADGE_STAR_EM = 1.2

/** Vertical px a row loses to padding and border around the ring, a name, a name with description. */
const RING_INSET = 10
const NAME_INSET = 12
const TEXT_INSET = 14
/** The badge is the tallest thing in a one-line name. */
const BADGE_HEIGHT_EM = 1.55

export interface PickerTile {
  name: string
  /** Empty when the category has none. */
  description: string
  /** Text of the badge without its star, e.g. `×1.2` or `12`. */
  badge: string
  /** The Random tile has a dice icon in front of its name. */
  isRandom: boolean
}

/** All sizes in px. */
export interface PickerLayout {
  /** Tile columns of each group, in the order of the groups; at least 1. */
  columns: number[]
  columnWidth: number
  rowHeight: number
  nameFontSize: number
  descriptionFontSize: number
  ringSize: number
  ringTextSize: number
}

type Grid = Pick<PickerLayout, 'columns' | 'columnWidth' | 'rowHeight'>

interface TileFit {
  nameLines: number
  descriptionLines: number
  /** Description lines left under the name; negative when the name alone overflows. */
  descriptionRoom: number
  fits: boolean
}

function clamp(min: number, value: number, max: number): number {
  return Math.max(min, Math.min(value, max))
}

export function computeGroupGap(width: number): number {
  return clamp(GROUP_GAP.min, width * GROUP_GAP.ratio, GROUP_GAP.max)
}

function getDescriptionFontSize(nameFontSize: number): number {
  return clamp(DESCRIPTION_FONT.min, nameFontSize * DESCRIPTION_FONT.ratio, DESCRIPTION_FONT.max)
}

/** Greedy word wrap. `Infinity` when a word is longer than the line, so such a size never fits. */
function countLines(text: string, charsPerLine: number): number {
  let lines = 1
  let used = 0
  for (const word of text.trim().split(/\s+/)) {
    if (word.length > charsPerLine)
      return Infinity
    const extended = used === 0
      ? word.length
      : used + 1 + word.length
    if (extended > charsPerLine) {
      lines++
      used = word.length
    }
    else {
      used = extended
    }
  }
  return lines
}

function fitTile(tile: PickerTile, fontSize: number, columnWidth: number, rowHeight: number): TileFit {
  const textEm = columnWidth / fontSize - TILE_CHROME_EM
  const badgeEm = BADGE_CHROME_EM
    + BADGE_FONT_RATIO * (tile.badge.length * BADGE_CHAR_EM + BADGE_STAR_EM)
  const iconEm = tile.isRandom
    ? DICE_ICON_EM
    : 0
  const nameLines = countLines(tile.name, Math.floor((textEm - iconEm - badgeEm) / NAME_CHAR_EM))
  const nameHeight = nameLines * fontSize * NAME_LINE_HEIGHT

  const descriptionFontSize = getDescriptionFontSize(fontSize)
  const descriptionLines = tile.description.trim()
    ? countLines(
        tile.description,
        Math.floor(textEm * fontSize / (descriptionFontSize * DESCRIPTION_CHAR_EM)),
      )
    : 0
  const descriptionRoom = Math.floor(
    (rowHeight - TEXT_INSET - nameHeight) / (descriptionFontSize * DESCRIPTION_LINE_HEIGHT),
  )

  return {
    nameLines,
    descriptionLines,
    descriptionRoom,
    fits: nameLines <= MAX_NAME_LINES
      && nameHeight <= rowHeight - NAME_INSET
      && fontSize * BADGE_HEIGHT_EM <= rowHeight - RING_INSET
      && descriptionRoom >= Math.min(descriptionLines, MIN_DESCRIPTION_LINES),
  }
}

/** `undefined` when some tile is rejected at every size of the range. */
function findLargestFont(
  tiles: PickerTile[],
  { columnWidth, rowHeight }: Grid,
  range: { min: number, max: number },
  accepts: (fit: TileFit) => boolean,
): number | undefined {
  for (let fontSize = range.max; fontSize >= range.min; fontSize -= FONT_STEP) {
    if (tiles.every(tile => accepts(fitTile(tile, fontSize, columnWidth, rowHeight))))
      return fontSize
  }
  return undefined
}

/** Row in which the tile shows its name and at least one line of its description. */
function getNeededRowHeight(tile: PickerTile, fontSize: number, columnWidth: number): number {
  const { nameLines, descriptionLines } = fitTile(tile, fontSize, columnWidth, 0)
  // An overlong word counts as infinitely many lines; the tile breaks it and clamps the name.
  const nameHeight = Math.min(nameLines, MAX_NAME_LINES) * fontSize * NAME_LINE_HEIGHT
  const descriptionHeight = descriptionLines > 0
    ? getDescriptionFontSize(fontSize) * DESCRIPTION_LINE_HEIGHT
    : 0
  return Math.ceil(TEXT_INSET + nameHeight + descriptionHeight)
}

function createLayout(grid: Grid, fontSize: number): PickerLayout {
  const ringSpace = grid.rowHeight - RING_INSET
  return {
    ...grid,
    nameFontSize: fontSize,
    descriptionFontSize: getDescriptionFontSize(fontSize),
    ringSize: Math.min(fontSize * RING_EM, ringSpace),
    ringTextSize: Math.min(fontSize * RING_TEXT_EM, ringSpace * RING_TEXT_RATIO),
  }
}

/**
 * Lays all groups side by side with equally wide tiles. `width` and `height` are those of the
 * area holding the tiles alone, without group headings; `groupGap` separates the groups.
 */
export function fitPickerColumns(
  groups: PickerTile[][],
  width: number,
  height: number,
  groupGap: number,
): PickerLayout {
  const tiles = groups.flat()
  const mostTiles = Math.max(0, ...groups.map(group => group.length))

  function createGrid(columns: number[], rowHeight: number): Grid {
    const total = columns.reduce((sum, count) => sum + count, 0)
    const gaps = groupGap * (groups.length - 1) + COLUMNS_TILE_GAP * (total - groups.length)
    return {
      columns,
      columnWidth: Math.max(0, (width - gaps) / Math.max(1, total)),
      rowHeight,
    }
  }

  // Few rows make tall but narrow tiles, many rows wide but low ones: which allows the largest
  // type depends on the names, so every row count is tried.
  let best: { grid: Grid, fontSize: number } | undefined
  for (let rows = 1; rows <= mostTiles; rows++) {
    const rowHeight = Math.min(
      (height - COLUMNS_TILE_GAP * (rows - 1)) / rows,
      COLUMNS_ROW.max,
    )
    if (rowHeight < COLUMNS_ROW.min)
      break
    // An empty group keeps a column, for its heading.
    const grid = createGrid(groups.map(group => Math.max(1, Math.ceil(group.length / rows))), rowHeight)
    const fontSize = findLargestFont(tiles, grid, COLUMNS_FONT, fit => fit.fits)
    if (fontSize !== undefined && (!best || fontSize > best.fontSize))
      best = { grid, fontSize }
  }
  if (best)
    return createLayout(best.grid, best.fontSize)

  // Nothing fits, so the groups scroll.
  return createLayout(createGrid(groups.map(() => 1), FALLBACK_ROW_HEIGHT), COLUMNS_FONT.min)
}

/** Lays one group in a single column. `width` and `height` are those of the scrolling list. */
export function fitPickerList(tiles: PickerTile[], width: number, height: number): PickerLayout {
  const rows = Math.max(1, tiles.length)
  const rowHeight = clamp(
    LIST_ROW.min,
    (height - LIST_TILE_GAP * (rows - 1)) / rows,
    LIST_ROW.max,
  )
  const grid: Grid = {
    columns: [1],
    columnWidth: Math.max(0, width),
    rowHeight,
  }
  const fontSize = findLargestFont(tiles, grid, LIST_ONE_LINE_FONT, fit => fit.fits && fit.nameLines === 1)
    ?? findLargestFont(tiles, grid, LIST_FONT, fit => fit.fits)
  if (fontSize !== undefined)
    return createLayout(grid, fontSize)

  // Nothing fits the usual row. The list scrolls anyway, so the rows grow rather than cut the text.
  const neededRowHeight = Math.max(
    ...tiles.map(tile => getNeededRowHeight(tile, LIST_FONT.min, grid.columnWidth)),
  )
  return createLayout({
    ...grid,
    rowHeight: Math.max(rowHeight, neededRowHeight),
  }, LIST_FONT.min)
}

/** Lines to clamp the tile's description to; 0 when it has none, otherwise at least 1. */
export function countDescriptionLines(tile: PickerTile, layout: PickerLayout): number {
  const { descriptionLines, descriptionRoom } = fitTile(
    tile,
    layout.nameFontSize,
    layout.columnWidth,
    layout.rowHeight,
  )
  if (descriptionLines === 0)
    return 0
  return Math.max(1, Math.min(descriptionLines, descriptionRoom))
}
