import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { LessonSheet } from '../tutoring/LessonSheet';
import { profileApi, type Leaderboard, type StudentProfile } from './profileApi';
import { StudentAvatar } from './ProfileCards';
import { RankEmblem } from './RankEmblem';
import { RankGuide } from './RankGuide';

const PAGE_SIZE = 5;

type Props = {
  owner?: string;
  profile?: StudentProfile;
  surface?: 'home' | 'games';
  onOpenGuide?: () => void;
};

export function WebLeaderboard({ owner, profile, surface, onOpenGuide }: Props) {
  const [classroom, setClassroom] = useState<string>();
  const [requestedPage, setRequestedPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [settled, setSettled] = useState<{ key: string; failed: boolean }>();
  const [selectClass, setSelectClass] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [loaded, setLoaded] = useState<{ scope: string; result: Leaderboard }>();
  const focused = useIsFocused();
  const pageRequest = useRef<AbortController | null>(null);
  const pageChanging = useRef(false);
  const classrooms = profile?.classrooms ?? [];
  const activeClass = classrooms.find(room => room.id === classroom);
  const classId = activeClass?.id;
  const scope = JSON.stringify([owner, profile?.privacyRevision, classId]);
  const pageToLoad = classroom && !activeClass ? 1 : requestedPage;
  const requestKey = JSON.stringify([scope, pageToLoad, retry]);
  const pending = !!owner && focused && settled?.key !== requestKey;
  const failed = settled?.key === requestKey && settled.failed;

  useFocusEffect(useCallback(() => () => {
    setLoaded(undefined);
    setSettled(undefined);
  }, []));

  useEffect(() => {
    if (!owner || !focused) return;
    const request = new AbortController();
    pageRequest.current = request;
    pageChanging.current = true;
    void profileApi.leaderboard(classId, request.signal, classId ? undefined : true, pageToLoad, PAGE_SIZE)
      .then(result => {
        if (request.signal.aborted) return;
        if (!classId && result.gradeLevel != null) throw new Error('Unexpected leaderboard scope');
        setLoaded({ scope, result });
        setSettled({ key: requestKey, failed: false });
      })
      .catch(() => { if (!request.signal.aborted) setSettled({ key: requestKey, failed: true }); })
      .finally(() => {
        if (pageRequest.current !== request) return;
        pageRequest.current = null;
        pageChanging.current = false;
      });
    return () => {
      request.abort();
      if (pageRequest.current === request) {
        pageRequest.current = null;
        pageChanging.current = false;
      }
    };
  }, [owner, focused, classId, pageToLoad, scope, requestKey]);

  const data = loaded?.scope === scope ? loaded.result : undefined;
  const entries = data?.entries.filter(entry => entry.stars > 0 && (profile?.leaderboardVisible !== false || !entry.self)).slice(0, PAGE_SIZE) ?? [];
  const page = data?.page ?? 1;
  const total = data?.totalPages ?? 1;
  const own = profile?.leaderboardVisible !== false ? data?.ownPosition : undefined;
  const ownPage = own ? Math.ceil(own / PAGE_SIZE) : page;
  const firstPlace = entries[0]?.position;
  const lastPlace = entries.at(-1)?.position;
  const placeRange = firstPlace === undefined ? ''
    : firstPlace === lastPlace ? `Hạng ${firstPlace}` : `Hạng ${firstPlace}–${lastPlace}`;
  const move = (target: number) => {
    if (pageChanging.current || target < 1 || target > total || target === page) return;
    pageChanging.current = true;
    if (classroom && !classId) setClassroom(undefined);
    setRequestedPage(target);
    if (target === requestedPage) setRetry(value => value + 1);
  };
  const changeScope = (id?: string) => {
    setSelectClass(false);
    if (id === classroom) return;
    setClassroom(id);
    setRequestedPage(1);
  };
  const chooseClass = () => {
    if (classrooms.length === 1) changeScope(classrooms[0].id);
    else setSelectClass(true);
  };
  const renderArrow = (direction: 'back' | 'forward', disabled: boolean, target: number) => <Pressable
    accessibilityRole="button" accessibilityLabel={direction === 'back' ? 'Trang xếp hạng trước' : 'Trang xếp hạng sau'}
    accessibilityState={{ disabled }} disabled={disabled} onPress={() => move(target)}
    style={({ pressed }) => [styles.arrow, disabled && styles.disabled, pressed && styles.pressed]}>
    <Ionicons name={direction === 'back' ? 'chevron-back' : 'chevron-forward'} size={17}
      color={disabled ? STUDENT_WEB.muted : COLORS.primaryDark} accessible={false} />
  </Pressable>;

  return <>
    <View testID="student-leaderboard" {...(surface === 'games' && { dataSet: { gameLeaderboard: 'true' } })} style={styles.panel}>
      <LinearGradient colors={['#643BD3', '#814CEB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: .5 }} style={styles.header}>
        <Ionicons name="trophy-outline" size={22} color="#FFE888" accessible={false} />
        <Text accessibilityRole="header" style={styles.title}>Bảng xếp hạng</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem các bậc xếp hạng"
          onPress={onOpenGuide ?? (() => setShowGuide(true))} style={styles.help}>
          <Ionicons name="help-circle-outline" size={20} color="#FFFFFF" accessible={false} />
        </Pressable>
      </LinearGradient>
      <View style={styles.scopes}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: !activeClass }} onPress={() => changeScope()}
          style={[styles.scope, !activeClass && styles.scopeSelected]}>
          <Text style={styles.scopeText}>Tất cả khối</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={activeClass?.name ?? 'Lớp của em'}
          accessibilityState={{ selected: !!activeClass, disabled: classrooms.length === 0 }}
          disabled={classrooms.length === 0} onPress={chooseClass} style={[styles.scope, activeClass && styles.scopeSelected, !classrooms.length && styles.disabled]}>
          <Text numberOfLines={1} style={styles.scopeText}>{activeClass?.name ?? 'Lớp của em'}</Text>
          {classrooms.length > 1 && <Ionicons name="chevron-down" size={13} color={COLORS.primaryDark} accessible={false} />}
        </Pressable>
      </View>
      <View style={styles.positionLine}>
        <Text accessibilityLiveRegion="polite" style={styles.positionText}>
          {own ? `Vị trí của em · #${own}` : profile?.leaderboardVisible === false
            ? 'Em chưa tham gia bảng xếp hạng' : data ? 'Có từ 1 sao để vào bảng xếp hạng' : ''}
        </Text>
        {own && ownPage !== page ? <Pressable accessibilityRole="button" accessibilityLabel="Xem vị trí của em" disabled={pending}
          onPress={() => move(ownPage)} style={styles.help}><Text style={styles.positionText}>Xem</Text></Pressable> : null}
      </View>
      <View role="list" accessibilityLabel="Danh sách bảng xếp hạng" tabIndex={surface === 'games' ? 0 : undefined} aria-busy={pending}
        testID={surface === 'games' ? 'game-leaderboard-rows' : 'leaderboard-rows'}
        style={data && total === 1 ? undefined : styles.rows}>
        {failed && !data ? <RecoveryNotice title="Chưa mở được bảng xếp hạng" message="Em thử tải lại bảng xếp hạng nhé."
          actions={[{ label: 'Thử lại', accessibilityLabel: 'Tải lại bảng xếp hạng', onPress: () => setRetry(value => value + 1) }]} />
          : data ? entries.length ? entries.map(entry => <View key={entry.position} role="listitem"
            testID={surface === 'home' ? 'home-leaderboard-entry' : 'leaderboard-entry'}
            style={[styles.row, entry.position === 1 && styles.topRow]}>
            <Text accessibilityLabel={`Vị trí ${entry.position}`} style={styles.place}>#{entry.position}</Text>
            <StudentAvatar id={entry.avatar} size={32} photo={entry.avatarPhoto} />
            <View style={styles.identity}>
              <Text numberOfLines={1} style={styles.alias}>{entry.alias?.trim() || 'Bạn chăm học'}</Text>
              <View style={styles.rank}><RankEmblem name={entry.rank.name} size={16} />
                <Text numberOfLines={1} style={styles.detail}>{entry.rank.name}</Text></View>
            </View>
            <Text style={styles.stars}>{entry.stars.toLocaleString('vi-VN')} sao</Text>
          </View>) : <Text style={styles.empty}>Chưa có bạn nào đạt 1 sao.</Text>
          : <ActivityIndicator style={styles.loading} color={COLORS.primary} accessibilityLabel="Đang tải bảng xếp hạng" />}
      </View>
      <View testID="leaderboard-pagination" style={styles.footer}>
        {data && <>
          {failed ? <Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}>
            <Text style={styles.positionText}>Thử tải lại</Text>
          </Pressable> : <Text style={styles.detail}>{placeRange}</Text>}
          <View style={styles.controls}>
            {renderArrow('back', pending || page <= 1, page - 1)}
            <Text accessibilityLiveRegion="polite" style={styles.page}>Trang {page}/{total}</Text>
            {renderArrow('forward', pending || page >= total, page + 1)}
          </View>
        </>}
      </View>
    </View>
    {selectClass && <LessonSheet title="Chọn lớp đang học" compact onClose={() => setSelectClass(false)}>
      {classrooms.map(room => <Pressable key={room.id} accessibilityRole="button"
        accessibilityState={{ selected: room.id === activeClass?.id }} onPress={() => changeScope(room.id)}
        style={[styles.scope, room.id === activeClass?.id && styles.scopeSelected]}>
        <Text style={styles.scopeText}>{room.name}</Text>
      </Pressable>)}
    </LessonSheet>}
    {showGuide && <RankGuide profile={profile} onClose={() => setShowGuide(false)} />}
  </>;
}

