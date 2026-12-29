/**
 * Songs out of a playlist exported to a file. Exportify, TuneMyMusic and
 * Soundiiz each name their columns differently and split them by a comma or a
 * semicolon; a plain list with one song per line works too.
 */
export const MAX_SONGS = 1000
const MAX_TEXT = 200

const TITLE_COLUMNS = ['track name', 'track title', 'song name', 'title', 'song', 'track', 'name', 'песна', 'наслов', 'kënga', 'titulli']
const ARTIST_COLUMNS = ['artist name(s)', 'artist name', 'artist names', 'artists', 'artist', 'изведувач', 'artisti']

/** Rows of a delimited text; a quoted field may hold the delimiter, a doubled quote or a new line. */
function rowsOf(text, delimiter) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const endField = () => { row.push(field.trim()); field = '' }
  const endRow = () => { endField(); if (row.some(Boolean)) rows.push(row); row = [] }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') { field += '"'; i++ }
      else quoted = false
    } else if (c === '"' && !field.trim()) { quoted = true; field = '' }
    else if (c === delimiter) endField()
    else if (c === '\n') endRow()
    else field += c
  }
  endRow()
  return rows
}

const columnOf = (header, names) => {
  for (const name of names) {
    const at = header.indexOf(name)
    if (at >= 0) return at
  }
  return -1
}

/** @returns {{title: string, artist: string}[]} without repeats; empty when nothing was found */
export function songsOf(content) {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const firstLine = text.split('\n', 1)[0]
  const delimiter = [',', ';', '\t'].reduce((best, each) =>
    (firstLine.split(each).length > firstLine.split(best).length ? each : best))
  const header = (rowsOf(firstLine, delimiter)[0] || []).map((cell) => cell.toLowerCase())
  const title = columnOf(header, TITLE_COLUMNS)
  const artist = columnOf(header, ARTIST_COLUMNS)

  const songs = title >= 0
    ? rowsOf(text, delimiter).slice(1).map((row) => ({ title: row[title] || '', artist: (artist >= 0 && row[artist]) || '' }))
    // No header: each line is a song as somebody wrote it.
    : text.split('\n').map((line) => ({ title: line.trim(), artist: '' }))

  const seen = new Set()
  return songs
    .map((song) => ({ title: song.title.slice(0, MAX_TEXT), artist: song.artist.slice(0, MAX_TEXT) }))
    .filter((song) => {
      const key = `${song.title}|${song.artist}`.toLowerCase()
      if (!song.title || seen.has(key)) return false
      seen.add(key)
      return true
    })
}
