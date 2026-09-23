// TodoTab.js — Production-ready, RTL-safe, fully localized
import React, {
  useState, useEffect, useCallback, useRef, useMemo,
} from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  Animated, KeyboardAvoidingView, Platform, Pressable,
  Dimensions, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Reanimated, {
  useSharedValue, useAnimatedStyle, withSpring,
  FadeInDown, FadeIn, ZoomIn,
} from 'react-native-reanimated';
import {
  Inbox, Sun, Star, FolderPlus, Plus, X, Check,
  CalendarDays, AlignLeft, Tag, Folder,
  Circle, CheckCircle2, Edit3, Trash2,
  ChevronDown, AlertCircle, ArrowUp, ArrowDown,
  Flame, CheckSquare, WifiOff,
} from 'lucide-react-native';

import apiClient from '../../helpers/apiClient';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, SHADOWS, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import HeaderTabs from '../../components/atoms/HeaderTabs';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const TODO_STORAGE_KEY   = '@so7bafit_todos_v1';
const FOLDER_STORAGE_KEY = '@so7bafit_folders_v1';
const TODO_PENDING_KEY   = '@so7bafit_todos_pending_v1';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function nowTimeStr() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const PRIORITY_CONFIG = {
  none:   { hex: COLORS.primary[300], Icon: Circle      },
  low:    { hex: COLORS.primary[500], Icon: ArrowDown   },
  medium: { hex: '#f59e0b',           Icon: ArrowUp     },
  high:   { hex: '#ef4444',           Icon: AlertCircle },
  urgent: { hex: '#dc2626',           Icon: Flame       },
};

const SYSTEM_FOLDERS = [
  { id: 'inbox',   nameKey: 'todo.folders.inbox',   Icon: Inbox, hex: COLORS.primary[600] },
  { id: 'today',   nameKey: 'todo.folders.today',   Icon: Sun,   hex: '#f59e0b'           },
  { id: 'starred', nameKey: 'todo.folders.starred', Icon: Star,  hex: '#eab308'           },
];

// ─── Storage helpers ──────────────────────────────────────────────────────────

function normalizeTask(t) {
  return {
    id:        String(t.id ?? t._id ?? ''),
    title:     t.title ?? '',
    folderId:  t.folderId == null ? 'inbox' : String(t.folderId ?? 'inbox'),
    completed: !!t.completed,
    status:    t.status ?? (t.completed ? 'completed' : 'todo'),
    priority:  t.priority ?? 'none',
    dueDate:   t.dueDate ?? null,
    isStarred: !!(t.isStarred ?? t.starred),
    notes:     t.notes ?? '',
    subtasks:  Array.isArray(t.subtasks) ? t.subtasks.map(st => ({
      id: String(st.id ?? st._id ?? ''), title: st.title ?? '', completed: !!st.completed,
    })) : [],
    createdAt: t.createdAt ? new Date(t.createdAt) : new Date(),
  };
}

async function loadTodos()  { try { const raw = await AsyncStorage.getItem(TODO_STORAGE_KEY); return raw ? JSON.parse(raw).map(normalizeTask) : []; } catch { return []; } }
async function saveTodos(tasks) { try { await AsyncStorage.setItem(TODO_STORAGE_KEY, JSON.stringify(tasks)); } catch {} }
async function loadFolders() { try { const raw = await AsyncStorage.getItem(FOLDER_STORAGE_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; } }
async function saveFolders(folders) { try { await AsyncStorage.setItem(FOLDER_STORAGE_KEY, JSON.stringify(folders)); } catch {} }
async function loadPendingChanges() { try { const raw = await AsyncStorage.getItem(TODO_PENDING_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; } }
async function savePendingChanges(changes) { try { await AsyncStorage.setItem(TODO_PENDING_KEY, JSON.stringify(changes)); } catch {} }

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonPulse({ width, height, radius = 12 }) {
  const opacity = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.7, duration: 800, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true }),
    ])).start();
  }, []);
  return <Animated.View style={{ width, height, borderRadius: radius, backgroundColor: `${COLORS.primary[200]}`, opacity }} />;
}

