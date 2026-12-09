/* Hallmark · shape: app screen · scope: app · genre: editorial · theme: Atelier (dealt 1/3, seed calm-phone-break-app-thai-11b3·deebfe55·2026-12-09·r0) · redesign: full · built: the project · nav: three-tab native bar · signature: the day's ledger, minutes in light type over a hairline meter, today's quest ruled below · states: tutorial, connect, onboarding, plan, usage, quest, quest running, zen, today, squad, progress · faces: Noto Sans Thai 300/400/600 (Atelier's Sentient and Hanken carry no Thai) · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H3 E4 S4 R4 V4 · weakest: H, no hero on an app screen; the ledger card carries the first screen */
/* Hallmark · waive 26b · Button, TextButton, ChoiceChip and TabButton take pressed and disabled props and draw them in StyleSheet · React Native has no CSS pseudo-classes; states are drawn in code */
/* Hallmark · answered: rewards keep their named colours (เขียว, ชมพู, ทอง) in theme.reward, outside the interface palette */
// Every colour and face in the app comes from here. Atelier's OKLCH tokens, converted to sRGB hex for React Native.
export const theme = {
  color: {
    paper: '#F1ECE6', // limewash
    paperAlt: '#E9E3DB',
    paperDeep: '#DED6CD',
    paperLift: '#F9F7F2', // cotton card stock
    cardEdge: '#D6D0C9',
    ink: '#1C110A', // deep umber, 15.8:1 on paper
    inkSoft: '#382E28', // 11.3:1
    muted: '#615953', // 5.8:1 on paper, 5.4:1 on paperAlt
    pencil: '#6D6863', // 4.7:1
    rule: '#C6C0B9',
    white: '#F5F1EC', // paper-coloured text on ink
    accent: '#264D71', // the one slate signal, 7.5:1 on paper
    accentPale: '#DBE6F2',
    focus: '#326797', // 5.1:1 on paper
    warning: '#753A24', // errors, 7.5:1 on paper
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
    display: 'Noto Sans Thai Light',
  },
  radius: {
    card: 2,
    control: 3,
    field: 3,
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
    /** Card stock lit from the top left (Atelier --shadow-card). */
    card: '0px 0px 0px 1px rgba(58, 42, 31, 0.05), 0.5px 1px 1px rgba(58, 42, 31, 0.08), 3px 8px 14px -6px rgba(58, 42, 31, 0.14), 14px 36px 64px -28px rgba(58, 42, 31, 0.3)',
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
