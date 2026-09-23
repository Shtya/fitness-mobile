// BoardTab.js — Kanban board with AsyncStorage persistence
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  Pressable, KeyboardAvoidingView, Platform, Dimensions, Animated,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  Plus, X, Star, Trash2, ArrowRightLeft, Columns3,
} from 'lucide-react-native';

import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';

const STORAGE_KEY = '@so7bafit_boards_v1';

function useColWidth() {
  const { width } = Dimensions.get('window');
  return Math.min(280, Math.max(220, width * 0.78));
}

function SkeletonPulse({ width, height, radius = 8, style }) {
  const opacity = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    ).start();
  }, [opacity]);
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: COLORS.primary[200],
          opacity,
        },
        style,
      ]}
    />
  );
}

function BoardSkeleton({ isRTL, colW }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <View style={{ margin: 5, paddingHorizontal: SPACING[4], paddingVertical: SPACING[3], flexDirection: row, alignItems: 'center', justifyContent: 'space-between', ...neuRaisedStyle(NEU_BG, 1, RADIUS['2xl']) }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
          <SkeletonPulse width={18} height={18} radius={4} />
          <SkeletonPulse width={100} height={16} radius={6} />
        </View>
        <SkeletonPulse width={88} height={36} radius={RADIUS.lg} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], gap: SPACING[3] }}>
        {[0, 1, 2].map(ci => (
          <View key={ci} style={{ width: colW, padding: SPACING[3], ...neuRaisedStyle(NEU_BG, 1, RADIUS.xl) }}>
            <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[3] }}>
              <SkeletonPulse width={90} height={14} radius={6} />
              <SkeletonPulse width={28} height={20} radius={RADIUS.full} />
            </View>
            {[0, 1, 2].map(ri => (
              <View key={ri} style={{ marginBottom: SPACING[2], padding: SPACING[3], ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg) }}>
                <SkeletonPulse width={`${60 + ri * 10}%`} height={14} radius={6} />
                <SkeletonPulse width="80%" height={10} radius={5} style={{ marginTop: 8 }} />
              </View>
            ))}
            <SkeletonPulse width="100%" height={40} radius={RADIUS.lg} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const DEFAULT_IDS = {
  todo: 'list-todo',
  inProgress: 'list-inprogress',
  done: 'list-done',
};

const uid = (p) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function seedBoard(t) {
  return {
    lists: [
      { id: DEFAULT_IDS.todo, title: t('board.lists.todo') },
      { id: DEFAULT_IDS.inProgress, title: t('board.lists.inProgress') },
      { id: DEFAULT_IDS.done, title: t('board.lists.done') },
    ],
    cards: [],
  };
}

function listLabel(list, t) {
  if (list.id === DEFAULT_IDS.todo) return t('board.lists.todo');
  if (list.id === DEFAULT_IDS.inProgress) return t('board.lists.inProgress');
  if (list.id === DEFAULT_IDS.done) return t('board.lists.done');
  return list.title;
}

function isDefaultList(id) {
  return Object.values(DEFAULT_IDS).includes(id);
}

async function loadBoard(t) {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.lists) && Array.isArray(parsed?.cards)) {
        return {
          lists: parsed.lists,
          cards: parsed.cards.map((c) => ({
            id: String(c.id),
            listId: String(c.listId),
            title: c.title ?? '',
            description: c.description ?? '',
            isStarred: !!c.isStarred,
            checklist: Array.isArray(c.checklist) ? c.checklist : [],
          })),
        };
      }
    }
  } catch {}
  return seedBoard(t);
}

async function saveBoard(data) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

// ─── Overlay sheet ───────────────────────────────────────────────────────────

