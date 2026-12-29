/**
 * The designs' example texts in the other two languages. The presets keep the
 * Macedonian ones: an entry is recognised as an example by them
 * (isExampleItem), so they are translated only where they are drawn.
 */
const EXAMPLE_TEXTS = {
  // The day's programme
  'Домот на младоженецот': { sq: 'Shtëpia e dhëndrit', en: 'The groom’s home' },
  'Домот на невестата': { sq: 'Shtëpia e nuses', en: 'The bride’s home' },
  'Црква „Св. Јован Канео“': { sq: 'Kisha “Shën Jovan Kaneo”', en: 'Church of St. John at Kaneo' },
  'Летна тераса покрај езерото': { sq: 'Tarracë verore pranë liqenit', en: 'Summer terrace by the lake' },
  'Црква „Св. Ѓорѓија“': { sq: 'Kisha “Shën Gjergji”', en: 'Church of St. George' },
  'Градина „Бор“': { sq: 'Kopshti “Bor”', en: 'Bor Garden' },
  'Црква „Св. Димитрија“': { sq: 'Kisha “Shën Dimitri”', en: 'Church of St. Demetrius' },
  'Винарија „Стара лоза“': { sq: 'Kantina e verës “Stara Loza”', en: 'Stara Loza Winery' },
  'Урбан лофт „Широк сокак“': { sq: 'Loft urban “Shirok Sokak”', en: 'Shirok Sokak Urban Loft' },
  'Соборен храм „Св. Климент Охридски“': { sq: 'Katedralja “Shën Klimenti i Ohrit”', en: 'Cathedral of St. Clement of Ohrid' },
  'Сала „Бела градина“': { sq: 'Salla “Bela Gradina”', en: 'Bela Gradina Hall' },
  'Црква „Св. Кирил и Методиј“': { sq: 'Kisha “Shën Kirili dhe Metodi”', en: 'Church of Sts. Cyril and Methodius' },
  'Вила „Сонце“': { sq: 'Vila “Sonce”', en: 'Villa Sonce' },

  // Coastal Breeze
  'Се запознавме на летниот фестивал во Охрид, на истата клупа покрај езерото.': {
    sq: 'U njohëm në festivalin veror në Ohër, në të njëjtin stol pranë liqenit.',
    en: 'We met at the summer festival in Ohrid, on the same bench by the lake.',
  },
  'Прва вечера во Стариот град и прошетка до Канео на зајдисонце.': {
    sq: 'Darka e parë në qytetin e vjetër dhe një shëtitje deri në Kaneo në perëndim të diellit.',
    en: 'A first dinner in the Old Town and a walk to Kaneo at sunset.',
  },
  'На брод среде езерото, со прстен скриен во корпа со смокви.': {
    sq: 'Në një varkë në mes të liqenit, me unazën e fshehur në një shportë me fiq.',
    en: 'On a boat in the middle of the lake, with the ring hidden in a basket of figs.',
  },

  // Editorial
  'Вечерите на поезијата во Струга: иста книга, иста клупа.': {
    sq: 'Mbrëmjet e poezisë në Strugë: i njëjti libër, i njëjti stol.',
    en: 'The poetry evenings in Struga: the same book, the same bench.',
  },
  'Прошетка покрај Црн Дрим и вечера со пастрмка.': {
    sq: 'Një shëtitje pranë Drinit të Zi dhe një darkë me troftë.',
    en: 'A walk along the Black Drin and a trout dinner.',
  },
  'На мостот на поезијата, со стих напишан само за неа.': {
    sq: 'Në urën e poezisë, me një varg të shkruar vetëm për të.',
    en: 'On the Bridge of Poetry, with a verse written only for her.',
  },

  // Elegant Chateau
  'Гроздобер во Тиквеш: таа береше, тој ги носеше гајбите.': {
    sq: 'Vjelja e rrushit në Tikvesh: ajo vilte, ai mbante arkat.',
    en: 'The grape harvest in Tikvesh: she picked, he carried the crates.',
  },
  'Дегустација на вино и вечера под лозите до доцна в ноќ.': {
    sq: 'Degustim vere dhe darkë nën hardhi deri vonë natën.',
    en: 'A wine tasting and dinner under the vines until late at night.',
  },
  'Во визбата, меѓу буриња, со шише од годината кога се запознавме.': {
    sq: 'Në bodrum, mes fuçive, me një shishe të vitit kur u njohëm.',
    en: 'In the cellar, among the barrels, with a bottle from the year we met.',
  },

  // Modern Collage
  'Фотографска изложба на Битола Филм Фестивал, иста омилена слика.': {
    sq: 'Një ekspozitë fotografike në Festivalin e Filmit në Manastir, e njëjta foto e preferuar.',
    en: 'A photo exhibition at the Bitola Film Festival, the same favourite picture.',
  },
  'Кафе на Широк сокак и прошетка до Гаудијанскиот парк.': {
    sq: 'Një kafe në Shirok Sokak dhe një shëtitje deri te parku.',
    en: 'Coffee on Shirok Sokak and a walk to the park.',
  },
  'На Пелистер, покрај Големото езеро, со фотоапаратот на самоокидач.': {
    sq: 'Në Pelister, pranë Liqenit të Madh, me aparatin në vetëshkrepje.',
    en: 'On Pelister, by the Big Lake, with the camera on self-timer.',
  },

  // Parisian Wedding
  'Студентска журка на Карпош, а потоа разговор што траеше до утрото.': {
    sq: 'Një festë studentore në Karposh, e pastaj një bisedë që zgjati deri në mëngjes.',
    en: 'A student party in Karposh, then a conversation that lasted until morning.',
  },
  'Кафе на Плоштадот и прошетка по Камениот мост под првиот снег.': {
    sq: 'Një kafe në Shesh dhe një shëtitje mbi Urën e Gurit nën borën e parë.',
    en: 'Coffee on the Square and a walk across the Stone Bridge in the first snow.',
  },
  'На Водно, над светлата на градот, со песната од нашата прва средба.': {
    sq: 'Në Vodno, mbi dritat e qytetit, me këngën e takimit tonë të parë.',
    en: 'On Vodno, above the city lights, with the song from the day we met.',
  },

  // Persian Wedding
  'Скијање на Попова Шапка и случаен пад точно пред неговите нозе.': {
    sq: 'Duke skijuar në Kodrën e Diellit dhe një rrëzim i rastësishëm pikërisht para këmbëve të tij.',
    en: 'Skiing at Popova Shapka and an accidental fall right at his feet.',
  },
  'Топол чај во Шарената џамија и долга прошетка покрај Пена.': {
    sq: 'Një çaj i ngrohtë te Xhamia e Larme dhe një shëtitje e gjatë pranë lumit Pena.',
    en: 'Hot tea by the Painted Mosque and a long walk along the Pena.',
  },
  'На врвот на Шар Планина, на изгрејсонце, со термос и прстен.': {
    sq: 'Në majën e Malit Sharr, në lindjen e diellit, me një termos dhe një unazë.',
    en: 'On top of Shar Mountain, at sunrise, with a thermos and a ring.',
  },

  // The examples before TD-07 (legacyDefaultItems)
  'Случајна средба во кафуле што го промени сè.': {
    sq: 'Një takim i rastësishëm në një kafene që ndryshoi gjithçka.',
    en: 'A chance encounter at a coffee shop that changed everything.',
  },
  'Пикник на заход на сонцето покрај езерото, разговор што траеше со часови.': {
    sq: 'Një piknik në perëndim të diellit pranë liqenit, një bisedë që zgjati me orë.',
    en: 'A sunset picnic by the lake, a conversation that lasted for hours.',
  },
  'Под ѕвездите, прашање беше поставено и ветување дадено.': {
    sq: 'Nën yje, u bë një pyetje dhe u dha një premtim.',
    en: 'Under the stars, a question was asked and a promise was made.',
  },
};

/** An example's text in a language; as it is written when there is no translation. */
export function exampleText(text, lang) {
  return EXAMPLE_TEXTS[text]?.[lang] || text || '';
}
