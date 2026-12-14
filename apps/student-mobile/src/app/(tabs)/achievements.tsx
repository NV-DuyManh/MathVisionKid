import React, { useContext, useState } from 'react';
import { useIsCompactStudentWeb } from '../../components/ui/useIsCompactStudentWeb';
import { useWebPageScrollReset } from '../../components/ui/useWebPageScrollReset';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../../context/AuthContext';
import { StudentPageHeader } from '../../components/ui/StudentPageHeader';
import { AppButton } from '../../components/ui/AppButton';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { ProfileRankCard, ProfileStats, profileStyles as s } from '../../features/student-profile/ProfileCards';
import { useStudentProfile } from '../../features/student-profile/useStudentProfile';
import { StudentLeaderboard } from '../../features/student-profile/StudentLeaderboard';
import { StarHistory } from '../../features/student-profile/StarHistory';
import { RankGuide } from '../../features/student-profile/RankGuide';
import { COLORS, FONTS, MATHVISION_COLORS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { PersonalMetrics, PersonalPageHeader } from '../../features/student-profile/PersonalWeb';
import { WEEKLY_ACTIVITY_GOAL } from '../../features/home/learningActivity';

export default function AchievementsScreen() {
  const auth = useContext(AuthContext);
  const owner = auth?.user?.id ?? auth?.user?.userId;
  return <Achievements key={owner ?? 'signed-out'} owner={owner} />;
}

function Achievements({ owner }: { owner?: string }) {
  const router = useRouter();
  const pageScroll = useWebPageScrollReset();
  const [width, setWidth] = useState(0);
  const web = Platform.OS === 'web';
  const compactWeb = useIsCompactStudentWeb();
  const desktopWeb = web && !compactWeb;
  const wide = desktopWeb && width >= 720;
  const profile = useStudentProfile(owner);
  const [guideOpen, setGuideOpen] = useState(false);
  const value = profile.value;
  const rankingPrivate = web && value?.leaderboardVisible === false;
  const leaderboard = <StudentLeaderboard key={owner} owner={owner} profile={value} onOpenGuide={() => setGuideOpen(true)} />;
  const tasks = value && <View style={[s.card, desktopWeb && styles.webPanel]}>
          <Text accessibilityRole="header" style={s.heading}>Nhiệm vụ của em</Text>
          <Text style={s.body}>Hôm nay · {Math.min(1, value.stats.today)}/1 hoạt động</Text>
          <Text style={s.body}>7 ngày qua · {Math.min(WEEKLY_ACTIVITY_GOAL, value.stats.week)}/{WEEKLY_ACTIVITY_GOAL} hoạt động</Text>
          <View style={s.row}>
            <AppButton title="Học một bài" onPress={() => router.push('/(tabs)/lessons')} />
            <AppButton title="Mở Quiz" variant="secondary" onPress={() => router.push('/quiz')} />
            <AppButton title="Chơi luyện toán" variant="secondary" onPress={() => router.push('/games/arithmetic-quest')} />
          </View>
        </View>;
  const history = value && <StarHistory recent={value.history} style={web ? styles.webPanel : undefined} />;
  const rank = value && <ProfileRankCard profile={value} compactWeb={compactWeb} />;
  const nameShared = value?.leaderboardShareAllGrades && value.leaderboardNameHidden === false;
  const photoShared = value?.leaderboardShareAllGrades && value.leaderboardPhotoVisible === true;
  const compactIdentity = compactWeb && value && <View style={styles.compactIdentity}>
    <View style={styles.identityHeading}>
      <Ionicons name={rankingPrivate ? 'eye-off-outline' : 'shield-checkmark-outline'} size={20} color={COLORS.primaryDark} accessible={false} />
      <Text accessibilityRole="header" style={styles.identityTitle}>{rankingPrivate ? 'Em đang ẩn khỏi bảng xếp hạng'
        : nameShared ? 'Em đang hiện tên' : 'Em đang dùng bí danh'}</Text>
    </View>
    <Text style={s.body}>{rankingPrivate ? 'Thành tích vẫn được lưu trong tài khoản của em.'
      : `Bạn bè nhìn thấy ${nameShared ? value.displayName : value.publicAlias?.trim() || 'bí danh của em'} và ${photoShared ? 'ảnh hồ sơ' : 'hình đại diện mặc định'}.`}</Text>
    <AppButton title="Đổi quyền riêng tư" variant="ghost" onPress={() => router.push({ pathname: '/account', params: { section: 'privacy' } })} />
  </View>;
  const metrics = web && value && <PersonalMetrics metrics={[
    { label: 'Bài đã hoàn thành', amount: value.stats.lessons, icon: 'book-outline', tone: 'blue' },
    { label: 'Quiz giải đúng', amount: value.stats.quizzes, icon: 'checkmark-circle-outline', tone: 'green' },
    { label: 'Lượt chơi đạt yêu cầu', amount: value.stats.games, icon: 'game-controller-outline', tone: 'yellow' },
  ]} />;
  return <SafeAreaView style={[s.screen, desktopWeb && styles.webScreen, compactWeb && styles.compactWebScreen]} edges={['top']} onLayout={web ? event => setWidth(event.nativeEvent.layout.width) : undefined}>
    <ScrollView ref={pageScroll} testID="student-page-scroll" showsVerticalScrollIndicator={web}
      contentContainerStyle={[s.content, desktopWeb ? styles.webContent : styles.compactContent, wide && styles.wideContent]}>
      {desktopWeb ? <PersonalPageHeader title="Thành tích của em" backLabel="Về trang chủ" onBack={() => router.replace('/(tabs)')} />
        : <StudentPageHeader compact title="Thành tích" onBack={() => router.replace('/(tabs)')} onAvatar={() => router.push('/account')} />}
      {!web && <AppButton title="Lộ trình rank" variant="secondary" onPress={() => setGuideOpen(true)} />}
      {wide ? <View style={[styles.mainColumns, styles.wideColumns]}>
        <View style={[styles.mainColumn, styles.rankColumn]}>
          {rank}
          {metrics}

          {tasks}
        </View>
        <View style={[styles.mainColumn, styles.boardColumn]}>
          {leaderboard}
          {history}
        </View>
      </View> : desktopWeb ? <>
        {rank}
        {leaderboard}

        {metrics}
        {tasks}
        {history}
      </> : <>
        {compactWeb ? <>{rank}{leaderboard}{compactIdentity}</> : <View style={styles.mainColumns}>
          <View style={styles.mainColumn}>{rank}</View>
          <View style={styles.mainColumn}>{leaderboard}</View>
        </View>}
        {web ? metrics : value && <ProfileStats profile={value} />}
        {tasks}

        {history}
      </>}
      {!value && !profile.failed && <ActivityIndicator accessibilityLabel="Đang tải thành tích" />}
      {profile.failed && <RecoveryNotice dialog={!value && !guideOpen} title={value ? 'Chưa cập nhật được thành tích' : 'Chưa tải được thành tích'}
        message={value ? 'Em đang xem thành tích đã tải trước đó.' : 'Em kiểm tra kết nối rồi thử lại nhé.'}
        actions={[{ label: 'Thử lại', accessibilityLabel: 'Tải lại thành tích', icon: 'refresh-outline', onPress: profile.retry }]} />}
    </ScrollView>
    {guideOpen && <RankGuide profile={value} onClose={() => setGuideOpen(false)} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  compactIdentity: { padding: 16, gap: 8, borderRadius: 20, backgroundColor: '#F0E9FF', borderWidth: 1, borderColor: '#DED0FA' },
  identityHeading: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  identityTitle: { flex: 1, fontFamily: FONTS.bold, fontSize: 14, color: COLORS.primaryDark },
  webScreen: { backgroundColor: STUDENT_WEB.background },
  compactContent: { paddingTop: 12 },
  compactWebScreen: { backgroundColor: MATHVISION_COLORS.background },
  webContent: { maxWidth: '100%', paddingTop: 18, paddingHorizontal: STUDENT_WEB.pageGutter, gap: 12 },
  webPanel: { borderColor: STUDENT_WEB.border, borderRadius: STUDENT_WEB.radius, padding: 16, gap: 10 },
  wideContent: { paddingBottom: 38 },
  mainColumns: { gap: 16 }, wideColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  mainColumn: { gap: 16, minWidth: 0 }, rankColumn: { flex: 1.65 }, boardColumn: { flex: 1 },
});
