/**
 * The examples every design shipped with before TD-07 (until 22.12.2026).
 * Drafts started then may still hold them; `isExampleItem` checks these too,
 * so an untouched old example is never saved as the couple's content
 * (INV-401). Not drawn anywhere.
 */
export const LEGACY_DEFAULT_ITEMS = {
  eventDetails: [
    { type: 'CHURCH', time: '16:00', eventDate: '' },
    { type: 'RECEPTION', time: '18:00', eventDate: '' },
  ],
  agenda: [
    { type: 'START_GROOM', time: '14:00' },
    { type: 'START_BRIDE', time: '14:30' },
    { type: 'CHURCH', time: '15:00' },
    { type: 'CEREMONY', time: '16:00' },
    { type: 'RECEPTION', time: '18:00' },
    { type: 'FIRST_DANCE', time: '20:00' },
  ],
  ourStory: [
    { type: 'HOW_WE_MET', description: 'Случајна средба во кафуле што го промени сè.', storyDate: '', imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop' },
    { type: 'FIRST_DATE', description: 'Пикник на заход на сонцето покрај езерото, разговор што траеше со часови.', storyDate: '', imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=600&h=400&fit=crop' },
    { type: 'PROPOSAL', description: 'Под ѕвездите, прашање беше поставено и ветување дадено.', storyDate: '', imageUrl: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=600&h=400&fit=crop' },
  ],
};
