import { Feather } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import { badges, colors, frames, icons, levelFor, levelXp, nextUnlock, type BadgeId, type Look, type Member, type PlayerCard } from '../rewards';
import { theme } from '../theme';

const MAX_SHOWN = 3;

type ProfileSectionProps = {
  xp: number;
  card: PlayerCard;
  earned: BadgeId[];
  online: boolean;
  saving?: boolean;
  error?: string;
  onSave: (card: PlayerCard) => void;
};

export function ProfileSection({ xp, card, earned, online, saving = false, error, onSave }: ProfileSectionProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card);
  const [nameError, setNameError] = useState('');
  const [badgeNote, setBadgeNote] = useState('');
  const [inputFocused, setInputFocused] = useState(false);

  // While the editor is closed the draft follows the saved card.
  useEffect(() => {
    if (!editing) setDraft(card);
  }, [card, editing]);

  const level = levelFor(xp);
  const next = nextUnlock(xp);
  const floor = levelXp[level - 1] ?? 0;
  const progress = next ? Math.min(1, Math.max(0, (xp - floor) / (levelXp[next.level - 1] - floor))) : 1;
  const unlockLine = !next
    ? 'ถึงเลเวลสูงสุดแล้ว เก่งมาก'
    : next.labels.length
      ? `อีก ${next.xpNeeded} XP ปลดล็อก ${next.labels.join(', ')}`
      : `อีก ${next.xpNeeded} XP ถึงเลเวล ${next.level}`;
  const shown = draft.shownBadges.filter((id) => earned.includes(id)).slice(0, MAX_SHOWN);
  const preview = editing ? draft : card;

  const setLook = (change: Partial<Look>) => setDraft((current) => ({ ...current, look: { ...current.look, ...change } }));

  const toggleEditor = () => {
    setNameError('');
    setBadgeNote('');
    setDraft(card);
    setEditing(!editing);
  };

  const toggleBadge = (id: BadgeId) => {
    const selected = shown.includes(id);
    if (!selected && shown.length >= MAX_SHOWN) {
      setBadgeNote(`โชว์ได้แค่ ${MAX_SHOWN} อัน เอาออกก่อน 1 อันนะ`);
      return;
    }
    setBadgeNote('');
    setDraft({ ...draft, shownBadges: selected ? shown.filter((item) => item !== id) : [...shown, id] });
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      setNameError('ใส่ชื่อก่อนนะ');
      return;
    }
    setNameError('');
    onSave({ ...draft, name, shownBadges: shown });
  };

  return (
    <View style={styles.section}>
      <View style={styles.panel}>
        <View style={styles.levelTop}>
          <Text style={styles.levelTitle}>เลเวล {level}</Text>
          <Text style={styles.xpTotal}>{xp} XP</Text>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={unlockLine}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
          style={styles.track}
        >
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={styles.helper}>{unlockLine}</Text>
      </View>

      <ProfileCard card={preview} level={level} badgeIds={preview.shownBadges.filter((id) => earned.includes(id))} />

      {online ? <Text style={styles.helper}>เพื่อนในทีมเห็นชื่อและการ์ดนี้</Text> : null}

      <Tap onPress={toggleEditor} expanded={editing} style={styles.secondaryButton}>
        <Text style={styles.secondaryText}>{editing ? 'ปิด' : 'แต่งโปรไฟล์'}</Text>
        <Feather name={editing ? 'x' : 'edit-2'} size={18} color={theme.color.ink} />
      </Tap>

      {!editing ? <ErrorText message={error} /> : (
        <View style={styles.panel}>
          <Text style={styles.label}>ชื่อของคุณ</Text>
          <TextInput
            accessibilityLabel="ชื่อของคุณ"
            value={draft.name}
            maxLength={20}
            onChangeText={(name) => {
              setNameError('');
              setDraft({ ...draft, name });
            }}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            style={[styles.input, inputFocused && styles.focused]}
          />
          <ErrorText message={nameError} />

          <Picker title="ไอคอน">
            {icons.map((item) => (
              <Choice key={item.id} label={item.label} unlockAt={item.level} level={level} selected={draft.look.icon === item.id} onPress={() => setLook({ icon: item.id })}>
                <Feather name={item.icon} size={17} color={theme.color.ink} />
              </Choice>
            ))}
          </Picker>

          <Picker title="กรอบรูป">
            {frames.map((item) => (
              <Choice key={item.id} label={item.label} unlockAt={item.level} level={level} selected={draft.look.frame === item.id} onPress={() => setLook({ frame: item.id })}>
                <View style={[styles.swatch, { backgroundColor: item.ring ?? 'transparent' }]} />
              </Choice>
            ))}
          </Picker>

          <Picker title="สีการ์ด">
            {colors.map((item) => (
              <Choice key={item.id} label={item.label} unlockAt={item.level} level={level} selected={draft.look.color === item.id} onPress={() => setLook({ color: item.id })}>
                <View style={[styles.swatch, { backgroundColor: item.background }]} />
              </Choice>
            ))}
          </Picker>

          <Text style={styles.label}>ป้ายที่จะโชว์ ({shown.length}/{MAX_SHOWN})</Text>
          {badges.map((badge) => {
            const has = earned.includes(badge.id);
            const selected = shown.includes(badge.id);
            return (
              <Tap
                key={badge.id}
                role="checkbox"
                label={`${badge.label} ${badge.how}`}
                selected={selected}
                disabled={!has}
                onPress={() => toggleBadge(badge.id)}
                style={[styles.badgeRow, selected && styles.chosen, !has && styles.locked]}
              >
                <Feather name={badge.icon} size={20} color={theme.color.ink} />
                <View style={styles.grow}>
                  <Text style={styles.choiceText}>{badge.label}</Text>
                  <Text style={styles.small}>{badge.how}</Text>
                </View>
                <Feather name={!has ? 'lock' : selected ? 'check-square' : 'square'} size={18} color={theme.color.ink} />
              </Tap>
            );
          })}
          {badgeNote ? <Text accessibilityLiveRegion="polite" style={styles.note}>{badgeNote}</Text> : null}

          <ErrorText message={error} />
          <Tap onPress={save} disabled={saving} busy={saving} style={[styles.primaryButton, saving && styles.locked]}>
            <Text style={styles.primaryText}>{saving ? 'กำลังบันทึก...' : 'บันทึกโปรไฟล์'}</Text>
            <Feather name="check" size={18} color={theme.color.white} />
          </Tap>
        </View>
      )}
    </View>
  );
}

