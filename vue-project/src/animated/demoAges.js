/**
 * Which birthday each design's example celebrates: chosen to suit its theme and
 * different from its neighbours', so the catalogue does not show one age over
 * and over. The catalogue's pictures (`public/thumbnails`) are drawn with the
 * same ages (animacii/_proverka/slicki-rodendeni.mjs). Examples only: the age
 * on an invitation is the one its owner enters.
 */
const DEMO_AGES = {
  // Children's: 1 to 13.
  'kids-space': 7, 'kids-dinosaurs': 5, 'kids-unicorn': 6, 'kids-pirates': 8, 'kids-princess': 4,
  'kids-superheroes': 9, 'kids-safari': 3, 'kids-under-the-sea': 5, 'kids-farm': 2, 'kids-circus': 6,
  'kids-racing': 8, 'kids-construction': 4, 'kids-train': 3, 'kids-robots': 10, 'kids-wizard': 11,
  'kids-fairies': 7, 'kids-teddy-picnic': 1, 'kids-candy-land': 6, 'kids-ice-cream': 4, 'kids-cake': 5,
  'kids-balloons': 1, 'kids-football': 9, 'kids-basketball': 12, 'kids-ballerina': 7, 'kids-little-star': 1,
  'kids-penguins': 3, 'kids-bees': 2, 'kids-flower-garden': 4, 'kids-kittens': 6, 'kids-puppies': 5,
  'kids-dragon-knight': 8, 'kids-ninjas': 10, 'kids-wild-west': 7, 'kids-aliens': 9, 'kids-pixel-game': 11,
  'kids-blocks': 5, 'kids-little-artist': 6, 'kids-rock-star': 12, 'kids-mad-scientist': 10, 'kids-camping': 8,
  'kids-planes': 3, 'kids-beach': 7, 'kids-snowman': 4, 'kids-pyjama-party': 11, 'kids-tea-party': 5,
  'kids-pizza': 9, 'kids-monsters': 2, 'kids-storybook': 6, 'kids-funfair': 8, 'kids-firefighters': 5,
  'kids-red-riding-hood': 4, 'kids-cinderella': 6, 'kids-snow-white': 7, 'kids-pinocchio': 5, 'kids-alice': 9,
  'kids-three-pigs': 3, 'kids-pop-concert': 10, 'kids-rescue-team': 4, 'kids-animal-detectives': 8,
  'kids-gamer': 13, 'kids-parkour': 12, 'kids-capybara': 7, 'kids-axolotl': 9, 'kids-surprise-capsule': 6,
  'kids-slime': 8, 'kids-anime-heroes': 11, 'kids-vlogger': 13, 'kids-living-toys': 3, 'kids-koala-family': 2,
  'kids-mixed-up': 10,
  // Grown-ups': every one another.
  'bday-golden-balloons': 40, 'bday-champagne': 50, 'bday-vintage': 60, 'bday-well-aged': 55, 'bday-art-deco': 45,
  'bday-neon-sign': 25, 'bday-disco': 47, 'bday-vinyl': 52, 'bday-mixtape': 44, 'bday-premiere': 36,
  'bday-front-page': 65, 'bday-magazine': 30, 'bday-boarding-pass': 33, 'bday-departures': 38, 'bday-mileage': 64,
  'bday-road-sign': 51, 'bday-classic-car': 70, 'bday-poker-night': 42, 'bday-jackpot': 77,
  'bday-cocktail-bar': 32, 'bday-kafana': 48, 'bday-embroidery': 75, 'bday-barbecue': 57, 'bday-garden-party': 62,
  'bday-peonies': 59, 'bday-rose-gold': 31, 'bday-black-tie': 35, 'bday-masquerade': 39, 'bday-red-carpet': 29,
  'bday-crown': 28, 'bday-around-the-sun': 41, 'bday-constellation': 27, 'bday-tree-rings': 80,
  'bday-new-chapter': 46, 'bday-typewriter': 71, 'bday-typography': 26, 'bday-passport': 34, 'bday-polaroids': 37,
  'bday-marble-and-gold': 54, 'bday-rock-concert': 49, 'bday-jazz-club': 63, 'bday-karaoke': 43,
  'bday-festival': 22, 'bday-synthwave': 24, 'bday-next-level': 21, 'bday-jersey': 23, 'bday-mountain': 53,
  'bday-sailing': 58, 'bday-tropical-night': 20, 'bday-pool-party': 19, 'bday-fishing': 67, 'bday-surprise': 61,
  'bday-pocket-watch': 72, 'bday-calendar': 66, 'bday-cake-and-sparklers': 18,
};

/** @returns {number} the example's age; a design not listed yet has a plain one */
export function demoAgeOf(id, adult = false) {
  return DEMO_AGES[id] ?? (adult ? 40 : 5);
}