function TodoSkeleton({ isRTL }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      {/* Neu header */}
      <View style={{ margin: 5, borderRadius: RADIUS['2xl'], overflow: 'hidden', ...neuRaisedStyle(COLORS.primary[700], 1.1, RADIUS['2xl']) }}>
        <View style={{ backgroundColor: COLORS.primary[800], padding: SPACING[5], paddingBottom: SPACING[4] }}>
          <View style={{ flexDirection: row, justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING[3] }}>
            <View style={{ gap: 8 }}>
              <SkeletonPulse width={72} height={10} radius={5} />
              <SkeletonPulse width={100} height={24} radius={8} />
            </View>
            <SkeletonPulse width={72} height={36} radius={RADIUS.lg} />
          </View>
          <SkeletonPulse width="100%" height={4} radius={2} />
          <View style={{ flexDirection: row, gap: 8, marginTop: SPACING[3] }}>
            {[0, 1, 2, 3, 4].map(i => (
              <SkeletonPulse key={i} width={78} height={30} radius={RADIUS.full} />
            ))}
          </View>
        </View>
      </View>

      <View style={{ padding: SPACING[4], gap: 12 }}>
        {/* Quick add */}
        <View style={{ padding: 10, ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }}>
          <SkeletonPulse width="100%" height={44} radius={22} />
        </View>

        {/* Task cards */}
        {[0, 1, 2, 3].map(i => (
          <View
            key={i}
            style={{
              flexDirection: row,
              alignItems: 'flex-start',
              gap: SPACING[3],
              paddingVertical: SPACING[3],
              paddingHorizontal: SPACING[4],
              ...neuRaisedStyle(NEU_BG, 0.8, RADIUS.lg),
            }}>
            <SkeletonPulse width={22} height={22} radius={11} />
            <View style={{ flex: 1, gap: 8 }}>
              <SkeletonPulse width={`${55 + i * 8}%`} height={14} radius={6} />
              <View style={{ flexDirection: row, gap: 6 }}>
                <SkeletonPulse width={58} height={20} radius={RADIUS.full} />
                <SkeletonPulse width={48} height={20} radius={RADIUS.full} />
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <SkeletonPulse width={30} height={30} radius={RADIUS.md} />
              <SkeletonPulse width={30} height={30} radius={RADIUS.md} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// ─── Pending Banner ────────────────────────────────────────────────────────────

function PendingBanner({ count, isRTL, t }) {
  if (!count) return null;
  return (
    <Reanimated.View entering={FadeInDown.duration(280).springify()}>
      <View style={{
        flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2],
        marginHorizontal: SPACING[4], marginTop: SPACING[3],
        paddingHorizontal: SPACING[3], paddingVertical: SPACING[2],
        backgroundColor: 'rgba(245,158,11,0.08)',
        borderRadius: RADIUS.xl, borderWidth: 1, borderColor: 'rgba(245,158,11,0.2)',
      }}>
        <WifiOff size={13} color="#f59e0b" strokeWidth={2.5} />
        <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#b45309', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
          {t('todo.pendingChanges', { count })}
        </Text>
      </View>
    </Reanimated.View>
  );
}

// ─── Bottom Sheet ─────────────────────────────────────────────────────────────

function BottomSheet({ visible, onClose, title, children, insets, isRTL }) {
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  const [mounted,  setMounted] = useState(false);

  useHideFloatingBar(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 1 }),
        Animated.timing(opacity,    { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, { toValue: SCREEN_HEIGHT, duration: 260, useNativeDriver: true }),
        Animated.timing(opacity,    { toValue: 0,              duration: 200, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
  }, [visible]);

  if (!mounted) return null;
  const fontBlack = getFont('black', isRTL);

  return (
    <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, zIndex: 999 }}>
      <Animated.View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.52)', opacity }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View style={{
        position: 'absolute', bottom: 0, start: 0, end: 0,
        backgroundColor: '#fff',
        borderTopStartRadius: RADIUS['3xl'], borderTopEndRadius: RADIUS['3xl'],
        height: SCREEN_HEIGHT * 0.92,
        maxHeight: SCREEN_HEIGHT * 0.92,
        transform: [{ translateY }],
        paddingBottom: insets?.bottom || 0,
        overflow: 'hidden',
        ...SHADOWS.card, shadowOpacity: 0.18,
      }}>
        <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0' }} />
        </View>
        {title && (
          <View style={{
            flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between',
            paddingHorizontal: SPACING[5], paddingBottom: SPACING[4],
            borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
          }}>
            <Text style={{ fontSize: 16, fontFamily: fontBlack, color: '#0f172a' }}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={{ width: 32, height: 32, borderRadius: RADIUS.md, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' }}>
              <X size={14} color="#64748b" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        )}
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} decelerationRate={0.92} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

// ─── Todo Header ──────────────────────────────────────────────────────────────

function TodoHeader({ folders, allTasks, selectedFolder, onSelectFolder, onAdd, onAddFolder, onDeleteFolder, t, isRTL }) {
  const fontBold  = getFont('bold',  isRTL);
  const fontBlack = getFont('black', isRTL);
  const fontMed   = getFont('medium', isRTL);

  const currentFolder = folders.find(f => f.id === selectedFolder);
  const cfg           = SYSTEM_FOLDERS.find(s => s.id === selectedFolder);

  const getFolderCount = fid => {
    if (fid === 'today')   return allTasks.filter(tk => tk.dueDate === todayISO() && !tk.completed).length;
    if (fid === 'starred') return allTasks.filter(tk => tk.isStarred && !tk.completed).length;
    return allTasks.filter(tk => tk.folderId === fid && !tk.completed).length;
  };

  const activeTasks = allTasks.filter(tk => {
    if (selectedFolder === 'today')   return tk.dueDate === todayISO();
    if (selectedFolder === 'starred') return tk.isStarred;
    return tk.folderId === selectedFolder;
  });

  const total = activeTasks.length;
  const done  = activeTasks.filter(tk => tk.completed).length;
  const pct   = total > 0 ? done / total : 0;

  return (
    <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: COLORS.primary[900], shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
    <LinearGradient
      colors={[COLORS.primary[900], COLORS.primary[800], COLORS.primary[700], COLORS.secondary[700]]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{
        overflow: 'hidden',
        borderRadius: RADIUS['2xl'],
        borderWidth: 1.5,
        borderTopColor: 'rgba(255,255,255,0.38)',
        borderStartColor: 'rgba(255,255,255,0.28)',
        borderBottomColor: 'rgba(15,34,128,0.45)',
        borderEndColor: 'rgba(15,34,128,0.35)',
      }}>
      <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, top: -100, start: -50, backgroundColor: 'rgba(255,255,255,0.05)' }} />
      <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, bottom: -50, end: -30, backgroundColor: 'rgba(255,255,255,0.04)' }} />

      <View style={{ paddingHorizontal: SPACING[5], paddingTop: SPACING[4] }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[3] }}>
          <View>
            {cfg && (
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <cfg.Icon size={11} color="rgba(255,255,255,0.7)" strokeWidth={2} />
                <Text style={{ fontSize: 10, fontFamily: fontMed, color: 'rgba(255,255,255,0.6)', letterSpacing: 1, textTransform: 'uppercase' }}>
                  {t(currentFolder?.nameKey || 'todo.todos')}
                </Text>
              </View>
            )}
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ fontSize: 24, fontFamily: fontBlack, color: '#fff', letterSpacing: -0.5 }}>
                {total > 0 ? `${done}/${total}` : t('todo.todos')}
              </Text>
              {total > 0 && (
                <Reanimated.View entering={ZoomIn.duration(400)}>
                  <View style={{ backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 100, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ fontSize: 11, fontFamily: fontBold, color: '#fff' }}>{Math.round(pct * 100)}%</Text>
                  </View>
                </Reanimated.View>
              )}
            </View>
          </View>

          <TouchableOpacity
            onPress={onAdd}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: SPACING[3], height: 36, borderRadius: RADIUS.lg, ...neuRaisedStyle(NEU_BG, 0.75, RADIUS.lg) }}>
            <Plus size={14} color={COLORS.primary[600]} strokeWidth={2.5} />
            <Text style={{ fontSize: 12, fontFamily: fontBold, color: COLORS.primary[700] }}>{t('todo.add')}</Text>
          </TouchableOpacity>
        </View>

        {total > 0 && (
          <View style={{ height: 4, borderRadius: RADIUS.full, backgroundColor: 'rgba(255,255,255,0.18)', marginBottom: SPACING[3], overflow: 'hidden' }}>
            <View style={{ height: '100%', borderRadius: RADIUS.full, backgroundColor: '#fff', width: `${pct * 100}%` }} />
          </View>
        )}
      </View>

      {/* Folder filter chips — unified HeaderTabs (Money style) */}
      <HeaderTabs
        tabs={folders.map(folder => {
          const sysFolder = SYSTEM_FOLDERS.find(s => s.id === folder.id);
          return {
            key: folder.id,
            label: folder.nameKey ? t(folder.nameKey) : folder.name || folder.id,
            Icon: sysFolder?.Icon || Folder,
            count: getFolderCount(folder.id),
            onLongPress: !sysFolder && onDeleteFolder
              ? () => {
                  Alert.alert(
                    t('todo.deleteFolder') || 'Delete folder',
                    t('todo.deleteFolderConfirm') || 'Tasks move to Inbox. Continue?',
                    [
                      { text: t('todo.cancel'), style: 'cancel' },
                      { text: t('todo.delete') || 'Delete', style: 'destructive', onPress: () => onDeleteFolder(folder.id) },
                    ],
                  );
                }
              : undefined,
          };
        })}
        active={selectedFolder}
        onChange={onSelectFolder}
        isRTL={isRTL}
        trailing={
          <TouchableOpacity
            onPress={onAddFolder}
            activeOpacity={0.85}
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: SPACING[3],
              paddingVertical: 8,
              borderRadius: RADIUS.lg,
              backgroundColor: 'rgba(255,255,255,0.08)',
              borderWidth: 1.2,
              borderColor: 'rgba(255,255,255,0.28)',
              borderStyle: 'dashed',
            }}>
            <FolderPlus size={11} color='rgba(255,255,255,0.55)' strokeWidth={2} />
            <Text style={{ fontSize: 11, fontFamily: fontBold, color: 'rgba(255,255,255,0.55)' }}>{t('todo.addFolder')}</Text>
          </TouchableOpacity>
        }
      />
    </LinearGradient>
    </View>
  );
}