export function MemberCard({ member }: { member: Member }) {
  const color = colorOf(member.look);
  return (
    <View style={[styles.sticker, styles.memberCard, { backgroundColor: color.background }]}>
      <Avatar look={member.look} size={44} />
      <View style={styles.grow}>
        <Text style={[styles.memberName, { color: color.text }]}>{member.name}{member.isMe ? ' (คุณ)' : ''}</Text>
        <Text style={[styles.memberLevel, { color: color.text }]}>เลเวล {member.level}</Text>
        <BadgePills ids={member.shownBadges} />
      </View>
    </View>
  );
}

// Unknown ids (old or newer server data) fall back to the first look.
function colorOf(look: Look) {
  return colors.find((item) => item.id === look.color) ?? colors[0];
}

function ProfileCard({ card, level, badgeIds }: { card: PlayerCard; level: number; badgeIds: BadgeId[] }) {
  const color = colorOf(card.look);
  return (
    <View style={[styles.sticker, styles.profileCard, { backgroundColor: color.background }]}>
      <Avatar look={card.look} size={76} />
      <Text style={[styles.profileName, { color: color.text }]}>{card.name}</Text>
      <Text style={[styles.profileLevel, { color: color.text }]}>เลเวล {level}</Text>
      <BadgePills ids={badgeIds} />
    </View>
  );
}

function Avatar({ look, size }: { look: Look; size: number }) {
  const icon = icons.find((item) => item.id === look.icon) ?? icons[0];
  const ring = frames.find((item) => item.id === look.frame)?.ring;
  const outer = size + 12;
  return (
    // The thin ink edge keeps a ring visible on a card of the same colour.
    <View style={[styles.avatarEdge, { width: outer, height: outer, borderRadius: outer / 2 }, !ring && styles.noEdge]}>
      <View style={[styles.avatarRing, { borderRadius: outer / 2, borderColor: ring ?? 'transparent' }]}>
        <View style={styles.avatarFace}>
          <Feather name={icon.icon} size={Math.round(size * 0.46)} color={theme.color.ink} />
        </View>
      </View>
    </View>
  );
}

function BadgePills({ ids }: { ids: BadgeId[] }) {
  const items = ids.slice(0, MAX_SHOWN).flatMap((id) => badges.filter((badge) => badge.id === id));
  if (!items.length) return null;
  return (
    <View style={styles.wrap}>
      {items.map((badge) => (
        <View key={badge.id} style={styles.pill}>
          <Feather name={badge.icon} size={13} color={theme.color.ink} />
          <Text style={styles.pillText}>{badge.label}</Text>
        </View>
      ))}
    </View>
  );
}

function Picker({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.picker}>
      <Text style={styles.label}>{title}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.wrap}>{children}</View>
    </View>
  );
}

function Choice({ label, unlockAt, level, selected, onPress, children }: { label: string; unlockAt: number; level: number; selected: boolean; onPress: () => void; children: ReactNode }) {
  const locked = unlockAt > level;
  return (
    <Tap
      role="radio"
      label={locked ? `${label} ล็อกอยู่ ปลดล็อกที่เลเวล ${unlockAt}` : label}
      selected={selected}
      disabled={locked}
      onPress={onPress}
      style={[styles.chip, selected && styles.chosen, locked && styles.chipLocked]}
    >
      {children}
      <Text style={styles.choiceText}>{label}</Text>
      {locked ? (
        <>
          <Feather name="lock" size={14} color={theme.color.inkSoft} />
          <Text style={styles.small}>เลเวล {unlockAt}</Text>
        </>
      ) : selected ? <Feather name="check" size={15} color={theme.color.ink} /> : null}
    </Tap>
  );
}

