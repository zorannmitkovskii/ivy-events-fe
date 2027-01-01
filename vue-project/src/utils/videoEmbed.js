const YOUTUBE = /^https:\/\/(?:youtu\.be\/|(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([A-Za-z0-9_-]{11})(?:[?&#/].*)?$/
const VIMEO = /^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{6,12})(?:[?#/].*)?$/

/** The player of a YouTube or Vimeo video, in its mode without tracking cookies; null for any other link (VD-68). */
export function videoEmbed(url) {
  const youtube = YOUTUBE.exec(url ?? '')
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1`
  const vimeo = VIMEO.exec(url ?? '')
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}?dnt=1&autoplay=1` : null
}