// ─── Quick Add ────────────────────────────────────────────────────────────────

function QuickAdd({ onAdd, t, isRTL }) {
  const [value, setValue] = useState('');
  const inputRef = useRef(null);
  const fontMed  = getFont('medium', isRTL);

  const submit = () => {
    if (!value.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAdd(value.trim());
    setValue('');
    inputRef.current?.focus();
  };

  return (
    <Reanimated.View entering={FadeInDown.duration(280).springify()}>
      <View style={{
        flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2],
        margin: SPACING[4], marginBottom: SPACING[3],
        paddingHorizontal: SPACING[4], paddingVertical: SPACING[3],
        backgroundColor: `${COLORS.primary[500]}07`,
        borderWidth: 1.5, borderColor: `${COLORS.primary[500]}18`,
        borderRadius: RADIUS['2xl'], borderStyle: 'dashed',
      }}>
        <Plus size={16} color={COLORS.primary[400]} strokeWidth={2} />
        <TextInput
          ref={inputRef}
          style={{ flex: 1, fontSize: 14, fontFamily: fontMed, color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}
          value={value}
          onChangeText={setValue}
          placeholder={t('todo.addTaskPlaceholder')}
          placeholderTextColor="#cbd5e1"
          onSubmitEditing={submit}
          returnKeyType="done"
        />
        {value.trim() ? (
          <TouchableOpacity onPress={submit} style={{ borderRadius: RADIUS.md, overflow: 'hidden' }}>
            <LinearGradient
              colors={[COLORS.primary[600], COLORS.secondary[500]]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md }}>
              <Check size={15} color="#fff" strokeWidth={3} />
            </LinearGradient>
          </TouchableOpacity>
        ) : null}
      </View>
    </Reanimated.View>
  );
}

// ─── Task Card ────────────────────────────────────────────────────────────────

