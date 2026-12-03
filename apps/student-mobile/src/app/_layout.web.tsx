import React, { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import Head from 'expo-router/head';
import { View } from 'react-native';
import { FontDisplay, useFonts } from 'expo-font';
import { AuthProvider } from '../context/AuthContext';
import { WebAlerts } from '../components/ui/WebAlerts.web';
import { StudentWebWorkspace } from '../components/ui/StudentWebWorkspace.web';
import { COLORS } from '../constants/theme';
import { observeLearningPerformance } from '../features/tutoring/webPerformance.web';
import { StudentDailyLimit } from '../features/student-profile/StudentDailyLimit';
import { STUDENT_WEB } from '../constants/studentWebDesign';

/* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves font assets to Expo module IDs. */
const webFonts = {
  NunitoRegular: { uri: require('../../assets/fonts/Nunito-Regular.woff2'), display: FontDisplay.SWAP },
  NunitoMedium: { uri: require('../../assets/fonts/Nunito-Medium.woff2'), display: FontDisplay.SWAP },
  NunitoSemiBold: { uri: require('../../assets/fonts/Nunito-SemiBold.woff2'), display: FontDisplay.SWAP },
  NunitoBold: { uri: require('../../assets/fonts/Nunito-Bold.woff2'), display: FontDisplay.SWAP },
  NunitoExtraBold: { uri: require('../../assets/fonts/Nunito-ExtraBold.woff2'), display: FontDisplay.SWAP },
  NunitoBlack: { uri: require('../../assets/fonts/Nunito-Black.woff2'), display: FontDisplay.SWAP },
};
/* eslint-enable @typescript-eslint/no-require-imports */

const scrollbarStyles = `
  @media (width < ${STUDENT_WEB.workspaceBreakpoint}px), (hover: none) and (pointer: coarse) {
    * { scrollbar-width: none; }
    *::-webkit-scrollbar { display: none; }
  }
`;

const desktopZoomStyles = `
  @media (min-width: 1100px) and (hover: hover) and (pointer: fine) {
    :root { --student-web-zoom: 1.07; zoom: var(--student-web-zoom); }
    /* Sakuga draws in viewport coordinates, which already include the page zoom. */
    canvas.sakuga-fx { zoom: calc(1 / var(--student-web-zoom)); }
  }
`;

export default function StudentWebLayout() {
  const pathname = usePathname().replace(/^\/(?:study|learn)(?=\/|$)/, '');
  const inGame = /^\/games\/[^/]+/.test(pathname);
  useEffect(observeLearningPerformance, []);
  useEffect(() => { if (typeof document !== 'undefined') document.documentElement.lang = 'vi'; }, []);
  useFonts(webFonts);
  return <View style={{ flex: 1, backgroundColor: COLORS.background }}>
    <Head><title>MathVisionKid — Cùng em học toán</title></Head>
    <style>{scrollbarStyles}</style>
    {/* Game cameras and hit testing share unzoomed viewport coordinates. */}
    {!inGame && <style>{desktopZoomStyles}</style>}
    <WebAlerts />
    <View style={{ flex: 1, width: '100%', minWidth: 0 }}>
      <AuthProvider>
        <StudentDailyLimit><StudentWebWorkspace><Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: STUDENT_WEB.background } }} /></StudentWebWorkspace></StudentDailyLimit>
      </AuthProvider>
    </View>
  </View>;
}