type TapProps = {
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
  role?: 'button' | 'radio' | 'checkbox';
  label?: string;
  selected?: boolean;
  disabled?: boolean;
  busy?: boolean;
  expanded?: boolean;
};

function Tap({ onPress, style, children, role = 'button', label, selected, disabled = false, busy, expanded }: TapProps) {
  const [focused, setFocused] = useState(false);
  const state: AccessibilityState = { disabled, selected, busy, expanded, checked: role === 'button' ? undefined : selected };
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={state}
      aria-checked={state.checked}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, pressed && styles.pressed, focused && styles.focused]}
    >
      {children}
    </Pressable>
  );
}

function ErrorText({ message }: { message?: string }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null;
}

const sticker = {
  borderRadius: theme.radius.card,
  borderWidth: 5,
  borderColor: theme.color.white,
  shadowColor: theme.color.ink,
  shadowOffset: theme.shadow.offset,
  shadowOpacity: theme.shadow.opacity,
  shadowRadius: theme.shadow.radius,
  elevation: theme.shadow.elevation,
} as const;

const styles = StyleSheet.create({
  section: { gap: theme.space.md },
  sticker,
  panel: { ...sticker, padding: theme.space.md, backgroundColor: theme.color.paperLift, gap: theme.space.sm },
  levelTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm },
  levelTitle: { color: theme.color.ink, fontSize: 21, lineHeight: 29, fontFamily: theme.font.display },
  xpTotal: { color: theme.color.accentDeep, fontSize: 30, lineHeight: 40, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  track: { height: 12, borderRadius: 8, backgroundColor: theme.color.paperAlt, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 8, backgroundColor: theme.color.accent },
  helper: { color: theme.color.muted, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body },
  profileCard: { alignItems: 'center', padding: theme.space.md, gap: 4 },
  profileName: { maxWidth: '100%', textAlign: 'center', fontSize: 23, lineHeight: 32, fontFamily: theme.font.display },
  profileLevel: { fontSize: 15, lineHeight: 22, fontFamily: theme.font.medium },
  memberCard: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.sm },
  memberName: { fontSize: 16, lineHeight: 23, fontFamily: theme.font.strong },
  memberLevel: { fontSize: 13, lineHeight: 19, fontFamily: theme.font.medium },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  avatarEdge: { borderWidth: 1, borderColor: theme.color.ink },
  noEdge: { borderColor: 'transparent' },
  avatarRing: { flex: 1, borderWidth: 4, overflow: 'hidden' },
  avatarFace: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1, borderColor: theme.color.ink, backgroundColor: theme.color.paperAlt },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.xs },
  pill: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.control, borderWidth: 1, borderColor: theme.color.rule, backgroundColor: theme.color.white },
  pillText: { flexShrink: 1, color: theme.color.ink, fontSize: 12, lineHeight: 18, fontFamily: theme.font.strong },
  picker: { gap: theme.space.xs },
  label: { color: theme.color.ink, fontSize: 14, lineHeight: 21, fontFamily: theme.font.strong },
  input: { minHeight: 44, width: '100%', paddingHorizontal: theme.space.md, borderWidth: 2, borderColor: theme.color.ink, borderRadius: theme.radius.field, backgroundColor: theme.color.paperLift, color: theme.color.ink, fontSize: 17, fontFamily: theme.font.body },
  chip: { minHeight: 44, minWidth: 44, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: theme.space.sm, paddingVertical: 4, borderRadius: theme.radius.control, borderWidth: 2, borderColor: theme.color.rule, backgroundColor: theme.color.paperLift },
  chosen: { borderColor: theme.color.ink, backgroundColor: theme.color.accentAlt },
  chipLocked: { backgroundColor: theme.color.paperAlt },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: theme.color.ink },
  choiceText: { color: theme.color.ink, fontSize: 14, lineHeight: 21, fontFamily: theme.font.medium },
  small: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, fontFamily: theme.font.body },
  badgeRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.sm, paddingVertical: theme.space.xs, borderRadius: theme.radius.field, borderWidth: 2, borderColor: theme.color.rule, backgroundColor: theme.color.paperLift },
  locked: { opacity: 0.55 },
  note: { color: theme.color.warning, fontSize: 14, lineHeight: 21, fontFamily: theme.font.medium },
  error: { color: theme.color.accentDeep, fontSize: 14, lineHeight: 21, fontFamily: theme.font.medium },
  primaryButton: { ...sticker, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.md, borderRadius: theme.radius.control, backgroundColor: theme.color.accentDeep },
  primaryText: { flexShrink: 1, color: theme.color.white, fontSize: 16, fontFamily: theme.font.strong },
  secondaryButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.control, borderWidth: 2, borderColor: theme.color.ink, backgroundColor: theme.color.paperLift },
  secondaryText: { color: theme.color.ink, fontSize: 16, fontFamily: theme.font.strong },
  pressed: { opacity: 0.82 },
  focused: { outlineColor: theme.color.focus, outlineStyle: 'solid', outlineWidth: 2 },
});
