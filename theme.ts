// Bright & friendly: a light cream page, every card in its own soft tint, one coral action colour,
// pill buttons, rounded cards and bold Thai type. Every colour and face in the app comes from here.
// Text colours are checked at 4.5:1 or more on the tints they sit on.
export const theme = {
  color: {
    paper: '#FFF8EE', // light cream page
    paperAlt: '#FFEFDD',
    paperDeep: '#F3E4D2',
    paperLift: '#FFFFFF', // plain cards and fields
    cardEdge: '#F0E2D0',
    ink: '#1F1B2E', // navy ink
    inkSoft: '#3B3650',
    muted: '#5C566F',
    pencil: '#6A6480',
    rule: '#EADFD1',
    white: '#FFFFFF', // text on coral
    accent: '#C9432C', // coral: the main button, XP, the current tab
    accentText: '#B33A25', // coral for text and icons: 4.8:1 or more on every tint
    accentPale: '#FFE1D9',
    focus: '#2F6FD6',
    warning: '#B3261E',
  },
  /** One soft tint per kind of card, each with a deep shade for text and icons on it. */
  tint: {
    sky: '#D9EEFF', skyDeep: '#1C5A94',
    mint: '#D4F4E2', mintDeep: '#17704A',
    peach: '#FFE2CF', peachDeep: '#9A4216',
    lemon: '#FFF0B3', lemonDeep: '#7A5C00',
    lilac: '#ECE3FF', lilacDeep: '#5638A8',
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
    strong: 'Noto Sans Thai SemiBold',
    display: 'Noto Sans Thai Bold',
  },
  radius: {
    card: 24,
    control: 999,
    field: 14,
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
    /** A soft lift under cards. */
    card: '0px 2px 0px rgba(31, 27, 46, 0.04), 0px 8px 24px -12px rgba(31, 27, 46, 0.18)',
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
