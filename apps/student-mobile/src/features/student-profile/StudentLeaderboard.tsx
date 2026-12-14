import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '../../components/ui/AppButton';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { isDesktopStudentWeb, useIsCompactStudentWeb } from '../../components/ui/useIsCompactStudentWeb';
import { COLORS, FONTS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { profileStyles as s, StudentAvatar, ownLeaderboardEntry, webLeaderboardIdentity } from './ProfileCards';
import { profileApi, type Leaderboard, type LeaderboardEntry, type StudentProfile } from './profileApi';
import { RankEmblem } from './RankEmblem';
import { RankGuide } from './RankGuide';
import { WebLeaderboard } from './WebLeaderboard';

const WEB_PAGE_SIZE = 5;
const NATIVE_PAGE_SIZE = 10;
const placeColors = ['#8B4E06', '#465779', '#91451E'];

type Props = {
  owner?: string;
  profile?: StudentProfile;
  surface?: 'home' | 'games';
  onOpenGuide?: () => void;
};

export function StudentLeaderboard(props: Props) {
  const { width } = useWindowDimensions();
  const compact = !isDesktopStudentWeb(width);
  return Platform.OS === 'web'
    ? <WebLeaderboard key={compact ? 'compact' : 'desktop'} {...props} compact={compact} />
    : <CompactLeaderboard {...props} />;
}

function CompactLeaderboard({ owner, profile: value, surface, onOpenGuide }: Props) {
  const web = Platform.OS === 'web';
  const compactWeb = useIsCompactStudentWeb();
  const dense = surface === 'games';
  const [retry, setRetry] = useState(0);
  const [boardPage, setBoardPage] = useState(1);
  const [guideOpen, setGuideOpen] = useState(false);
  const [board, setBoard] = useState<{ scope: string; data?: Leaderboard; error?: boolean }>();
  const focused = useIsFocused();
  const requestedWebPage = web ? boardPage : 1;
  const scope = JSON.stringify([owner, value?.privacyRevision, value?.publicAlias, value?.gradeLevel, value?.leaderboardVisible, retry]);
  useFocusEffect(useCallback(() => () => setBoard(undefined), []));
  useEffect(() => {
    if (!owner || !focused) return;
    const call = new AbortController();
    const loadBoard = web ? profileApi.leaderboard(undefined, call.signal, true, requestedWebPage, WEB_PAGE_SIZE, dense)
      : profileApi.leaderboard(undefined, call.signal);
    void loadBoard.then(data => {
      if (call.signal.aborted) return;
      setBoard({ scope, data });
      if (web && data.page != null && data.page !== requestedWebPage) setBoardPage(data.page);
    }).catch(() => {
      if (!call.signal.aborted) setBoard({ scope, error: true });
    });
    return () => call.abort();
  }, [owner, focused, web, requestedWebPage, scope, dense]);
  const current = board?.scope === scope ? board : undefined;
  const grade = current?.data?.gradeLevel ?? value?.gradeLevel;
  const rankingPrivate = web && value?.leaderboardVisible === false;
  const listedEntries = current?.data?.entries.filter(item => !rankingPrivate || !item.self) ?? [];
  const avatarSize = dense ? 32 : web && compactWeb ? 34 : 40;
  const totalPages = web ? current?.data?.totalPages ?? 1 : Math.max(1, Math.ceil(listedEntries.length / NATIVE_PAGE_SIZE));
  const page = current?.data?.page ?? Math.min(boardPage, totalPages);
  const ownPosition = rankingPrivate ? null : current?.data?.ownPosition;
  const pinned = ownLeaderboardEntry(current?.data, web && !rankingPrivate);
  const ownPage = ownPosition ? Math.ceil(ownPosition / WEB_PAGE_SIZE) : 0;
  const visibleEntries = listedEntries.slice(0, web ? WEB_PAGE_SIZE : page * NATIVE_PAGE_SIZE);
  const ownPositionElsewhere = ownPage > 0 && ownPage !== page;
  const pendingPage = web && page !== requestedWebPage && !current?.error;
  const hasPrevious = !pendingPage && page > 1;
  const hasNext = !pendingPage && page < totalPages;
  const showOwnPosition = () => setBoardPage(ownPage);
  const previousPage = () => setBoardPage(page - 1);
  const nextPage = () => setBoardPage(page + 1);
  const pagination = web && (dense ? visibleEntries.length > 0 : totalPages > 1) && <View style={[styles.boardPagination, dense && styles.densePagination]} testID="leaderboard-pagination">
    {dense ? <>
      <Text style={styles.denseRange}>Hạng {visibleEntries[0].position}–{visibleEntries[visibleEntries.length - 1].position}</Text>
      <View style={styles.densePager}>
        <Pressable accessibilityRole="button" accessibilityLabel="Trang xếp hạng trước" disabled={!hasPrevious}
          accessibilityState={{ disabled: !hasPrevious }} onPress={previousPage} style={[styles.densePageButton, !hasPrevious && styles.disabledPage]}>
          <Ionicons name="chevron-back" size={15} color={hasPrevious ? '#6945B1' : '#B4A9C2'} accessible={false} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.densePageNumber}>Trang {page}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Trang xếp hạng sau" disabled={!hasNext}
          accessibilityState={{ disabled: !hasNext }} onPress={nextPage} style={[styles.densePageButton, !hasNext && styles.disabledPage]}>
          <Ionicons name="chevron-forward" size={15} color={hasNext ? '#6945B1' : '#B4A9C2'} accessible={false} />
        </Pressable>
      </View>
    </> : <>
    <AppButton title="Trước" accessibilityLabel="Trang xếp hạng trước" variant="secondary" style={styles.pageButton}
      disabled={!hasPrevious} onPress={previousPage} />
    <Text accessibilityLiveRegion="polite" style={styles.pageNumber}>Trang {page}{!dense && `/${totalPages}`}</Text>
    <AppButton title="Sau" accessibilityLabel="Trang xếp hạng sau" variant="secondary" style={styles.pageButton}
      disabled={!hasNext} onPress={nextPage} />
    </>}
  </View>;
  const renderEntry = (item: LeaderboardEntry, index: number, isPinned = false) => {
    const identity = web ? webLeaderboardIdentity(item, value) : { name: item.alias?.trim() || 'Bạn chăm học', photo: undefined };
    return <View key={item.position} testID={isPinned ? 'leaderboard-own-entry' : 'leaderboard-entry'} role={web && dense && !isPinned ? 'listitem' : undefined}
    style={[styles.boardRow, web && styles.webBoardRow, (isPinned || (!web && item.self)) && styles.selfRow, dense && styles.denseBoardRow, dense && index === visibleEntries.length - 1 && styles.denseLastRow, dense && isPinned && styles.denseSelfRow]}>
              <View accessible={web} accessibilityLabel={`Vị trí ${item.position}`} style={[styles.positionBadge, web && styles.webPosition, dense && styles.densePosition, web && placeStyles[item.position - 1]]}>
                <Text style={[styles.position, web && styles.webPositionText, web && { color: placeColors[item.position - 1] ?? (dense ? '#8B809A' : COLORS.primaryDark) }, dense && styles.densePositionText]}>{dense ? String(item.position).padStart(item.position > 3 ? 2 : 1, '0') : `#${item.position}`}</Text>
              </View>
              <StudentAvatar id={item.avatar} size={avatarSize} photo={identity.photo} />
              <View style={[styles.grow, dense && styles.denseIdentity]}>
                <View style={styles.nameRow}><Text numberOfLines={dense ? 1 : undefined} style={[styles.alias, dense && styles.denseAlias]}>{identity.name}</Text>{(isPinned || (!web && item.self)) && <Text style={styles.selfBadge}>Em</Text>}</View>
                <View style={styles.rankRow}><RankEmblem name={item.rank.name} size={dense ? 13 : 22} /><Text style={[styles.rankName, dense && styles.denseRankName]}>{item.rank.name}</Text></View>
              </View>
              <View accessible={web} accessibilityLabel={`${item.stars} sao`} style={[styles.stars, web && styles.webStars, dense && styles.denseStars]}><Ionicons name="star" size={dense ? 12 : 14} color="#A56200" accessible={false} /><Text style={[styles.starCount, dense && styles.denseStarCount]}>{web ? item.stars.toLocaleString('vi-VN') : item.stars}</Text></View>
              {isPinned && ownPositionElsewhere && <Pressable accessibilityRole="button" accessibilityLabel="Xem vị trí của em"
                onPress={showOwnPosition} disabled={pendingPage} style={styles.ownPositionLink}>
                <Text style={styles.denseOwnLinkText}>Xem</Text>
              </Pressable>}
            </View>;
  };
  const rows = visibleEntries.map((entry, index) => renderEntry(entry, index));
  const leaderboard = <View testID="student-leaderboard" {...(web && dense ? { dataSet: { gameLeaderboard: 'true' } } : {})} style={[s.card, web && styles.webPanel, dense && styles.densePanel, dense && pinned && styles.denseWithPinned]}>
        <View style={styles.boardHeader}>
          {web && <View style={styles.boardIcon}><Ionicons name="trophy-outline" size={23} color="#895500" accessible={false} /></View>}
          <View style={styles.grow}><Text accessibilityRole="header" style={[s.heading, dense && styles.denseHeading]}>Bảng xếp hạng{!web && grade ? ` khối ${grade}` : ''}</Text>
            <Text style={[web ? styles.boardScope : s.body, dense && styles.denseScope]}>{web ? (dense ? 'Toàn trường · Sao trò chơi' : 'Tất cả khối · Theo tổng số sao') : 'Cùng các bạn chăm học mỗi ngày'}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Xem các bậc xếp hạng" onPress={() => onOpenGuide ? onOpenGuide() : setGuideOpen(true)} style={[styles.rankHelp, dense && styles.denseHelp]}>
            <Ionicons name="help-circle-outline" size={dense ? 20 : 25} color={dense ? '#857397' : COLORS.primaryDark} accessible={false} /></Pressable>
        </View>
        {current?.error || (web && current?.data?.gradeLevel != null) ? <RecoveryNotice title="Chưa mở được bảng xếp hạng" message="Em thử tải lại bảng xếp hạng nhé."
          actions={[{ label: 'Thử lại', accessibilityLabel: 'Tải lại bảng xếp hạng', icon: 'refresh-outline', onPress: () => setRetry(n => n + 1) }]} />
          : current?.data ? <>
            {!pinned && <View style={[styles.ownPosition, web && styles.webOwnPosition, dense && styles.denseOwnPosition]}><Ionicons name="podium-outline" size={dense ? 17 : 19} color={COLORS.primaryDark} accessible={false} />
              <Text accessibilityLiveRegion="polite" style={[styles.positionText, dense && styles.denseOwnText]}>{!rankingPrivate && current.data.ownPosition
                ? `Vị trí của em · #${current.data.ownPosition}` : rankingPrivate
                  ? 'Em chưa tham gia bảng xếp hạng' : web ? 'Em chưa có hạng trong bảng này' : 'Hoàn thành hoạt động để nhận sao nhé'}</Text>
              {dense && ownPositionElsewhere && <Pressable accessibilityRole="button" accessibilityLabel="Xem vị trí của em" onPress={showOwnPosition} disabled={pendingPage} style={styles.ownPositionLink}>
                <Text style={styles.denseOwnLinkText}>Xem</Text><Ionicons name="chevron-forward" size={13} color={COLORS.primaryDark} accessible={false} /></Pressable>}
            </View>}
            {listedEntries.length === 0 && <Text style={s.body}>{web ? 'Chưa có bạn nào được xếp hạng.' : grade ? 'Chưa có bạn nào được xếp hạng trong khối này.' : 'Em cập nhật khối lớp trong hồ sơ để mở bảng xếp hạng nhé.'}</Text>}
            {web && !pinned && !dense && ownPositionElsewhere && <AppButton title="Xem vị trí của em" variant="secondary" disabled={pendingPage} onPress={showOwnPosition} />}
            {!dense && pagination}
            {dense ? <ScrollView testID="game-leaderboard-rows" role={web ? 'list' : undefined} accessibilityLabel="Danh sách bảng xếp hạng" tabIndex={0}
              nestedScrollEnabled style={styles.denseRows} contentContainerStyle={styles.denseRowContent}>{rows}</ScrollView> : rows}
            {pinned && renderEntry(pinned, -1, true)}
            {dense && pagination}
            {!web && page < totalPages && <AppButton title="Xem thêm xếp hạng" variant="secondary"
              onPress={() => setBoardPage(page + 1)} />}
            {!web && page > 1 && <AppButton title="Thu gọn bảng xếp hạng" variant="ghost"
              onPress={() => setBoardPage(1)} />}
          </> : <ActivityIndicator accessibilityLabel="Đang tải bảng xếp hạng" />}
      </View>;
  return <>{leaderboard}{!onOpenGuide && guideOpen && <RankGuide profile={value} onClose={() => setGuideOpen(false)} />}</>;
}

