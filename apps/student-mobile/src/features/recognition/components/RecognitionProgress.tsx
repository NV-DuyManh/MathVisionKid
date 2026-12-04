import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SHADOWS } from '../../../constants/theme';
import { TaskProgress, TaskProgressProps } from '../../../components/ui/TaskProgress';

type Props = {
  title: string;
  description: string;
  imageUri?: string;
  imageLabel?: string;
  onCancel?: () => void;
  cancelLabel?: string;
  cancelHint?: string;
  desktop?: boolean;
  fillWidth?: boolean;
  inline?: boolean;
} & Partial<TaskProgressProps>;
const MASCOT = require('../../../../assets/illustrations/robot-mascot.png');

export function RecognitionProgress({ title, description, imageUri, imageLabel, onCancel, cancelLabel = 'Quay lại', cancelHint = 'Ảnh của em vẫn được giữ.', steps, activeStep, complete, percent, detail, timeoutSeconds, deadline, onTimeout, onComplete, desktop = false, fillWidth = false, inline = false }: Props) {
  const [motion] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(240);
  const [reduceMotion, setReduceMotion] = useState(true);
  const { height } = useWindowDimensions();
  const compact = height < 700;
  const staged = !!steps?.length;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    motion.setValue(0);
    if (reduceMotion || staged) return;
    const animation = Animated.loop(Animated.timing(motion, {
      toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web',
    }));
    animation.start();
    return () => animation.stop();
  }, [motion, reduceMotion, staged]);

  const details = <>
    <Text style={[styles.title, desktop && styles.desktopText]} accessibilityRole="header">{title}</Text>
    <Text style={[styles.description, desktop && styles.desktopText]}>{description}</Text>
    {staged ? <TaskProgress key={title} steps={steps!} activeStep={activeStep} complete={complete} percent={percent} detail={detail} timeoutSeconds={timeoutSeconds}
      deadline={deadline} onTimeout={onTimeout} onComplete={onComplete} /> : <View style={styles.track} onLayout={event => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="progressbar" accessibilityLabel={title} accessibilityState={{ busy: true }} aria-busy={true}
      {...(Platform.OS === 'web' ? { dataSet: { sakugaProgress: 'running' } } : {})}>
      <Animated.View style={[styles.bar, { width: width * 0.34,
        transform: [{ translateX: reduceMotion ? width * 0.33 : motion.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.34, width] }) }],
      }]}>
        <LinearGradient colors={['#B39AFF', '#7754F4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.barFill} />
      </Animated.View>
    </View>}
    {onCancel ? <>
      <Text style={styles.hint}>{cancelHint}</Text>
      <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel={cancelLabel}
        {...(Platform.OS === 'web' ? { dataSet: { sakugaAction: 'secondary' } } : {})}
        style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
        <Ionicons name="arrow-back" size={17} color={COLORS.primaryDark} accessible={false} />
        <Text style={styles.cancelText}>{cancelLabel}</Text>
      </Pressable>
    </> : null}
  </>;

  const content = <>
    <LinearGradient testID="recognition-progress-preview" colors={['#F2EEFF', '#E6DEFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.scene, compact && styles.sceneCompact, desktop && styles.desktopScene]}>
      <View style={styles.softCircle} />
      <View style={styles.littleCircle} />
      {imageUri ? <View style={[styles.paper, SHADOWS.small]}>
        <Image source={{ uri: imageUri }} style={styles.photo} resizeMode="contain" accessible={!!imageLabel} accessibilityLabel={imageLabel} />
      </View> : null}
      <Image source={MASCOT} style={[imageUri ? styles.mascot : styles.mascotAlone, compact && styles.mascotCompact]}
        resizeMode="contain" accessible={false} />
      <View style={styles.sparkle}><Ionicons name="sparkles" size={18} color="#E5A930" accessible={false} /></View>
    </LinearGradient>

    {desktop ? <View testID="recognition-progress-details" style={styles.desktopDetails}>{details}</View> : details}
  </>;

  if (inline) return <View style={[styles.content, desktop && styles.desktopContent, styles.inlineContent]}>{content}</View>;
  return <ScrollView style={[styles.scroll, desktop && styles.desktopScroll, fillWidth && styles.fillWidth]} contentContainerStyle={[styles.content, desktop && styles.desktopContent, fillWidth && styles.flushContent]} nestedScrollEnabled showsVerticalScrollIndicator={Platform.OS === 'web'}>
    {content}
  </ScrollView>;
}

const styles = StyleSheet.create({
  scroll: { width: '100%', maxWidth: 420, maxHeight: '100%', flexGrow: 0, flexShrink: 1, alignSelf: 'center' },
  content: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2 },
  fillWidth: { maxWidth: '100%' },
  flushContent: { paddingHorizontal: 0 },
  desktopScroll: { maxWidth: 1100 },
  desktopContent: { flexDirection: 'row', alignItems: 'stretch', gap: 18, padding: 8 },
  inlineContent: { alignItems: 'flex-start', padding: 0, paddingVertical: 0, paddingHorizontal: 0 },
  desktopDetails: { flex: 1, minWidth: 0, alignItems: 'stretch', justifyContent: 'center', borderRadius: 22, padding: 24, backgroundColor: COLORS.surface },
  desktopText: { textAlign: 'left', maxWidth: '100%' },
  scene: { width: '100%', height: 206, borderRadius: 28, overflow: 'hidden', marginBottom: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEE7FF' },
  sceneCompact: { height: 124, marginBottom: 16 },
  desktopScene: { flex: 1, width: undefined, minWidth: 0, height: undefined, minHeight: 300, marginBottom: 0 },
  softCircle: { position: 'absolute', width: 190, height: 190, right: -64, top: -72, borderRadius: 95, backgroundColor: '#DFD3FF' },
  littleCircle: { position: 'absolute', width: 56, height: 56, left: 14, bottom: -28, borderRadius: 28, backgroundColor: '#D9EEE0' },
  paper: { position: 'absolute', left: 18, top: 15, bottom: 15, width: '74%', borderRadius: 17, padding: 8, backgroundColor: '#FFFFFF', transform: [{ rotate: '-3deg' }] },
  photo: { width: '100%', height: '100%', borderRadius: 10 },
  mascot: { position: 'absolute', right: -2, bottom: -5, width: 130, height: 150 },
  mascotAlone: { width: 180, height: 180 },
  mascotCompact: { width: 100, height: 120 },
  sparkle: { position: 'absolute', right: 21, top: 17 },
  title: { fontFamily: FONTS.extraBold, fontSize: 23, lineHeight: 31, color: COLORS.textPrimary, textAlign: 'center', marginBottom: 9 },
  description: { fontFamily: FONTS.regular, fontSize: 15, lineHeight: 22, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 22, maxWidth: 330 },
  track: { width: '100%', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: '#E9E3FC' },
  bar: { height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: COLORS.primary },
  barFill: { flex: 1 },
  hint: { fontFamily: FONTS.medium, fontSize: 12, lineHeight: 18, color: COLORS.textMuted, marginTop: 14 },
  cancel: { minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, marginTop: 14, borderRadius: 24, backgroundColor: '#ECE5FF' },
  cancelText: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.primaryDark },
  pressed: { opacity: 0.65 },
});
