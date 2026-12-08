import type { Interest } from './theme';

export type Quest = {
  id: string;
  title: string;
  interest: Interest;
  duration: number;
  xp: number;
  description: string;
  action: string;
};

export const quests: Quest[] = [
  { id: 'sketch', title: 'วาดสิ่งที่อยู่ใกล้ตัว', interest: 'Art', duration: 15, xp: 20, description: 'วางมือถือ แล้วลองวาดสิ่งหนึ่งที่อยู่รอบตัว', action: 'หากระดาษกับอุปกรณ์ที่มีอยู่ใกล้มือ' },
  { id: 'walk', title: 'ออกไปเดินเล่น', interest: 'Walking', duration: 15, xp: 20, description: 'เดินใกล้ ๆ แล้วลองสังเกตสามสิ่งที่ปกติมองข้าม', action: 'เก็บมือถือไว้ในกระเป๋าสักพัก' },
  { id: 'read', title: 'อ่านหนังสือสักหน่อย', interest: 'Reading', duration: 15, xp: 20, description: 'หยิบหนังสือที่ชอบ แล้วหามุมสบาย ๆ นั่งอ่าน', action: 'เลือกหนังสือที่มีอยู่ใกล้ตัว' },
  { id: 'music', title: 'เล่นเพลงโปรดสักเพลง', interest: 'Music', duration: 15, xp: 20, description: 'เล่น ร้อง หรือฟังเพลงโดยไม่สลับไปแอปอื่น', action: 'เลือกเพลงหรือเครื่องดนตรีที่ชอบ' },
  { id: 'cook', title: 'ทำของว่างง่าย ๆ', interest: 'Cooking', duration: 15, xp: 20, description: 'ลองทำอะไรสักอย่างจากวัตถุดิบที่มีในครัว', action: 'เลือกเมนูง่าย ๆ หรือทำตามใจชอบ' },
  { id: 'move', title: 'ยืดเส้นแล้วขยับตัว', interest: 'Sport', duration: 10, xp: 15, description: 'ขยับร่างกายสักนิด ตามจังหวะที่คุณสบายใจ', action: 'หาพื้นที่เล็ก ๆ สำหรับยืดเส้น' },
];

export function recommendQuest(selected: Interest[], availableMinutes: number): Quest {
  return quests.find((quest) => selected.includes(quest.interest) && quest.duration <= availableMinutes)
    ?? quests.find((quest) => quest.duration <= availableMinutes)
    ?? quests[5];
}
