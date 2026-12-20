import React, { useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';

function keepDialogFocus(event: any, onExit?: () => void) {
  const key = event.nativeEvent?.key;
  if (key === 'Escape') {
    onExit?.();
    return;
  }
  if (key !== 'Tab') return;
  const dialog = event.currentTarget.querySelector('[role="dialog"]');
  const controls = dialog?.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), [role="button"]:not([aria-disabled="true"])',
  );
  if (!controls?.length) return;
  const first = controls[0] as HTMLElement;
  const last = controls[controls.length - 1] as HTMLElement;
  if (event.nativeEvent.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.nativeEvent.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function ParentPinModal({ children, title, label = title, onExit, busy = false, embedded = false }: {
  children: React.ReactNode;
  title: string;
  label?: string;
  onExit: () => void;
  busy?: boolean;
  embedded?: boolean;
}) {
  const web = Platform.OS === 'web';
  const dialogRef = useRef<React.ComponentRef<typeof View>>(null);
  const returnFocus = useRef<HTMLElement | null>(
    web && typeof document !== 'undefined' ? document.activeElement as HTMLElement | null : null,
  );
  const close = () => { if (!busy) onExit(); };
  useEffect(() => {
    if (!web || typeof document === 'undefined') return;
    const previous = returnFocus.current;
    const frame = requestAnimationFrame(() => {
      const dialog = dialogRef.current as unknown as HTMLElement | null;
      if (!dialog?.contains(document.activeElement)) dialog?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      requestAnimationFrame(() => {
        if (previous?.isConnected && document.activeElement === document.body) previous.focus({ preventScroll: true });
      });
    };
  }, [web]);

  const card = (
    <View ref={dialogRef} tabIndex={web ? -1 : undefined} accessibilityRole={web ? 'dialog' : undefined} accessibilityViewIsModal
      accessibilityLabel={label} aria-modal aria-busy={busy} style={[styles.surface, styles.pinDialog]}>
      <View style={styles.pinDialogHeader}>
        <View style={styles.headerIcon}>
          <Ionicons name="shield-checkmark-outline" size={22} color={COLORS.primaryDark} accessible={false} aria-hidden />
        </View>
        <Text accessibilityRole="header" aria-level={2} style={[styles.heading, styles.headerCopy]}>{title}</Text>
      </View>
      {children}
    </View>
  );
  if (web) {
    const content = (
      <View style={styles.pinScrim} testID="parent-pin-scrim"
        onKeyDown={embedded ? (event: any) => keepDialogFocus(event, close) : undefined}>
        {card}
      </View>
    );
    return embedded ? content : <Modal transparent visible onRequestClose={close}>{content}</Modal>;
  }
  const content = (
    <KeyboardAvoidingView style={styles.nativePinKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.nativePinScrim}>
        {card}
      </ScrollView>
    </KeyboardAvoidingView>
  );
  return embedded ? content : <Modal transparent visible onRequestClose={close}>{content}</Modal>;
}

const styles = StyleSheet.create({
  surface: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: STUDENT_WEB.border, gap: 16 },
  pinScrim: {
    position: 'fixed', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1100,
    alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(27, 19, 56, .48)',
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(5px)' } as object) : {}),
  } as any,
  nativePinKeyboard: { flex: 1, backgroundColor: 'rgba(27, 19, 56, .48)' },
  nativePinScrim: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  pinDialog: {
    width: '100%', maxWidth: 480,
    ...(Platform.OS === 'web' ? { maxHeight: 'calc(100vh - 40px)', overflow: 'auto' } : {}),
    padding: 20, borderRadius: 26,
    boxShadow: Platform.OS === 'web' ? '0 24px 70px rgba(27, 19, 56, .24)' : undefined,
  } as any,
  pinDialogHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headerIcon: {
    width: 48, height: 48, borderRadius: 15, backgroundColor: STUDENT_WEB.soft,
    borderWidth: 1, borderColor: STUDENT_WEB.border, alignItems: 'center', justifyContent: 'center',
  },
  heading: { fontFamily: FONTS.extraBold, fontSize: 21, color: STUDENT_WEB.ink },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
});
