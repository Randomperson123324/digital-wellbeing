// Sticker: warm white paper, lime sticker cards with a white edge and a hard ink shadow,
// pink pill buttons, sand cards for quiet things, extra-bold Thai heads.
// Every colour and face in the app comes from here. Text pairs are 4.5:1 or more.
export const theme = {
  color: {
    paper: '#FFFDF8', // the page
    paperAlt: '#EFE6D8', // sand: quiet cards
    paperDeep: '#F5F0E7',
    paperLift: '#FEFDFB', // white card stock and sticker edges
    cardEdge: '#D5CDC0',
    ink: '#1B1813',
    inkSoft: '#312D27',
    muted: '#5C534C', // 7.4:1 on paper, 6.1:1 on sand, 5.3:1 on lime
    pencil: '#5C534C',
    rule: '#D5CDC0',
    white: '#FEFDFB', // text on pink and ink
    accent: '#CA296B', // pink: the main button, the current tab
    accentText: '#AB1C58', // pink for text: 6.8:1 on paper, 4.9:1 on lime
    accentPale: '#F9DCE7',
    focus: '#B30057',
    warning: '#9E2A1E',
  },
  /** The sticker colours. Lime carries the one card that matters most on a screen. */
  sticker: {
    lime: '#CBE560',
    pink: '#CA296B',
    ink: '#1B1813',
  },
  /** Profile rewards are named after their colours, so they keep them. */
  reward: {
    lime: '#B9DB39',
    pink: '#D92D71',
    pinkDeep: '#9E164D',
    gold: '#F2C14E',
    white: '#FFFCF6',
  },
  font: {
    body: 'Noto Sans Thai',
    medium: 'Noto Sans Thai SemiBold',
    strong: 'Noto Sans Thai Bold',
    display: 'Noto Sans Thai ExtraBold',
  },
  radius: {
    card: 20,
    control: 999,
    field: 15,
    round: 999,
  },
  space: {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  shadow: {
    /** A sticker: hard ink shadow, no blur. */
    card: '4px 5px 0px #1B1813',
    small: '2px 3px 0px #1B1813',
    /** The pink pill: a white ring, then the hard shadow. */
    button: '0px 0px 0px 4px #FEFDFB, 4px 5px 0px #1B1813',
    pressed: '0px 0px 0px 4px #FEFDFB, 1px 1px 0px #1B1813',
  },
  motion: {
    short: 200,
  },
} as const;

export type Interest = 'Art' | 'Walking' | 'Reading' | 'Music' | 'Cooking' | 'Sport';

export const interests: Interest[] = ['Art', 'Walking', 'Reading', 'Music', 'Cooking', 'Sport'];

export const interestLabels: Record<Interest, string> = {
  Art: 'วาดรูป',
  Walking: 'เดินเล่น',
  Reading: 'อ่านหนังสือ',
  Music: 'เพลง',
  Cooking: 'ทำอาหาร',
  Sport: 'ออกกำลังกาย',
};
