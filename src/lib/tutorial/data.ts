// src/lib/tutorial/data.ts
export const tutorialDraft = {
  title: 'Tutorial: Connections Basics',
  author: 'Guide Bot',
  groups: [
    ['RED', 'BLUE', 'GREEN', 'YELLOW'],
    ['DOG', 'CAT', 'MOUSE', 'HORSE'],
    ['SPRING', 'SUMMER', 'FALL', 'WINTER'],
    ['PIANO', 'GUITAR', 'DRUMS', 'FLUTE']
  ],
  descriptions: [
    'Primary colors group',
    'Common pets group',
    'Seasons of the year',
    'Musical instruments'
  ]
} as const;
