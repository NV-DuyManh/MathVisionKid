import React, { useContext, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '../../components/ui/AppButton';
import { COLORS, FONTS, IS_STUDENT_WEB } from '../../constants/theme';
import { AuthContext } from '../../context/AuthContext';
import { LessonSheet } from '../tutoring/LessonSheet';

export function LogoutSheet({ onClose }: { onClose: () => void }) {
  const auth = useContext(AuthContext);
  const lock = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => {
    if (!lock.current) onClose();
  };

  const logout = async () => {
    if (!auth || lock.current) return;
    lock.current = true;
    setLeaving(true);
    setFailed(false);
    try {
      await auth.logout();
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setLeaving(false);
    }
  };

  if (IS_STUDENT_WEB && leaving) return null;

  const confirm = <AppButton title="Xác nhận đăng xuất" variant={IS_STUDENT_WEB ? 'secondary' : 'danger'}
    style={IS_STUDENT_WEB ? styles.webConfirm : undefined}
    textStyle={IS_STUDENT_WEB ? styles.webConfirmText : undefined}
    loading={leaving} loadingTitle="Đang đăng xuất…" onPress={() => { void logout(); }} />;
  const stay = <AppButton title="Ở lại" variant="secondary" style={IS_STUDENT_WEB ? styles.webStay : undefined}
    disabled={leaving} onPress={close} />;

  return <LessonSheet title="Đăng xuất" compact onClose={close}
    confirmationIcon={IS_STUDENT_WEB ? <Ionicons name="log-out-outline" size={22} color={COLORS.primaryDark} /> : undefined}>
    <Text style={styles.body}>Em có muốn đăng xuất khỏi tài khoản này?</Text>
    {failed && <Text accessibilityRole="alert" style={styles.error}>Chưa đăng xuất được. Em thử lại nhé.</Text>}
    {IS_STUDENT_WEB ? <View style={styles.webActions}>{stay}{confirm}</View> : <>{confirm}{stay}</>}
  </LessonSheet>;
}

const styles = StyleSheet.create({
  body: { fontFamily: FONTS.regular, fontSize: 15, lineHeight: 23, color: COLORS.textSecondary },
  error: { fontFamily: FONTS.semiBold, fontSize: 14, lineHeight: 21, color: COLORS.errorText },
  webActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  webStay: { minHeight: 46, paddingHorizontal: 16, paddingVertical: 10 },
  webConfirm: { minHeight: 46, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#FFF0F6', borderWidth: 1, borderColor: '#F3CBDD' },
  webConfirmText: { color: '#9A3152' },
});