const styles = StyleSheet.create({
  webPanel: { borderColor: STUDENT_WEB.border, borderRadius: STUDENT_WEB.radius, padding: 16, gap: 10 },
  boardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1, minWidth: 0, gap: 4 },
  boardIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF1CB' },
  boardScope: { color: STUDENT_WEB.muted, fontFamily: FONTS.bold, fontSize: 12, lineHeight: 17 },
  rankHelp: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceSubdued },
  ownPosition: { minHeight: 48, borderRadius: 14, padding: 12, backgroundColor: COLORS.primaryLight, flexDirection: 'row', alignItems: 'center', gap: 8 },
  webOwnPosition: { backgroundColor: '#F1EAFF', borderColor: '#E5D9FC', borderWidth: 1, minHeight: 42, padding: 9 },
  positionText: { flex: 1, fontFamily: FONTS.bold, fontSize: 14, color: COLORS.primaryDark },
  boardPagination: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pageButton: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 6 },
  pageNumber: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primaryDark },
  boardRow: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: COLORS.background, borderWidth: 1, borderColor: 'transparent' },
  webBoardRow: { minHeight: 60, paddingVertical: 6, paddingHorizontal: 7, gap: 7, backgroundColor: '#FBF9FF', borderColor: '#ECE4F8' },
  positionBadge: { minWidth: 28, alignItems: 'center' },
  webPosition: { minWidth: 38, minHeight: 38, paddingHorizontal: 3, borderRadius: 10, justifyContent: 'center', backgroundColor: '#F0EAF9' },
  webPositionText: { textAlign: 'center' },
  selfRow: { borderColor: '#BCA8F6', backgroundColor: '#F2ECFF' },
  position: { minWidth: 28, fontFamily: FONTS.extraBold, fontSize: 16, color: COLORS.primaryDark },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  alias: { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 15, lineHeight: 22, color: COLORS.textPrimary },
  selfBadge: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.primaryDark, backgroundColor: '#E2D6FF', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rankName: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textSecondary },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  starCount: { fontFamily: FONTS.extraBold, fontSize: 15, color: '#8C5400' },
  webStars: { backgroundColor: '#FFF3D5', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 4 },
  goldPlace: { backgroundColor: '#FFF0C8' },
  silverPlace: { backgroundColor: '#E9EFFA' },
  bronzePlace: { backgroundColor: '#FBE7DA' },
  densePanel: { flex: 1, padding: 18, minWidth: 0, minHeight: 0, gap: 8, borderColor: '#E9E3F1', borderRadius: 24, backgroundColor: '#FFFFFF', boxShadow: '0 6px 22px #2D175407', overflow: 'hidden' },
  denseWithPinned: { gap: 6 },
  denseRows: { flex: 1, minHeight: 0 },
  denseRowContent: { flexGrow: 1 },
  denseBoardRow: { flexGrow: 1, minHeight: 44, paddingVertical: 4, paddingHorizontal: 0, gap: 10, borderRadius: 0, borderWidth: 0, borderBottomWidth: 1, borderBottomColor: '#F0ECF5', backgroundColor: 'transparent' },
  denseLastRow: { borderBottomWidth: 0 },
  denseSelfRow: { flexGrow: 0, backgroundColor: '#F2ECFF', borderRadius: 8 },
  densePosition: { width: 27, minWidth: 27, minHeight: 27, borderRadius: 9, backgroundColor: 'transparent' },
  densePositionText: { minWidth: 0, fontSize: 13 },
  denseIdentity: { gap: 0 },
  denseAlias: { fontFamily: FONTS.extraBold, fontSize: 13, lineHeight: 17 },
  denseRankName: { fontSize: 11, lineHeight: 15 },
  denseStars: { backgroundColor: 'transparent', padding: 0 },
  denseStarCount: { fontSize: 14, fontVariant: ['tabular-nums'] },
  denseOwnPosition: { minHeight: 42, paddingVertical: 0, paddingHorizontal: 11, borderRadius: 11, backgroundColor: '#F3EEFC', borderColor: '#E5DCF7' },
  denseOwnText: { fontSize: 12, lineHeight: 17 },
  ownPositionLink: { minHeight: 42, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  denseOwnLinkText: { fontFamily: FONTS.extraBold, fontSize: 11, color: COLORS.primaryDark },
  denseHeading: { fontFamily: FONTS.black, fontSize: 19, lineHeight: 24 },
  denseScope: { fontFamily: FONTS.regular, fontSize: 11, lineHeight: 15 },
  denseHelp: { width: 36, height: 44, borderRadius: 9, backgroundColor: 'transparent' },
  densePagination: { flexWrap: 'nowrap', gap: 4 },
  densePager: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  denseRange: { fontFamily: FONTS.regular, color: COLORS.textSecondary, fontSize: 11 },
  densePageNumber: { fontFamily: FONTS.regular, color: COLORS.textSecondary, fontSize: 11, minWidth: 47, textAlign: 'center' },
  densePageButton: { width: 32, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E9E2F2', borderRadius: 8, backgroundColor: '#FFFFFF' },
  disabledPage: { backgroundColor: '#FAF8FC' },
});
const placeStyles = [styles.goldPlace, styles.silverPlace, styles.bronzePlace];
