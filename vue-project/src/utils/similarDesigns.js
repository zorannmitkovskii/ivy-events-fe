/**
 * Designs of the same occasion that share the most styles with this one: under
 * a design's example and on its page written at build time.
 */
export function similarDesigns(design, designs, most = 6) {
  const styles = design.styles || []
  const shared = (other) => (other.styles || []).filter((style) => styles.includes(style)).length
  return designs
    .filter((other) => other.id !== design.id && other.category === design.category && shared(other))
    .sort((a, b) => shared(b) - shared(a))
    .slice(0, most)
}