function TaskCard({ task, onToggle, onToggleStar, onEdit, onDelete, onToggleSubtask, isRTL, index, isPending, t }) {
  const fontBold = getFont('bold',   isRTL);
  const fontMed  = getFont('medium', isRTL);
  const priCfg   = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.none;
  const doneSubtasks = task.subtasks.filter(s => s.completed).length;

  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Reanimated.View entering={FadeInDown.delay(index * 40).duration(260).springify()} style={animStyle}>
      <Pressable
        onPressIn={() => { scale.value = withSpring(0.985, { damping: 20 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 20 }); }}
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: SPACING[3],
          paddingVertical: SPACING[3], paddingHorizontal: SPACING[4],
          paddingStart: SPACING[5],
          marginHorizontal: SPACING[2],
          marginBottom: SPACING[2],
          ...neuRaisedStyle(task.completed ? '#e9edf4' : NEU_BG, 0.8, RADIUS.lg),
          opacity: task.completed ? 0.65 : 1,
          position: 'relative',
        }}>
        {/* Priority bar */}
        <View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, width: 3, borderRadius: 2, backgroundColor: priCfg.hex }} />

        {/* Pending indicator */}
        {isPending && (
          <View style={{ position: 'absolute', top: 6, end: 6 }}>
            <AlertCircle size={10} color="#f59e0b" strokeWidth={2.5} />
          </View>
        )}

        {/* Checkbox */}
        <TouchableOpacity
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onToggle(task.id); }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={{ paddingTop: 1 }}>
          {task.completed
            ? <CheckCircle2 size={22} color="#22c55e" strokeWidth={2.5} />
            : <Circle size={22} color="#cbd5e1" strokeWidth={1.8} />
          }
        </TouchableOpacity>

        {/* Content */}
        <TouchableOpacity style={{ flex: 1, minWidth: 0 }} onPress={() => onEdit(task)} activeOpacity={0.7}>
          <Text style={{
            fontSize: 14, fontFamily: fontBold,
            color: task.completed ? '#94a3b8' : '#1e293b',
            textDecorationLine: task.completed ? 'line-through' : 'none',
            lineHeight: 20, textAlign: isRTL ? 'right' : 'left',
          }} numberOfLines={2}>
            {task.title}
          </Text>

          {/* Badges */}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
            {task.dueDate && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, ...neuRaisedStyle(NEU_BG, 0.45, RADIUS.full) }}>
                <CalendarDays size={9} color="#64748b" strokeWidth={2} />
                <Text style={{ fontSize: 10, fontFamily: fontBold, color: '#64748b' }}>{task.dueDate}</Text>
              </View>
            )}
            {task.priority !== 'none' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: `${priCfg.hex}10`, borderWidth: 1, borderColor: `${priCfg.hex}22` }}>
                <priCfg.Icon size={9} color={priCfg.hex} strokeWidth={2.5} />
                <Text style={{ fontSize: 10, fontFamily: fontBold, color: priCfg.hex }}>{t(`todo.priority.${task.priority}`) || task.priority}</Text>
              </View>
            )}
            {task.subtasks.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, ...neuRaisedStyle(NEU_BG, 0.45, RADIUS.full) }}>
                <CheckSquare size={9} color="#64748b" strokeWidth={2} />
                <Text style={{ fontSize: 10, fontFamily: fontBold, color: '#64748b' }}>{doneSubtasks}/{task.subtasks.length}</Text>
              </View>
            )}
          </View>

          {/* Subtasks */}
          {task.subtasks.length > 0 && (
            <View style={{ marginTop: SPACING[2], gap: 4 }}>
              {task.subtasks.slice(0, 3).map(st => (
                <TouchableOpacity
                  key={st.id}
                  style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 7 }}
                  onPress={() => onToggleSubtask(task.id, st.id)}>
                  {st.completed
                    ? <CheckCircle2 size={13} color="#22c55e" strokeWidth={2.5} />
                    : <Circle size={13} color="#cbd5e1" strokeWidth={1.8} />
                  }
                  <Text style={{
                    fontSize: 12, fontFamily: fontMed, color: '#94a3b8',
                    textDecorationLine: st.completed ? 'line-through' : 'none', flex: 1,
                    textAlign: isRTL ? 'right' : 'left',
                  }} numberOfLines={1}>
                    {st.title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </TouchableOpacity>

        {/* Action buttons */}
        <View style={{ gap: 5 }}>
          <TouchableOpacity
            style={{ width: 30, height: 30, borderRadius: RADIUS.md, backgroundColor: task.isStarred ? 'rgba(234,179,8,0.1)' : '#f8fafc', borderWidth: 1, borderColor: task.isStarred ? 'rgba(234,179,8,0.3)' : '#e2e8f0', alignItems: 'center', justifyContent: 'center' }}
            onPress={() => onToggleStar(task.id)}>
            <Star size={13} color={task.isStarred ? '#f59e0b' : '#94a3b8'} strokeWidth={2} fill={task.isStarred ? '#f59e0b' : 'none'} />
          </TouchableOpacity>
          <TouchableOpacity
            style={{ width: 30, height: 30, borderRadius: RADIUS.md, backgroundColor: 'rgba(239,68,68,0.06)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.15)', alignItems: 'center', justifyContent: 'center' }}
            onPress={() => onDelete(task.id)}>
            <Trash2 size={13} color="#ef4444" strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </Pressable>
    </Reanimated.View>
  );
}

// ─── Form Field ────────────────────────────────────────────────────────────────

function FormField({ label, icon: Icon, children, isRTL }) {
  return (
    <View style={{ marginBottom: SPACING[4] }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        {Icon && <Icon size={11} color={COLORS.primary[400]} strokeWidth={2.5} />}
        <Text style={{ fontSize: 9, fontFamily: getFont('bold', isRTL), color: COLORS.primary[400], textTransform: 'uppercase', letterSpacing: 1.2 }}>
          {label}
        </Text>
      </View>
      {children}
    </View>
  );
}

// ─── Task Form ────────────────────────────────────────────────────────────────

function TaskForm({ task, onSave, onClose, folders, onAddSubtask, onDeleteSubtask, t, isRTL }) {
  const fontMed  = getFont('medium', isRTL);
  const fontBold = getFont('bold',   isRTL);

  const [form, setForm] = useState(() => task ? {
    title:     task.title,
    notes:     task.notes || '',
    status:    task.status || 'todo',
    priority:  task.priority || 'none',
    dueDate:   task.dueDate || '',
    folderId:  task.folderId || 'inbox',
    isStarred: !!task.isStarred,
  } : {
    title: '', notes: '', status: 'todo', priority: 'none',
    dueDate: '', folderId: 'inbox', isStarred: false,
  });

  const [priOpen, setPriOpen] = useState(false);
  const [folOpen, setFolOpen] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');
  const field = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const subtasks = task?.subtasks || [];
  const canEditSubtasks = !!(task?.id && !String(task.id).startsWith('tmp_'));

  const inputStyle = {
    backgroundColor: '#f8fafc', borderWidth: 1.5, borderColor: '#e2e8f0',
    borderRadius: RADIUS.lg, paddingHorizontal: SPACING[3], paddingVertical: SPACING[3],
    fontSize: 15, fontFamily: fontMed, color: '#1e293b', minHeight: 48,
    textAlign: isRTL ? 'right' : 'left',
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={{ padding: SPACING[5] }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        decelerationRate={0.92}
        scrollEventThrottle={16}>

        {/* Title */}
        <FormField label={t('todo.title')} icon={Edit3} isRTL={isRTL}>
          <TextInput style={inputStyle} value={form.title} onChangeText={v => field('title', v)} placeholder={t('todo.addTaskPlaceholder')} placeholderTextColor="#cbd5e1" autoFocus />
        </FormField>

        {/* Notes */}
        <FormField label={t('todo.notes')} icon={AlignLeft} isRTL={isRTL}>
          <TextInput style={[inputStyle, { height: 80, textAlignVertical: 'top' }]} value={form.notes} onChangeText={v => field('notes', v)} placeholder={t('todo.notesPlaceholder')} placeholderTextColor="#cbd5e1" multiline />
        </FormField>

        {/* Priority */}
        <FormField label={t('todo.priority')} icon={Tag} isRTL={isRTL}>
          <TouchableOpacity style={[inputStyle, { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }]} onPress={() => setPriOpen(p => !p)}>
            {(() => {
              const cfg = PRIORITY_CONFIG[form.priority] || PRIORITY_CONFIG.none;
              return (
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
                  <cfg.Icon size={14} color={cfg.hex} strokeWidth={2} />
                  <Text style={{ fontFamily: fontMed, color: '#1e293b', fontSize: 15 }}>{t(`todo.priority.${form.priority}`) || form.priority}</Text>
                </View>
              );
            })()}
            <ChevronDown size={14} color="#94a3b8" strokeWidth={2} style={{ transform: [{ rotate: priOpen ? '180deg' : '0deg' }] }} />
          </TouchableOpacity>
          {priOpen && (
            <View style={{ backgroundColor: '#fff', borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: '#e2e8f0', marginTop: 4, overflow: 'hidden', ...SHADOWS.card, shadowOpacity: 0.08 }}>
              {Object.entries(PRIORITY_CONFIG).map(([key, cfg]) => (
                <TouchableOpacity
                  key={key}
                  style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING[4], paddingVertical: SPACING[3], backgroundColor: form.priority === key ? `${cfg.hex}08` : '#fff', borderBottomWidth: 1, borderBottomColor: '#f8fafc' }}
                  onPress={() => { field('priority', key); setPriOpen(false); }}>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
                    <cfg.Icon size={14} color={cfg.hex} strokeWidth={2} />
                    <Text style={{ fontFamily: fontBold, color: form.priority === key ? cfg.hex : '#475569', fontSize: 14 }}>{t(`todo.priority.${key}`) || key}</Text>
                  </View>
                  {form.priority === key && <Check size={14} color={cfg.hex} strokeWidth={2.5} />}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </FormField>

        {/* Folder */}
        <FormField label={t('todo.folder')} icon={Folder} isRTL={isRTL}>
          <TouchableOpacity style={[inputStyle, { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }]} onPress={() => setFolOpen(p => !p)}>
            {(() => {
              const fol = folders.find(f => f.id === form.folderId);
              const sys = SYSTEM_FOLDERS.find(s => s.id === form.folderId);
              return (
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
                  {sys ? <sys.Icon size={14} color={sys.hex} strokeWidth={2} /> : <Folder size={14} color={COLORS.primary[400]} strokeWidth={2} />}
                  <Text style={{ fontFamily: fontMed, color: '#1e293b', fontSize: 15 }}>{fol?.nameKey ? t(fol.nameKey) : fol?.name || form.folderId}</Text>
                </View>
              );
            })()}
            <ChevronDown size={14} color="#94a3b8" strokeWidth={2} style={{ transform: [{ rotate: folOpen ? '180deg' : '0deg' }] }} />
          </TouchableOpacity>
          {folOpen && (
            <View style={{ backgroundColor: '#fff', borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: '#e2e8f0', marginTop: 4, overflow: 'hidden', ...SHADOWS.card, shadowOpacity: 0.08 }}>
              {folders.filter(f => f.id !== 'today' && f.id !== 'starred').map(f => {
                const sys = SYSTEM_FOLDERS.find(s => s.id === f.id);
                return (
                  <TouchableOpacity
                    key={f.id}
                    style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING[4], paddingVertical: SPACING[3], backgroundColor: form.folderId === f.id ? `${COLORS.primary[500]}08` : '#fff', borderBottomWidth: 1, borderBottomColor: '#f8fafc' }}
                    onPress={() => { field('folderId', f.id); setFolOpen(false); }}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
                      {sys ? <sys.Icon size={14} color={sys.hex} strokeWidth={2} /> : <Folder size={14} color={COLORS.primary[400]} strokeWidth={2} />}
                      <Text style={{ fontFamily: fontBold, color: form.folderId === f.id ? COLORS.primary[600] : '#475569', fontSize: 14 }}>{f.nameKey ? t(f.nameKey) : f.name || f.id}</Text>
                    </View>
                    {form.folderId === f.id && <Check size={14} color={COLORS.primary[500]} strokeWidth={2.5} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </FormField>

        {/* Due date */}
        <FormField label={t('todo.dueDate')} icon={CalendarDays} isRTL={isRTL}>
          <TextInput style={inputStyle} value={form.dueDate} onChangeText={v => field('dueDate', v)} placeholder="YYYY-MM-DD" placeholderTextColor="#cbd5e1" keyboardType="numbers-and-punctuation" />
        </FormField>

        {canEditSubtasks && (
          <FormField label={t('todo.subtasks') || 'Subtasks'} icon={CheckSquare} isRTL={isRTL}>
            <View style={{ gap: 8 }}>
              {subtasks.map(st => (
                <View key={st.id} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, backgroundColor: '#f8fafc', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 10, paddingVertical: 8 }}>
                  <Text style={{ flex: 1, fontFamily: fontMed, fontSize: 13, color: st.completed ? '#94a3b8' : '#334155', textDecorationLine: st.completed ? 'line-through' : 'none', textAlign: isRTL ? 'right' : 'left' }}>{st.title}</Text>
                  <TouchableOpacity onPress={() => onDeleteSubtask?.(task.id, st.id)} hitSlop={8}>
                    <Trash2 size={14} color="#ef4444" strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              ))}
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  style={[inputStyle, { flex: 1, minHeight: 42 }]}
                  value={newSubtask}
                  onChangeText={setNewSubtask}
                  placeholder={t('todo.addSubtask') || 'Add subtask...'}
                  placeholderTextColor="#cbd5e1"
                  onSubmitEditing={() => {
                    if (!newSubtask.trim()) return;
                    onAddSubtask?.(task.id, newSubtask.trim());
                    setNewSubtask('');
                  }}
                />
                <TouchableOpacity
                  onPress={() => {
                    if (!newSubtask.trim()) return;
                    onAddSubtask?.(task.id, newSubtask.trim());
                    setNewSubtask('');
                  }}
                  style={{ width: 42, height: 42, borderRadius: RADIUS.lg, backgroundColor: COLORS.primary[600], alignItems: 'center', justifyContent: 'center' }}>
                  <Plus size={18} color="#fff" strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            </View>
          </FormField>
        )}

        {/* Action buttons */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[3], marginTop: SPACING[2], marginBottom: SPACING[10] }}>
          <TouchableOpacity
            style={{ flex: 1, height: 50, borderRadius: RADIUS.lg, backgroundColor: '#f8fafc', borderWidth: 1.5, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' }}
            onPress={onClose}>
            <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#64748b' }}>{t('todo.cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{ flex: 2, borderRadius: RADIUS.lg, overflow: 'hidden' }}
            onPress={() => onSave(form)}
            disabled={!form.title.trim()}>
            <LinearGradient
              colors={[COLORS.primary[600], COLORS.secondary[500]]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={{ height: 50, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
              <Check size={14} color="#fff" strokeWidth={3} />
              <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#fff' }}>{task ? t('todo.save') : t('todo.add')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Main TodoTab ─────────────────────────────────────────────────────────────

export default function TodoTab() {
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useTranslation();

  const [tasks,          setTasks]          = useState([]);
  const [customFolders,  setCustomFolders]  = useState([]);
  const [selectedFolder, setSelectedFolder] = useState('inbox');
  const [loading,        setLoading]        = useState(true);
  const [showForm,       setShowForm]       = useState(false);
  const [editingTask,    setEditingTask]    = useState(null);
  const [showAddFolder,  setShowAddFolder]  = useState(false);
  const [newFolderName,  setNewFolderName]  = useState('');
  const [pendingChanges, setPendingChanges] = useState([]);
  const [isOnline,       setIsOnline]       = useState(true);

  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => setIsOnline(!!state.isConnected));
    return () => unsub();
  }, []);

  const mergeTodosWithPending = useCallback((serverTasks, pending) => {
    let list = [...(serverTasks || [])];
    for (const change of pending) {
      if (change.type === 'toggle' && change.payload?.taskId) {
        list = list.map(tk =>
          tk.id === change.payload.taskId ? { ...tk, ...change.payload.body } : tk,
        );
      } else if (change.type === 'save' && change.payload?.isNew && change.payload?.form) {
        const tempId = change.payload.tempId || `tmp_pending_${change.id}`;
        if (!list.some(tk => tk.id === tempId)) {
          list = [normalizeTask({ id: tempId, ...change.payload.form }), ...list];
        }
      } else if (change.type === 'save' && !change.payload?.isNew && change.payload?.taskId) {
        list = list.map(tk =>
          tk.id === change.payload.taskId ? { ...tk, ...change.payload.form, id: tk.id } : tk,
        );
      } else if (change.type === 'delete' && change.payload?.taskId) {
        list = list.filter(tk => tk.id !== change.payload.taskId);
      }
    }
    return list;
  }, []);

  // Sync pending when back online, then rehydrate from server
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    loadPendingChanges().then(async (pending) => {
      if (!pending.length || cancelled) return;
      const synced = [];
      const idMap = {};
      for (const change of pending) {
        try {
          if (change.type === 'toggle') {
            await apiClient.patch(`/todos/${change.payload.taskId}`, change.payload.body);
            synced.push(change.id);
          } else if (change.type === 'save') {
            if (change.payload.isNew) {
              const { data } = await apiClient.post('/todos', change.payload.form);
              const created = normalizeTask(data?.data ?? data);
              if (created?.id && change.payload.tempId) idMap[change.payload.tempId] = created.id;
            } else {
              await apiClient.patch(`/todos/${change.payload.taskId}`, change.payload.form);
            }
            synced.push(change.id);
          } else if (change.type === 'delete') {
            await apiClient.delete(`/todos/${change.payload.taskId}`);
            synced.push(change.id);
          }
        } catch {}
      }
      if (cancelled) return;
      if (Object.keys(idMap).length) {
        setTasks(prev => {
          const n = prev.map(tk => (idMap[tk.id] ? { ...tk, id: idMap[tk.id] } : tk));
          saveTodos(n);
          return n;
        });
      }
      const remaining = pending.filter(c => !synced.includes(c.id));
      setPendingChanges(remaining);
      await savePendingChanges(remaining);
      try {
        const [tr, fr] = await Promise.all([apiClient.get('/todos'), apiClient.get('/todo/folders')]);
        if (cancelled) return;
        const serverTasks = (tr.data || []).map(normalizeTask);
        const serverFolders = (fr.data || []).filter(f => !['inbox', 'today', 'starred'].includes(f.id));
        const merged = mergeTodosWithPending(serverTasks, remaining);
        setTasks(merged);
        saveTodos(merged);
        setCustomFolders(serverFolders);
        saveFolders(serverFolders);
      } catch {}
    });
    return () => { cancelled = true; };
  }, [isOnline, mergeTodosWithPending]);

  const addPending = useCallback(async (change) => {
    const c = { ...change, id: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` };
    setPendingChanges(prev => {
      const next = [...prev, c];
      savePendingChanges(next);
      return next;
    });
  }, []);

  const allFolders = useMemo(() => [
    ...SYSTEM_FOLDERS,
    ...customFolders.map(f => ({ ...f, nameKey: null })),
  ], [customFolders]);

  // Initial load — merge server with pending so offline edits survive hydrate
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [localTasks, localFolders, pending] = await Promise.all([loadTodos(), loadFolders(), loadPendingChanges()]);
      if (!mounted) return;
      setTasks(localTasks);
      setCustomFolders(localFolders);
      setPendingChanges(pending);
      setLoading(false);
      try {
        const [tr, fr] = await Promise.all([apiClient.get('/todos'), apiClient.get('/todo/folders')]);
        if (!mounted) return;
        const serverTasks   = (tr.data || []).map(normalizeTask);
        const serverFolders = (fr.data || []).filter(f => !['inbox','today','starred'].includes(f.id));
        const merged = mergeTodosWithPending(serverTasks, pending);
        // Keep any local temp rows not yet mirrored in pending merge
        const localTemps = localTasks.filter(tk => String(tk.id).startsWith('tmp_') && !merged.some(m => m.id === tk.id));
        const finalTasks = [...localTemps, ...merged];
        setTasks(finalTasks);
        saveTodos(finalTasks);
        setCustomFolders(serverFolders);
        saveFolders(serverFolders);
      } catch {}
    })();
    return () => { mounted = false; };
  }, [mergeTodosWithPending]);

  const filteredTasks = useMemo(() => {
    if (selectedFolder === 'today')   return tasks.filter(tk => tk.dueDate === todayISO());
    if (selectedFolder === 'starred') return tasks.filter(tk => tk.isStarred);
    return tasks.filter(tk => tk.folderId === selectedFolder);
  }, [tasks, selectedFolder]);

  const handleQuickAdd = useCallback(async (title) => {
    const folderId = ['today','starred'].includes(selectedFolder) ? 'inbox' : selectedFolder;
    const newTask  = normalizeTask({
      id: `tmp_${Date.now()}`, title, folderId,
      completed: false, status: 'todo', priority: 'none',
      isStarred: selectedFolder === 'starred',
      dueDate: selectedFolder === 'today' ? todayISO() : null,
      subtasks: [],
    });
    const next = [newTask, ...tasks];
    setTasks(next); saveTodos(next);
    try {
      const { data } = await apiClient.post('/todos', { title, folderId, completed: false, status: 'todo', priority: 'none', dueDate: newTask.dueDate });
      const created  = normalizeTask(data?.data ?? data);
      setTasks(prev => { const n = prev.map(tk => tk.id === newTask.id ? created : tk); saveTodos(n); return n; });
    } catch {
      addPending({ type: 'save', payload: { isNew: true, form: { title, folderId, completed: false, status: 'todo', priority: 'none' }, tempId: newTask.id } });
    }
  }, [tasks, selectedFolder, addPending]);

  const handleSaveTask = useCallback(async (form) => {
    if (editingTask) {
      const merged    = { ...editingTask, ...form, updatedAt: new Date() };
      const next      = tasks.map(tk => tk.id === editingTask.id ? merged : tk);
      setTasks(next); saveTodos(next);
      try {
        await apiClient.patch(`/todos/${editingTask.id}`, form);
      } catch {
        addPending({ type: 'save', payload: { isNew: false, taskId: editingTask.id, form } });
      }
    } else {
      const folderId = ['today','starred'].includes(selectedFolder) ? 'inbox' : (form.folderId || selectedFolder);
      const newTask  = normalizeTask({ id: `tmp_${Date.now()}`, ...form, folderId, completed: false, subtasks: [] });
      const next     = [newTask, ...tasks];
      setTasks(next); saveTodos(next);
      try {
        const { data } = await apiClient.post('/todos', { ...form, folderId });
        const created  = normalizeTask(data?.data ?? data);
        setTasks(prev => { const n = prev.map(tk => tk.id === newTask.id ? created : tk); saveTodos(n); return n; });
      } catch {
        addPending({ type: 'save', payload: { isNew: true, form: { ...form, folderId }, tempId: newTask.id } });
      }
    }
    setShowForm(false);
    setEditingTask(null);
  }, [editingTask, tasks, selectedFolder, addPending]);

  const handleToggle = useCallback(async (taskId) => {
    const task = tasks.find(tk => tk.id === taskId);
    if (!task) return;
    const merged    = { ...task, completed: !task.completed, status: !task.completed ? 'completed' : 'todo' };
    const next      = tasks.map(tk => tk.id === taskId ? merged : tk);
    setTasks(next); saveTodos(next);
    try {
      await apiClient.patch(`/todos/${taskId}`, { completed: merged.completed, status: merged.status });
    } catch {
      addPending({ type: 'toggle', payload: { taskId, body: { completed: merged.completed, status: merged.status } } });
    }
  }, [tasks, addPending]);

  const handleToggleStar = useCallback(async (taskId) => {
    const task = tasks.find(tk => tk.id === taskId);
    if (!task) return;
    const merged    = { ...task, isStarred: !task.isStarred };
    const next      = tasks.map(tk => tk.id === taskId ? merged : tk);
    setTasks(next); saveTodos(next);
    try {
      await apiClient.patch(`/todos/${taskId}`, { isStarred: merged.isStarred });
    } catch {
      addPending({ type: 'toggle', payload: { taskId, body: { isStarred: merged.isStarred } } });
    }
  }, [tasks, addPending]);

  const handleDelete = useCallback(async (taskId) => {
    const next = tasks.filter(tk => tk.id !== taskId);
    setTasks(next); saveTodos(next);
    try {
      await apiClient.delete(`/todos/${taskId}`);
    } catch {
      addPending({ type: 'delete', payload: { taskId } });
    }
  }, [tasks, addPending]);

  const handleToggleSubtask = useCallback(async (taskId, subtaskId) => {
    const task = tasks.find(tk => tk.id === taskId);
    if (!task) return;
    const merged    = { ...task, subtasks: task.subtasks.map(st => st.id === subtaskId ? { ...st, completed: !st.completed } : st) };
    const next = tasks.map(tk => tk.id === taskId ? merged : tk);
    setTasks(next); saveTodos(next);
    try {
      await apiClient.post(`/tasks/${taskId}/subtasks/${subtaskId}/toggle`);
    } catch {
      // Keep optimistic local state when offline
    }
  }, [tasks]);

  const handleAddFolder = async () => {
    if (!newFolderName.trim()) return;
    const newFolder = { id: `folder_${Date.now()}`, name: newFolderName.trim(), color: COLORS.primary[600] };
    const next      = [...customFolders, newFolder];
    setCustomFolders(next); saveFolders(next);
    setNewFolderName(''); setShowAddFolder(false);
    try {
      const { data } = await apiClient.post('/todo-folders', { name: newFolder.name });
      const created  = data?.data ?? data;
      setCustomFolders(prev => { const n = prev.map(f => f.id === newFolder.id ? { ...created } : f); saveFolders(n); return n; });
    } catch {}
  };

  const handleDeleteFolder = useCallback(async (folderId) => {
    const prevFolders = [...customFolders];
    const prevTasks = [...tasks];
    const nextFolders = customFolders.filter(f => f.id !== folderId);
    const nextTasks = tasks.map(tk => (tk.folderId === folderId ? { ...tk, folderId: 'inbox' } : tk));
    setCustomFolders(nextFolders);
    saveFolders(nextFolders);
    setTasks(nextTasks);
    saveTodos(nextTasks);
    if (selectedFolder === folderId) setSelectedFolder('inbox');
    try {
      await apiClient.delete(`/todo-folders/${folderId}`);
    } catch {
      setCustomFolders(prevFolders);
      saveFolders(prevFolders);
      setTasks(prevTasks);
      saveTodos(prevTasks);
    }
  }, [customFolders, tasks, selectedFolder]);

  const handleAddSubtask = useCallback(async (taskId, title) => {
    const task = tasks.find(tk => tk.id === taskId);
    if (!task) return;
    const temp = { id: `st_${Date.now()}`, title, completed: false, orderIndex: (task.subtasks?.length || 0) };
    const optimistic = { ...task, subtasks: [...(task.subtasks || []), temp] };
    setTasks(prev => {
      const next = prev.map(tk => (tk.id === taskId ? optimistic : tk));
      saveTodos(next);
      return next;
    });
    setEditingTask(optimistic);
    try {
      const { data } = await apiClient.post(`/tasks/${taskId}/subtasks`, { title });
      const created = data?.data ?? data;
      const serverSt = {
        id: created?.id || temp.id,
        title: created?.title || title,
        completed: !!created?.completed,
        orderIndex: created?.orderIndex ?? temp.orderIndex,
      };
      setTasks(prev => {
        const next = prev.map(tk => {
          if (tk.id !== taskId) return tk;
          const withoutTemp = (tk.subtasks || []).filter(st => st.id !== temp.id);
          return { ...tk, subtasks: [...withoutTemp, serverSt] };
        });
        saveTodos(next);
        const updated = next.find(tk => tk.id === taskId);
        if (updated) setEditingTask(updated);
        return next;
      });
    } catch {
      setTasks(prev => {
        const next = prev.map(tk => (tk.id === taskId ? task : tk));
        saveTodos(next);
        return next;
      });
      setEditingTask(task);
    }
  }, [tasks]);

  const handleDeleteSubtask = useCallback(async (taskId, subtaskId) => {
    const task = tasks.find(tk => tk.id === taskId);
    if (!task) return;
    const prev = task;
    const merged = { ...task, subtasks: (task.subtasks || []).filter(st => st.id !== subtaskId) };
    setTasks(p => {
      const next = p.map(tk => (tk.id === taskId ? merged : tk));
      saveTodos(next);
      return next;
    });
    setEditingTask(merged);
    try {
      await apiClient.delete(`/tasks/${taskId}/subtasks/${subtaskId}`);
    } catch {
      setTasks(p => {
        const next = p.map(tk => (tk.id === taskId ? prev : tk));
        saveTodos(next);
        return next;
      });
      setEditingTask(prev);
    }
  }, [tasks]);

  const isPendingTask = useCallback((taskId) => {
    return pendingChanges.some(c => c.payload?.taskId === taskId);
  }, [pendingChanges]);

  if (loading) return <TodoSkeleton isRTL={isRTL} />;

  const fontBold = getFont('bold', isRTL);
  const fontMed  = getFont('medium', isRTL);

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <TodoHeader
        folders={allFolders}
        allTasks={tasks}
        selectedFolder={selectedFolder}
        onSelectFolder={setSelectedFolder}
        onAdd={() => { setEditingTask(null); setShowForm(true); }}
        onAddFolder={() => setShowAddFolder(true)}
        onDeleteFolder={handleDeleteFolder}
        t={t} isRTL={isRTL}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        decelerationRate={0.92}
        scrollEventThrottle={16}
        overScrollMode="never"
        bounces={Platform.OS === 'ios'}
        contentContainerStyle={{ paddingBottom: insets.bottom + SPACING[8] }}>

        <PendingBanner count={pendingChanges.length} isRTL={isRTL} t={t} />
        <QuickAdd onAdd={handleQuickAdd} t={t} isRTL={isRTL} />

        <View style={{ marginHorizontal: SPACING[4], overflow: 'hidden', ...neuRaisedStyle(NEU_BG, 1.1, RADIUS['2xl']) }}>
          {filteredTasks.length === 0 ? (
            <Reanimated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', paddingVertical: SPACING[10] }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: `${COLORS.primary[500]}0A`, alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 1, borderColor: `${COLORS.primary[500]}14` }}>
                <CheckSquare size={28} color={COLORS.primary[300]} strokeWidth={1.5} />
              </View>
              <Text style={{ fontSize: 15, fontFamily: fontBold, color: '#334155', marginBottom: 5 }}>{t('todo.noTasks')}</Text>
              <Text style={{ fontSize: 12, fontFamily: fontMed, color: '#94a3b8' }}>{t('todo.addTaskPlaceholder')}</Text>
            </Reanimated.View>
          ) : (
            filteredTasks.map((task, idx) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={handleToggle}
                onToggleStar={handleToggleStar}
                onEdit={tk => { setEditingTask(tk); setShowForm(true); }}
                onDelete={handleDelete}
                onToggleSubtask={handleToggleSubtask}
                isRTL={isRTL}
                index={idx}
                isPending={isPendingTask(task.id)}
                t={t}
              />
            ))
          )}
        </View>
      </ScrollView>

      {/* Task form sheet */}
      <BottomSheet
        visible={showForm}
        onClose={() => { setShowForm(false); setEditingTask(null); }}
        title={editingTask ? t('todo.editTask') : t('todo.addTask')}
        insets={insets}
        isRTL={isRTL}>
        <TaskForm
          task={editingTask}
          onSave={handleSaveTask}
          onClose={() => { setShowForm(false); setEditingTask(null); }}
          folders={allFolders}
          onAddSubtask={handleAddSubtask}
          onDeleteSubtask={handleDeleteSubtask}
          t={t} isRTL={isRTL}
        />
      </BottomSheet>

      {/* Add folder sheet */}
      <BottomSheet
        visible={showAddFolder}
        onClose={() => { setShowAddFolder(false); setNewFolderName(''); }}
        title={t('todo.addFolder')}
        insets={insets}
        isRTL={isRTL}>
        <View style={{ padding: SPACING[5], gap: SPACING[3] }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <FolderPlus size={11} color={COLORS.primary[400]} strokeWidth={2.5} />
            <Text style={{ fontSize: 9, fontFamily: fontBold, color: COLORS.primary[400], textTransform: 'uppercase', letterSpacing: 1.2 }}>
              {t('todo.folderName')}
            </Text>
          </View>
          <TextInput
            style={{ backgroundColor: '#f8fafc', borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: RADIUS.lg, paddingHorizontal: SPACING[3], paddingVertical: SPACING[3], fontSize: 15, fontFamily: fontMed, color: '#1e293b', minHeight: 48, textAlign: isRTL ? 'right' : 'left' }}
            value={newFolderName}
            onChangeText={setNewFolderName}
            placeholder={t('todo.folderNamePlaceholder')}
            placeholderTextColor="#cbd5e1"
            autoFocus
            onSubmitEditing={handleAddFolder}
          />
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[3], marginTop: SPACING[3] }}>
            <TouchableOpacity
              style={{ flex: 1, height: 50, borderRadius: RADIUS.lg, backgroundColor: '#f8fafc', borderWidth: 1.5, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' }}
              onPress={() => { setShowAddFolder(false); setNewFolderName(''); }}>
              <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#64748b' }}>{t('todo.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flex: 2, borderRadius: RADIUS.lg, overflow: 'hidden' }}
              onPress={handleAddFolder}
              disabled={!newFolderName.trim()}>
              <LinearGradient
                colors={[COLORS.primary[600], COLORS.secondary[500]]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={{ height: 50, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
                <Check size={14} color="#fff" strokeWidth={3} />
                <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#fff' }}>{t('todo.add')}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
          <View style={{ height: SPACING[4] }} />
        </View>
      </BottomSheet>
    </View>
  );
}