function Sheet({ visible, title, onClose, isRTL, children, bottomInset = 24 }) {
  useHideFloatingBar(visible);
  if (!visible) return null;
  const fontBold = getFont('bold', isRTL);
  return (
    <View
      style={{
        position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 50,
        backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end',
      }}
    >
      <Pressable style={{ flex: 1 }} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View
          style={{
            backgroundColor: NEU_BG,
            borderTopLeftRadius: RADIUS['2xl'],
            borderTopRightRadius: RADIUS['2xl'],
            paddingHorizontal: SPACING[5],
            paddingTop: SPACING[4],
            paddingBottom: bottomInset + SPACING[6],
            maxHeight: '85%',
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.95)',
            borderStartColor: 'rgba(255,255,255,0.88)',
            borderBottomColor: 'rgba(100,116,139,0.22)',
            borderEndColor: 'rgba(100,116,139,0.18)',
            shadowColor: '#64748b',
            shadowOpacity: 0.42,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: -6 },
            elevation: 20,
          }}
        >
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0', alignSelf: 'center', marginBottom: SPACING[3] }} />
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[4] }}>
            <Text style={{ fontSize: 17, fontFamily: fontBold, color: COLORS.lightText, writingDirection: isRTL ? 'rtl' : 'ltr' }}>
              {title}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={10} style={{ padding: 6, ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.full) }}>
              <X size={18} color="#64748b" />
            </TouchableOpacity>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function Field({ label, value, onChange, placeholder, multiline, isRTL }) {
  return (
    <View style={{ marginBottom: SPACING[3] }}>
      <Text style={{ fontSize: 12, fontFamily: getFont('semiBold', isRTL), color: COLORS.lightSub, marginBottom: 6, textAlign: isRTL ? 'right' : 'left' }}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={COLORS.lightMuted}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={{
          paddingHorizontal: SPACING[3], paddingVertical: SPACING[3],
          fontSize: 14, fontFamily: getFont('regular', isRTL), color: COLORS.lightText,
          textAlign: isRTL ? 'right' : 'left', minHeight: multiline ? 88 : 44,
          writingDirection: isRTL ? 'rtl' : 'ltr',
          ...neuRaisedStyle(NEU_BG, 0.8, RADIUS.lg),
        }}
      />
    </View>
  );
}