const styles = StyleSheet.create({
  panel: { minWidth: 0, width: '100%', borderRadius: STUDENT_WEB.radius, borderWidth: 1, borderColor: STUDENT_WEB.border, backgroundColor: '#FFF', overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 6 },
  title: { flex: 1, fontFamily: FONTS.extraBold, fontSize: 17, color: '#FFF' },
  help: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  scopes: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 4 },
  scope: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, flexShrink: 1, minHeight: 44,
    paddingHorizontal: 10, borderWidth: 1, borderColor: STUDENT_WEB.border, borderRadius: 12 },
  scopeSelected: { backgroundColor: COLORS.primaryLight, borderColor: '#BAA7F0' },
  scopeText: { flexShrink: 1, color: COLORS.primaryDark, fontFamily: FONTS.bold, fontSize: 13 },
  positionLine: { height: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  positionText: { fontFamily: FONTS.bold, color: COLORS.primaryDark, fontSize: 13 },
  rows: { minHeight: PAGE_SIZE * 44 },
  row: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: STUDENT_WEB.border },
  topRow: { backgroundColor: '#FFF4D9' },
  place: { minWidth: 28, fontFamily: FONTS.extraBold, color: COLORS.primaryDark, fontSize: 13 },
  identity: { flex: 1, minWidth: 0 },
  alias: { fontFamily: FONTS.bold, color: STUDENT_WEB.ink, fontSize: 14, lineHeight: 19 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detail: { flexShrink: 1, color: STUDENT_WEB.muted, fontFamily: FONTS.regular, fontSize: 12 },
  stars: { color: COLORS.textSecondary, fontFamily: FONTS.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  empty: { padding: 14, color: COLORS.textSecondary, fontFamily: FONTS.regular },
  loading: { marginTop: 20 },
  footer: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, gap: 6 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  page: { minWidth: 57, textAlign: 'center', color: COLORS.textSecondary, fontFamily: FONTS.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: STUDENT_WEB.border, borderRadius: 10 },
  disabled: { backgroundColor: '#F7F3FC' },
  pressed: { backgroundColor: COLORS.primaryLight },
});
