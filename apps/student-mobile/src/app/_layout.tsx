import { Stack } from 'expo-router';
import { AuthContext, AuthProvider } from '../context/AuthContext';
import { StatusBar } from 'expo-status-bar';
import { LogBox, Text, View } from 'react-native';
import { TaskProgress } from '../components/ui/TaskProgress';
import { RecoveryNotice } from '../components/ui/RecoveryNotice';
import { useContext, useEffect, useState } from 'react';
import { ENV } from '../config/env';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { prepareIllustrations } from '../components/ui/AppIllustration';
import { COLORS, FONTS } from '../constants/theme';
import { StudentDailyLimit } from '../features/student-profile/StudentDailyLimit';

SplashScreen.preventAutoHideAsync().catch(() => {});

LogBox.ignoreLogs(['Cannot connect to Expo CLI']);

export default function RootLayout() {
  const [artReady, setArtReady] = useState(false);
  const [artError, setArtError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [fontsLoaded, fontError] = useFonts({
    NunitoRegular: require('../../assets/fonts/Nunito-Regular.ttf'),
    NunitoMedium: require('../../assets/fonts/Nunito-Medium.ttf'),
    NunitoSemiBold: require('../../assets/fonts/Nunito-SemiBold.ttf'),
    NunitoBold: require('../../assets/fonts/Nunito-Bold.ttf'),
    NunitoExtraBold: require('../../assets/fonts/Nunito-ExtraBold.ttf'),
    NunitoBlack: require('../../assets/fonts/Nunito-Black.ttf'),
  });
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);
  useEffect(() => {
    let active = true;
    const timeout = setTimeout(() => { if (active) setArtError(true); }, 15000);
    prepareIllustrations().then(() => {
      if (active) { setArtReady(true); setArtError(false); }
    }).catch(() => { if (active) setArtError(true); }).finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); };
  }, [retry]);
  useEffect(() => {
    if (__DEV__) {
      const checkHealth = async () => {
        const baseUrl = ENV.API_BASE_URL.replace(/\/api\/v1\/?$/, '');
        const healthUrl = baseUrl + '/actuator/health';
        try {
          const res = await fetch(healthUrl, { method: 'GET' });
          if (!res.ok) {
            console.warn(`[HEALTH_CHECK] Backend health returned ${res.status}`);
          } else {
            console.log(`[HEALTH_CHECK] Backend is UP at ${baseUrl}`);
          }
        } catch (e: any) {
          console.warn(`[HEALTH_CHECK] Backend unreachable at ${baseUrl}:`, e.message);
        }
      };
      checkHealth();
    }
  }, []);

  if (!fontsLoaded && !fontError) return null;
  if (!artReady) return <View style={{ flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 }}>
    <Text style={{ fontFamily: FONTS.extraBold, fontSize: 28, color: COLORS.primaryDark }}>MathVisionKid</Text>
    {artError ? <View style={{ width: '100%', maxWidth: 360 }}><RecoveryNotice title="Chưa tải đủ hình" message="Em thử lại để mở bài học nhé." actions={[
      { label: 'Thử lại', accessibilityLabel: 'Tải lại hình', icon: 'refresh-outline', onPress: () => { setArtError(false); setRetry(value => value + 1); } },
    ]} /></View> : <View style={{ width: '100%', maxWidth: 360 }}><TaskProgress steps={['Chữ đã sẵn sàng', 'Tải hình minh họa', 'Mở ứng dụng']} activeStep={1} /></View>}
  </View>;

  return (
    <AuthProvider>
      <StatusBar style="dark" hidden={false} />
      <StudentDailyLimit><StudentNavigator /></StudentDailyLimit>
    </AuthProvider>
  );
}


function StudentNavigator() {
  const auth = useContext(AuthContext);
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="index" />
    <Stack.Screen name="portal" />
    <Stack.Screen name="welcome" />
    <Stack.Screen name="onboarding" />
    <Stack.Screen name="login" />
    <Stack.Screen name="privacy" />
    <Stack.Protected guard={auth?.isAuthenticated === true && auth.user?.role === 'STUDENT' && auth.user?.active === true}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="account" />
      <Stack.Screen name="assessments/index" />
      <Stack.Screen name="assessments/timed/[id]" />
      <Stack.Screen name="assessments/results/[id]" />
      <Stack.Screen name="parent-mode" />
      <Stack.Screen name="learning" />
      <Stack.Screen name="quiz" />
      <Stack.Screen name="recognition" />
      <Stack.Screen name="results" />
      <Stack.Screen name="camera" />
      <Stack.Screen name="crop" />
      <Stack.Screen name="gallery" />
      <Stack.Screen name="preview" />
      <Stack.Screen name="processing" />
      <Stack.Screen name="dev-demo" />
      <Stack.Screen name="games/index" options={{ orientation: 'portrait' }} />
      <Stack.Screen name="games/[gameId]" />
    </Stack.Protected>
  </Stack>;
}