function PrimaryBtn({ label, onPress, isRTL, danger }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={{
        height: 46, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center',
        backgroundColor: danger ? COLORS.destructive : COLORS.primary[600], marginTop: SPACING[2],
      }}
    >
      <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#fff' }}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

export default function BoardTab({ isRTL }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const colW = useColWidth();
  const fontBold = getFont('bold', isRTL);
  const fontSemi = getFont('semiBold', isRTL);
  const fontMed = getFont('medium', isRTL);
  const fontReg = getFont('regular', isRTL);
  const row = isRTL ? 'row-reverse' : 'row';
  const hydrated = useRef(false);

  const [lists, setLists] = useState([]);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);

  const [sheet, setSheet] = useState(null); // 'list' | 'card' | 'edit' | 'move'
  const [targetListId, setTargetListId] = useState(null);
  const [activeCard, setActiveCard] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Load once on mount — do not reload on locale change (listLabel handles i18n)
  useEffect(() => {
    let alive = true;
    (async () => {
      const data = await loadBoard(t);
      if (!alive) return;
      setLists(data.lists);
      setCards(data.cards);
      setLoading(false);
      hydrated.current = true;
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated.current || loading) return;
    saveBoard({ lists, cards });
  }, [lists, cards, loading]);

  const cardsFor = useCallback((listId) => cards.filter((c) => c.listId === listId), [cards]);

  const openAddList = () => {
    setTitle('');
    setSheet('list');
  };

  const openAddCard = (listId) => {
    setTargetListId(listId);
    setTitle('');
    setDescription('');
    setSheet('card');
  };

  const openEditCard = (card) => {
    setActiveCard(card);
    setTitle(card.title);
    setDescription(card.description || '');
    setSheet('edit');
  };

  const openMoveCard = (card) => {
    setActiveCard(card);
    setSheet('move');
  };

  const closeSheet = () => {
    setSheet(null);
    setActiveCard(null);
    setTargetListId(null);
    setTitle('');
    setDescription('');
  };

  const handleAddList = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLists((prev) => [...prev, { id: uid('list'), title: trimmed }]);
    closeSheet();
  };

  const handleAddCard = () => {
    const trimmed = title.trim();
    if (!trimmed || !targetListId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCards((prev) => [
      ...prev,
      {
        id: uid('card'),
        listId: targetListId,
        title: trimmed,
        description: description.trim(),
        isStarred: false,
        checklist: [],
      },
    ]);
    closeSheet();
  };

  const handleSaveEdit = () => {
    if (!activeCard) return;
    const trimmed = title.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCards((prev) =>
      prev.map((c) =>
        c.id === activeCard.id
          ? { ...c, title: trimmed, description: description.trim() }
          : c
      )
    );
    closeSheet();
  };

  const handleDeleteCard = () => {
    if (!activeCard) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setCards((prev) => prev.filter((c) => c.id !== activeCard.id));
    closeSheet();
  };

  const handleMoveCard = (listId) => {
    if (!activeCard || activeCard.listId === listId) {
      closeSheet();
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setCards((prev) => prev.map((c) => (c.id === activeCard.id ? { ...c, listId } : c)));
    closeSheet();
  };

  const toggleStar = (cardId) => {
    Haptics.selectionAsync();
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, isStarred: !c.isStarred } : c))
    );
  };

  const handleDeleteList = (listId) => {
    if (isDefaultList(listId)) return;
    if (cardsFor(listId).length > 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setLists((prev) => prev.filter((l) => l.id !== listId));
  };

  if (loading) {
    return <BoardSkeleton isRTL={isRTL} colW={colW} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <View style={{ margin: 5, paddingHorizontal: SPACING[4], paddingVertical: SPACING[3], flexDirection: row, alignItems: 'center', justifyContent: 'space-between', ...neuRaisedStyle(NEU_BG, 1, RADIUS['2xl']) }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
          <Columns3 size={18} color={COLORS.primary[600]} />
          <Text style={{ fontSize: 18, fontFamily: fontBold, color: COLORS.lightText, writingDirection: isRTL ? 'rtl' : 'ltr' }}>{t('board.title')}</Text>
        </View>
        <TouchableOpacity
          onPress={openAddList}
          style={{ flexDirection: row, alignItems: 'center', gap: 4, backgroundColor: COLORS.primary[600], paddingHorizontal: SPACING[3], height: 36, borderRadius: RADIUS.lg, shadowColor: COLORS.primary[800], shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 3, height: 4 }, elevation: 7, borderWidth: 1.2, borderTopColor: 'rgba(255,255,255,0.4)', borderStartColor: 'rgba(255,255,255,0.3)', borderBottomColor: 'rgba(15,48,120,0.4)', borderEndColor: 'rgba(15,48,120,0.3)' }}
        >
          <Plus size={16} color="#fff" />
          <Text style={{ fontSize: 13, fontFamily: fontSemi, color: '#fff' }}>{t('board.addList')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: Math.max(insets.bottom, SPACING[4]) + SPACING[6], gap: SPACING[3] }}>
        {lists.map((list) => {
          const listCards = cardsFor(list.id);
          const canDelete = !isDefaultList(list.id) && listCards.length === 0;
          return (
            <View
              key={list.id}
              style={{
                width: colW, overflow: 'hidden',
                ...neuRaisedStyle(NEU_BG, 1.1, RADIUS.xl),
              }}
            >
              <View style={{ padding: SPACING[3], borderBottomWidth: 1, borderBottomColor: COLORS.lightBorder, flexDirection: row, alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: row, alignItems: 'center', gap: 8, flex: 1 }}>
                  <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontFamily: fontSemi, color: COLORS.lightText, textAlign: isRTL ? 'right' : 'left' }}>
                    {listLabel(list, t)}
                  </Text>
                  <View style={{ backgroundColor: COLORS.primary[50], paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.full }}>
                    <Text style={{ fontSize: 11, fontFamily: fontMed, color: COLORS.primary[700] }}>{listCards.length}</Text>
                  </View>
                </View>
                {canDelete && (
                  <TouchableOpacity onPress={() => handleDeleteList(list.id)} hitSlop={8}>
                    <Trash2 size={15} color={COLORS.destructive} />
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView nestedScrollEnabled style={{ maxHeight: 420 }} contentContainerStyle={{ padding: SPACING[3], paddingBottom: SPACING[2] }}>
                {listCards.length === 0 ? (
                  <Text style={{ fontSize: 12, fontFamily: fontReg, color: COLORS.lightMuted, textAlign: 'center', paddingVertical: SPACING[4] }}>
                    {t('board.empty')}
                  </Text>
                ) : (
                  listCards.map((card) => (
                    <View key={card.id} style={{ marginBottom: SPACING[2] }}>
                      <TouchableOpacity
                        onPress={() => openEditCard(card)}
                        activeOpacity={0.85}
                        style={{
                          padding: SPACING[3],
                          ...neuRaisedStyle(NEU_BG, 0.75, RADIUS.lg),
                        }}
                      >
                        <View style={{ flexDirection: row, alignItems: 'flex-start', gap: 8 }}>
                          <Text style={{ flex: 1, fontSize: 14, fontFamily: fontSemi, color: COLORS.lightText, textAlign: isRTL ? 'right' : 'left' }}>
                            {card.title}
                          </Text>
                          <TouchableOpacity onPress={() => toggleStar(card.id)} hitSlop={8} accessibilityLabel={t('board.star')}>
                            <Star size={16} color={card.isStarred ? '#eab308' : COLORS.lightMuted} fill={card.isStarred ? '#eab308' : 'transparent'} />
                          </TouchableOpacity>
                        </View>
                        {!!card.description && (
                          <Text numberOfLines={2} style={{ marginTop: 6, fontSize: 12, fontFamily: fontReg, color: COLORS.lightSub, textAlign: isRTL ? 'right' : 'left' }}>
                            {card.description}
                          </Text>
                        )}
                        <TouchableOpacity
                          onPress={() => openMoveCard(card)}
                          style={{ marginTop: SPACING[2], flexDirection: row, alignItems: 'center', gap: 4, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}
                        >
                          <ArrowRightLeft size={12} color={COLORS.primary[500]} />
                          <Text style={{ fontSize: 11, fontFamily: fontMed, color: COLORS.primary[600] }}>{t('board.move')}</Text>
                        </TouchableOpacity>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </ScrollView>

              <TouchableOpacity
                onPress={() => openAddCard(list.id)}
                style={{
                  margin: SPACING[3], marginTop: 0, height: 40, borderRadius: RADIUS.lg,
                  borderWidth: 1.5,
                  borderTopColor: 'rgba(255,255,255,0.95)',
                  borderStartColor: 'rgba(255,255,255,0.88)',
                  borderBottomColor: 'rgba(100,116,139,0.28)',
                  borderEndColor: 'rgba(100,116,139,0.22)',
                  backgroundColor: NEU_BG,
                  shadowColor: '#64748b',
                  shadowOpacity: 0.28,
                  shadowRadius: 5,
                  shadowOffset: { width: 3, height: 3 },
                  elevation: 4,
                  flexDirection: row, alignItems: 'center', justifyContent: 'center', gap: 6,
                }}
              >
                <Plus size={14} color={COLORS.primary[600]} />
                <Text style={{ fontSize: 13, fontFamily: fontMed, color: COLORS.primary[600] }}>{t('board.addCard')}</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>

      {/* Add list */}
      <Sheet visible={sheet === 'list'} title={t('board.addList')} onClose={closeSheet} isRTL={isRTL} bottomInset={insets.bottom}>
        <Field label={t('board.cardTitle')} value={title} onChange={setTitle} placeholder={t('board.cardTitle')} isRTL={isRTL} />
        <PrimaryBtn label={t('board.save')} onPress={handleAddList} isRTL={isRTL} />
        <TouchableOpacity onPress={closeSheet} style={{ alignItems: 'center', marginTop: SPACING[3] }}>
          <Text style={{ fontSize: 13, fontFamily: fontMed, color: COLORS.lightMuted }}>{t('board.cancel')}</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Add card */}
      <Sheet visible={sheet === 'card'} title={t('board.addCard')} onClose={closeSheet} isRTL={isRTL} bottomInset={insets.bottom}>
        <Field label={t('board.cardTitle')} value={title} onChange={setTitle} placeholder={t('board.cardTitle')} isRTL={isRTL} />
        <Field label={t('board.description')} value={description} onChange={setDescription} placeholder={t('board.description')} multiline isRTL={isRTL} />
        <PrimaryBtn label={t('board.save')} onPress={handleAddCard} isRTL={isRTL} />
        <TouchableOpacity onPress={closeSheet} style={{ alignItems: 'center', marginTop: SPACING[3] }}>
          <Text style={{ fontSize: 13, fontFamily: fontMed, color: COLORS.lightMuted }}>{t('board.cancel')}</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Edit card */}
      <Sheet visible={sheet === 'edit'} title={t('board.edit')} onClose={closeSheet} isRTL={isRTL} bottomInset={insets.bottom}>
        <Field label={t('board.cardTitle')} value={title} onChange={setTitle} placeholder={t('board.cardTitle')} isRTL={isRTL} />
        <Field label={t('board.description')} value={description} onChange={setDescription} placeholder={t('board.description')} multiline isRTL={isRTL} />
        <PrimaryBtn label={t('board.save')} onPress={handleSaveEdit} isRTL={isRTL} />
        <PrimaryBtn label={t('board.delete')} onPress={handleDeleteCard} isRTL={isRTL} danger />
        <TouchableOpacity onPress={closeSheet} style={{ alignItems: 'center', marginTop: SPACING[3] }}>
          <Text style={{ fontSize: 13, fontFamily: fontMed, color: COLORS.lightMuted }}>{t('board.cancel')}</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Move card */}
      <Sheet visible={sheet === 'move'} title={t('board.move')} onClose={closeSheet} isRTL={isRTL} bottomInset={insets.bottom}>
        {lists
          .filter((l) => l.id !== activeCard?.listId)
          .map((l) => (
            <TouchableOpacity
              key={l.id}
              onPress={() => handleMoveCard(l.id)}
              style={{
                paddingVertical: SPACING[3], paddingHorizontal: SPACING[3], marginBottom: SPACING[2],
                borderRadius: RADIUS.lg, backgroundColor: COLORS.lightBg, borderWidth: 1, borderColor: COLORS.lightBorder,
              }}
            >
              <Text style={{ fontSize: 14, fontFamily: fontSemi, color: COLORS.lightText, textAlign: isRTL ? 'right' : 'left' }}>
                {listLabel(l, t)}
              </Text>
            </TouchableOpacity>
          ))}
        <TouchableOpacity onPress={closeSheet} style={{ alignItems: 'center', marginTop: SPACING[2] }}>
          <Text style={{ fontSize: 13, fontFamily: fontMed, color: COLORS.lightMuted }}>{t('board.cancel')}</Text>
        </TouchableOpacity>
      </Sheet>
    </View>
  );
}
