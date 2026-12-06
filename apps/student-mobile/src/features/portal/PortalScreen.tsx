import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { FONTS } from '../../constants/theme';
import { hasCompletedOnboarding } from '../onboarding/onboardingStorage';

const GRADE_PROBLEMS: Record<number, [number, number]> = {
  1: [38, 7],
  2: [47, 38],
  3: [245, 178],
  4: [3486, 2758],
  5: [12849, 9376],
};

const MARQUEE_ITEMS = [
  'MathVisionKids',
  'Nguyễn Văn Duy Mạnh',
  'Trần Viết Lộc',
  'Trần Hoài Nam',
  'Lê Minh Trường Khả',
  'Phan Quang Hiếu',
];

const FLOW_STEPS = ['Chụp ảnh', 'AI nhận diện', 'Gợi ý', 'Bé tự tìm kết quả'];

export default function PortalScreen() {
  const router = useRouter();
  const [selectedGrade, setSelectedGrade] = useState<number>(3);
  const [compareTab, setCompareTab] = useState<'p1' | 'p2'>('p2');
  const [animationStep, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [animationScanned, setScanned] = useState(false);
  const [highlightedColumn, setActiveK] = useState<number | null>(null);
  const [animationSolved, setSolved] = useState(false);
  const [earnedStars, setStarsCount] = useState(0);
  const [tipOpen, setTipOpen] = useState<boolean>(false);

  const [focused, setFocused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [openingLogin, setOpeningLogin] = useState(false);
  const loginRequest = useRef<symbol | null>(null);
  const step = reduceMotion ? 4 : animationStep;
  const scanned = reduceMotion || animationScanned;
  const activeK = reduceMotion ? null : highlightedColumn;
  const solved = reduceMotion || animationSolved;
  const starsCount = reduceMotion ? Math.max(1, earnedStars) : earnedStars;

  useFocusEffect(useCallback(() => {
    setFocused(true);
    setOpeningLogin(false);
    return () => {
      loginRequest.current = null;
      setFocused(false);
    };
  }, []));

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const methodLayoutY = useRef<number>(0);
  const runIdRef = useRef<number>(0);
  const [flashOpacity] = useState(() => new Animated.Value(0));
  const [scanAnim] = useState(() => new Animated.Value(-80));
  const [scanOpacity] = useState(() => new Animated.Value(0));
  const [marqueeAnim] = useState(() => new Animated.Value(0));

  const [a, b] = GRADE_PROBLEMS[selectedGrade] || GRADE_PROBLEMS[3];
  const res = a + b;
  const n = String(res).length;
  const wrongStr = String(res - 10).padStart(n, ' ');
  const rightStr = String(res).padStart(n, ' ');
  const aStr = String(a).padStart(n, ' ');
  const bStr = String(b).padStart(n, ' ');
  const totalDigits = String(a).length + String(b).length + n;

  const A = String(a);
  const B = String(b);
  const a0 = Number(A.slice(-1));
  const b0 = Number(B.slice(-1));
  const a1 = Number(A.slice(-2, -1)) || 0;
  const b1 = Number(B.length > 1 ? B.slice(-2, -1) : 0);
  const u = a0 + b0;

  const hint1 = `Cột đơn vị: ${a0} + ${b0} = ${u}. Con số này có mấy chữ số? Phần “nhớ” cần được ghi ở đâu?`;
  const hint2 = `Sang cột chục, bé đã cộng thêm số nhớ chưa? Thử tính lại ${a1} + ${b1} xem sao.`;

  useEffect(() => {
    if (!focused || reduceMotion) return;
    const loop = Animated.loop(
      Animated.timing(marqueeAnim, {
        toValue: -1650,
        duration: 28000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [focused, reduceMotion, marqueeAnim]);

  useEffect(() => {
    const id = ++runIdRef.current;
    if (!focused || reduceMotion) return;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      });

    const loopSequence = async () => {
      while (id === runIdRef.current) {
        setStep(1);
        setScanned(false);
        setSolved(false);
        setActiveK(null);
        scanAnim.setValue(-80);
        scanOpacity.setValue(0);
        flashOpacity.setValue(0);

        await wait(2300);
        if (id !== runIdRef.current) return;
        flashOpacity.setValue(0.95);
        Animated.timing(flashOpacity, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
        }).start();

        await wait(700);
        if (id !== runIdRef.current) return;
        setStep(2);
        scanOpacity.setValue(1);
        Animated.timing(scanAnim, {
          toValue: 220,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }).start(() => {
          scanOpacity.setValue(0);
        });

        await wait(1700);
        if (id !== runIdRef.current) return;
        setScanned(true);

        await wait(2200);
        if (id !== runIdRef.current) return;
        setStep(3);
        setActiveK(1);

        await wait(5200);
        if (id !== runIdRef.current) return;
        await wait(600);
        if (id !== runIdRef.current) return;
        setStep(4);
        setSolved(true);
        setActiveK(null);
        setStarsCount((c) => c + 1);

        await wait(4200);
      }
    };

    void loopSequence();
    return () => {
      runIdRef.current++;
      flashOpacity.stopAnimation();
      scanAnim.stopAnimation();
    };
  }, [focused, reduceMotion, selectedGrade, flashOpacity, scanAnim, scanOpacity]);

  const handleGoToLogin = async () => {
    if (loginRequest.current) return;
    const request = Symbol();
    loginRequest.current = request;
    setOpeningLogin(true);
    const completed = await hasCompletedOnboarding().catch(() => true);
    if (loginRequest.current !== request) return;
    try {
      router.push(completed ? '/login' : '/welcome');
    } catch {
      loginRequest.current = null;
      setOpeningLogin(false);
    }
  };

  const handleScrollToMethod = () => {
    if (scrollRef.current && methodLayoutY.current > 0) {
      scrollRef.current.scrollTo({ y: Math.max(0, methodLayoutY.current - 20), animated: true });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Floating Pill Navbar */}
      <View style={styles.navOuter}>
        <View style={styles.navBar}>
          <View style={styles.navBrand}>
            <LinearGradient colors={['#4F46E5', '#2563EB', '#0EA5E9']} style={styles.navLogoBox}>
              <View style={styles.navLogoGrid}>
                <View style={[styles.navLogoTile, { backgroundColor: '#FFFFFF' }]} />
                <View style={[styles.navLogoTile, { backgroundColor: '#FFC857' }]} />
                <View style={[styles.navLogoTile, { backgroundColor: 'rgba(255,255,255,0.55)' }]} />
                <Ionicons name="sparkles" size={11} color="#FFFFFF" />
              </View>
            </LinearGradient>
            <Text style={styles.navBrandText}>MathVisionKids</Text>
          </View>

          <View style={styles.navRightRow}>
            <Pressable
              style={({ pressed }) => [styles.navTipBtn, tipOpen && styles.navTipBtnOpen, pressed && styles.pressed]}
              onPress={() => setTipOpen((prev) => !prev)}
              accessibilityLabel="Mẹo khi chụp bài toán"
              accessibilityRole="button"
              accessibilityState={{ expanded: tipOpen }}
            >
              <Ionicons name="bulb-outline" size={20} color="#B45309" />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.navLoginBtn, pressed && styles.pressed]}
              onPress={handleGoToLogin}
              disabled={openingLogin}
              accessibilityState={{ disabled: openingLogin }}
              accessibilityLabel="Đăng nhập"
              accessibilityRole="button"
            >
              <Text style={styles.navLoginText}>Đăng nhập</Text>
            </Pressable>
          </View>
        </View>

        {tipOpen && (
          <View style={styles.navTipPopover}>
            <View style={styles.tipIconBadge}>
              <Ionicons name="bulb-outline" size={20} color="#B45309" />
            </View>
            <Text style={styles.navTipText}>
              Mẹo khi chụp: giữ máy song song với trang vở, trong phòng có đủ ánh sáng để chữ hiện rõ nét nhất nhé!
            </Text>
            <Pressable
              onPress={() => setTipOpen(false)}
              accessibilityLabel="Đóng mẹo khi chụp"
              accessibilityRole="button"
              style={styles.navTipClose}
            >
              <Ionicons name="close" size={18} color="#78350F" />
            </Pressable>
          </View>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. HERO SECTION */}
        <LinearGradient colors={['#E8EEFF', '#E0F2FE', '#F6F8FD']} style={styles.heroSection}>
          <View style={styles.heroBadge}>
            <LinearGradient colors={['#4F46E5', '#2563EB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.heroBadgePill}>
              <Text style={styles.heroBadgePillText}>Mới</Text>
            </LinearGradient>
            <Text style={styles.heroBadgeLabel}>Gia sư gợi mở cho học sinh lớp 1 đến lớp 5</Text>
          </View>

          <Text style={styles.heroTitle}>
            Mở vở ô ly,{'\n'}
            <Text style={styles.heroTitleGrad}>học toán từng bước</Text>
          </Text>

          <Text style={styles.heroLead}>
            Chụp bài toán viết tay, MathVisionKids nhận diện từng chữ số và đưa ra những gợi ý đúng chỗ để bé tự tìm ra lời giải.
          </Text>

          <View style={styles.heroCtaCol}>
            <Pressable
              style={({ pressed }) => [styles.heroPrimaryBtn, pressed && styles.pressed]}
              onPress={handleGoToLogin}
              disabled={openingLogin}
              accessibilityState={{ disabled: openingLogin }}
              accessibilityLabel="Đăng nhập để bắt đầu"
              accessibilityRole="button"
            >
              <Text style={styles.heroPrimaryBtnText}>Đăng nhập để bắt đầu</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.heroGhostBtn, pressed && styles.pressed]}
              onPress={handleScrollToMethod}
              accessibilityLabel="Xem cách hoạt động"
              accessibilityRole="button"
            >
              <Text style={styles.heroGhostBtnText}>Xem cách hoạt động</Text>
            </Pressable>
          </View>

          {/* Trust Chips */}
          <View style={styles.trustChips}>
            {[
              'Nhận diện chữ số ô ly Việt Nam',
              'Bảo vệ riêng tư học sinh',
              'Gợi mở, không làm hộ',
              'Chuẩn chương trình Toán 1–5',
            ].map((chip) => (
              <View key={chip} style={styles.trustChipItem}>
                <View style={styles.trustDot} />
                <Text style={styles.trustChipText}>{chip}</Text>
              </View>
            ))}
          </View>

          {/* Grade Switcher Segmented Pill */}
          <View style={styles.segPill} accessibilityRole="tablist">
            {[1, 2, 3, 4, 5].map((grade) => {
              const isSelected = selectedGrade === grade;
              return (
                <Pressable
                  key={grade}
                  style={({ pressed }) => [
                    styles.segBtn,
                    isSelected && styles.segBtnSelected,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => setSelectedGrade(grade)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Lớp ${grade}${isSelected ? ', đang chọn' : ''}`}
                >
                  <Text style={[styles.segBtnText, isSelected && styles.segBtnTextSelected]}>
                    Lớp {grade}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 4-Step Flow Pills */}
          <View style={styles.flowRow}>
            {FLOW_STEPS.map((label, idx) => {
              const stepNum = idx + 1;
              const isOn = stepNum === step;
              const isDone = stepNum < step;
              return (
                <View key={label} style={[styles.flowPill, isOn && styles.flowPillOn]}>
                  <View style={[styles.flowNumCircle, isOn && styles.flowNumOn, isDone && styles.flowNumDone]}>
                    <Text style={[styles.flowNumText, isOn && styles.flowNumTextOn, isDone && styles.flowNumTextDone]}>
                      {isDone ? '✓' : String(stepNum)}
                    </Text>
                  </View>
                  <Text style={[styles.flowLabel, isOn && styles.flowLabelOn]}>{label}</Text>
                </View>
              );
            })}
          </View>

          {/* Interactive Device Card */}
          <View style={styles.devCard}>
            <LinearGradient colors={['#3730A3', '#2563EB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.devHeader}>
              <Ionicons name="pencil" size={18} color="#FFFFFF" />
              <Text style={styles.devHeaderTitle}>Bài của bé · Lớp {selectedGrade}A</Text>
              <View style={styles.devStarsPill}>
                <Text style={styles.devStarsText}>⭐ {starsCount}</Text>
              </View>
            </LinearGradient>

            {/* Notebook Paper */}
            <View style={styles.notebookPage}>
              <View style={styles.redMargin} />
              {step === 1 && (
                <View pointerEvents="none" style={styles.viewfinder}>
                  <View style={[styles.vfCorner, styles.vfTL]} />
                  <View style={[styles.vfCorner, styles.vfTR]} />
                  <View style={[styles.vfCorner, styles.vfBL]} />
                  <View style={[styles.vfCorner, styles.vfBR]} />
                </View>
              )}
              <Animated.View pointerEvents="none" style={[styles.flashOverlay, { opacity: flashOpacity }]} />
              <Animated.View
                pointerEvents="none"
                style={[styles.scanBeam, { opacity: scanOpacity, transform: [{ translateY: scanAnim }] }]}
              />

              <Text style={styles.notebookName}>Họ và tên: Nguyễn B***</Text>

              {/* Carry Row */}
              <View style={styles.mathRow}>
                <View style={styles.opSlot} />
                {Array.from({ length: n }).map((_, i) => {
                  const k = n - 1 - i;
                  const showCarry = k === 1 && solved;
                  return (
                    <View key={`carry-${i}`} style={styles.mathCell}>
                      <Text style={[styles.carryDigit, showCarry && styles.carryDigitVisible]}>
                        {k === 1 ? '1' : ''}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Row 1 */}
              <View style={styles.mathRow}>
                <View style={styles.opSlot} />
                {Array.from(aStr).map((ch, i) => {
                  const k = n - 1 - i;
                  const c = ch === ' ' ? '' : ch;
                  const isHl = activeK !== null && k === activeK;
                  return (
                    <View
                      key={`r1-${i}`}
                      style={[
                        styles.mathCell,
                        scanned && c !== '' && styles.mathCellScanned,
                        isHl && styles.mathCellHighlight,
                      ]}
                    >
                      <Text style={styles.mathDigit}>{c}</Text>
                    </View>
                  );
                })}
              </View>

              {/* Row 2 */}
              <View style={styles.mathRow}>
                <View style={styles.opSlot}>
                  <Text style={styles.opText}>+</Text>
                </View>
                {Array.from(bStr).map((ch, i) => {
                  const k = n - 1 - i;
                  const c = ch === ' ' ? '' : ch;
                  const isHl = activeK !== null && k === activeK;
                  return (
                    <View
                      key={`r2-${i}`}
                      style={[
                        styles.mathCell,
                        scanned && c !== '' && styles.mathCellScanned,
                        isHl && styles.mathCellHighlight,
                      ]}
                    >
                      <Text style={styles.mathDigit}>{c}</Text>
                    </View>
                  );
                })}
              </View>

              {/* Divider Bar */}
              <View style={styles.mathDivider} />

              {/* Result Row */}
              <View style={styles.mathRow}>
                <View style={styles.opSlot} />
                {Array.from(solved ? rightStr : wrongStr).map((ch, i) => {
                  const q = n - 1 - i;
                  const isTens = q === 1;
                  const isHl = activeK !== null && q === activeK;
                  return (
                    <View
                      key={`res-${i}`}
                      style={[
                        styles.mathCell,
                        scanned && styles.mathCellScanned,
                        isHl && styles.mathCellHighlight,
                        isTens && (solved ? styles.resOkCell : styles.resBadCell),
                      ]}
                    >
                      <Text
                        style={[
                          styles.mathDigit,
                          isTens && (solved ? styles.resOkText : styles.resBadText),
                        ]}
                      >
                        {ch}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 4-Stage Dock */}
            <View style={styles.dockBox}>
              {step === 1 && (
                <View style={styles.dockStage}>
                  <View style={styles.dockTitleRow}>
                    <View style={styles.recDot} />
                    <Text style={styles.dockTitle}>Đang chụp trang vở…</Text>
                  </View>
                  <Text style={styles.dockSub}>
                    Giữ máy song song với vở, trong phòng đủ sáng để chữ hiện rõ nét.
                  </Text>
                </View>
              )}

              {step === 2 && (
                <View style={styles.dockStage}>
                  <Text style={styles.dockTitle}>AI đã đọc được bài làm</Text>
                  <View style={styles.exprBox}>
                    <Text style={styles.exprText}>
                      {a} + {b} = {res - 10}
                    </Text>
                  </View>
                  <Text style={styles.dockSub}>Phát hiện: kết quả chưa khớp với phép tính.</Text>
                </View>
              )}

              {step === 3 && (
                <View style={styles.dockStage}>
                  <Text style={styles.dockTitle}>Gợi ý cho bé · không đưa đáp án</Text>
                  <View style={styles.hintBox}>
                    <Text style={styles.hintText}>{hint1}</Text>
                  </View>
                  <View style={styles.hintBox}>
                    <Text style={styles.hintText}>{hint2}</Text>
                  </View>
                </View>
              )}

              {step === 4 && (
                <View style={styles.dockStage}>
                  <Text style={styles.dockTitle}>Bé tự tìm ra kết quả</Text>
                  <View style={styles.doneRow}>
                    <Text style={styles.doneNum}>{res} ✓</Text>
                    <Text style={styles.doneLabel}>Bé tự sửa trong vở</Text>
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* Compact Glass Status Chips */}
          <View style={styles.glassGrid}>
            <View style={styles.glassCard}>
              <View style={[styles.glassIcon, { backgroundColor: '#0EA5A4' }]}>
                <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.glassTitle}>Đã nhận diện</Text>
                <Text style={styles.glassSub}>{totalDigits} chữ số viết tay</Text>
              </View>
            </View>

            <View style={styles.glassCard}>
              <View style={[styles.glassIcon, { backgroundColor: '#F5B301' }]}>
                <Ionicons name="bulb-outline" size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.glassTitle}>Điểm nhầm lẫn</Text>
                <Text style={styles.glassSub}>Quên cộng số nhớ ở cột chục</Text>
              </View>
            </View>

            <View style={styles.glassCard}>
              <View style={[styles.glassIcon, { backgroundColor: '#2563EB' }]}>
                <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.glassTitle}>Riêng tư</Text>
                <Text style={styles.glassSub}>Đã che tên và trường</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Tilted Marquee Strip */}
        <LinearGradient
          colors={['#0F1B3D', '#1E2B68', '#0F3460']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.marqueeWrap}
        >
          <Animated.View style={[styles.marqueeTrack, { transform: [{ translateX: marqueeAnim }] }]}>
            {[0, 1].map((dup) =>
              MARQUEE_ITEMS.map((expr, idx) => {
                const colors = ['#A5B4FC', '#7DD3FC', '#5EEAD4', '#FCD34D'];
                return (
                  <React.Fragment key={`${dup}-${idx}`}>
                    <Text style={[styles.marqueeExpr, { color: colors[idx % 4] }]}>{expr}</Text>
                    <Text style={styles.marqueeStar}>✦</Text>
                  </React.Fragment>
                );
              }),
            )}
          </Animated.View>
        </LinearGradient>

        {/* 2. PHƯƠNG PHÁP SOCRATIC */}
        <View
          style={styles.section}
          onLayout={(e) => {
            methodLayoutY.current = e.nativeEvent.layout.y;
          }}
        >
          <View style={styles.sectionHeadRow}>
            <View style={styles.sectionHeadText}>
              <View style={styles.eyebrowRow}>
                <View style={styles.eyebrowDiamond} />
                <Text style={styles.eyebrowText}>PHƯƠNG PHÁP SOCRATIC</Text>
              </View>
              <Text style={styles.sectionH2}>Bé hiểu bài thật sâu, thay vì chép bài thụ động</Text>
            </View>
            <Image
              source={require('../../../assets/illustrations/robot-socratic.png')}
              style={styles.sectionRobot}
              resizeMode="contain"
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
          <Text style={styles.sectionIntro}>
            Khác với ứng dụng giải hộ chỉ đưa ra đáp số, MathVisionKids là người gia sư kiên nhẫn: chỉ ra đúng điểm nhầm lẫn và gợi mở để bé tự suy luận.
          </Text>

          <View style={styles.stepsCol}>
            {[
              {
                num: '01',
                title: 'Chụp trang vở ô ly',
                desc: 'Bé đặt điện thoại ngay ngắn, chụp trang vở bài làm mà không cần phụ huynh thao tác phức tạp.',
                tag: 'Che thông tin riêng tư',
                grad: ['#2563EB', '#60A5FA'] as const,
                icon: 'camera-outline' as const,
              },
              {
                num: '02',
                title: 'Bóc tách nét viết tay',
                desc: 'AI chuyên biệt cho chữ số tiểu học Việt Nam nhận diện từng chữ số, đặt đúng tính thẳng hàng.',
                tag: 'Chuẩn ô ly Việt Nam',
                grad: ['#0EA5A4', '#2DD4BF'] as const,
                icon: 'pencil-outline' as const,
              },
              {
                num: '03',
                title: 'Gợi mở bằng câu hỏi',
                desc: 'Phát hiện ngay vị trí nhầm hoặc quên nhớ, đặt câu hỏi gợi mở thay vì giải hộ.',
                tag: 'Tuyệt đối không giải hộ',
                grad: ['#F5B301', '#FB923C'] as const,
                icon: 'bulb-outline' as const,
              },
              {
                num: '04',
                title: 'Bé hiểu sâu, tự tin',
                desc: 'Bé tự sửa được bài, ghi nhớ phương pháp tư duy bền vững và hào hứng tích lũy sao học tập.',
                tag: 'Ghi nhớ kiến thức lâu bền',
                grad: ['#4F46E5', '#818CF8'] as const,
                icon: 'star-outline' as const,
              },
            ].map((s) => (
              <View key={s.num} style={styles.stepCard}>
                <Text style={styles.stepNumWatermark}>{s.num}</Text>
                <LinearGradient colors={[s.grad[0], s.grad[1]]} style={styles.stepIconBox}>
                  <Ionicons name={s.icon} size={28} color="#FFFFFF" />
                </LinearGradient>
                <Text style={styles.stepTitle}>{s.title}</Text>
                <Text style={styles.stepDesc}>{s.desc}</Text>
                <View style={styles.mintTag}>
                  <Text style={styles.mintTagText}>{s.tag}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Learning Flow Strip (.lf) */}
          <LinearGradient colors={['#FFFFFF', '#EEF4FF', '#ECFEFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.lfBox}>
            <Text style={styles.lfHeader}>Học cùng MathVisionKids · Hiểu cách làm, tự tìm lời giải</Text>
            <View style={styles.lfPills}>
              {[
                { label: 'Hiểu đề', num: '1', bg: '#2563EB' },
                { label: 'Chọn cách làm', num: '2', bg: '#4F46E5' },
                { label: 'Tự tính', num: '3', bg: '#0EA5A4' },
                { label: 'Kiểm tra lại', num: '4', bg: '#12A36B' },
              ].map((pill, i) => (
                <React.Fragment key={pill.label}>
                  {i > 0 && <Text style={styles.lfArrow}>→</Text>}
                  <View style={styles.lfPill}>
                    <View style={[styles.lfNumBadge, { backgroundColor: pill.bg }]}>
                      <Text style={styles.lfNumText}>{pill.num}</Text>
                    </View>
                    <Text style={styles.lfPillText}>{pill.label}</Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </LinearGradient>
        </View>

        {/* 3. SO SÁNH TRIẾT LÝ TIẾP CẬN */}
        <View style={styles.compareSection}>
          <View style={styles.sectionHeadRow}>
            <View style={styles.sectionHeadText}>
              <View style={styles.eyebrowRow}>
                <View style={styles.eyebrowDiamond} />
                <Text style={styles.eyebrowText}>SO SÁNH TRIẾT LÝ TIẾP CẬN</Text>
              </View>
              <Text style={styles.sectionH2}>Tại sao gợi mở tư duy tốt hơn đưa sẵn đáp số?</Text>
            </View>
            <Image
              source={require('../../../assets/illustrations/robot-compare.png')}
              style={styles.sectionRobot}
              resizeMode="contain"
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>

          <View style={styles.switchPill} accessibilityRole="tablist">
            <Pressable
              style={[styles.switchBtn, compareTab === 'p1' && styles.switchBtnBad]}
              onPress={() => setCompareTab('p1')}
              accessibilityRole="tab"
              accessibilityState={{ selected: compareTab === 'p1' }}
            >
              <Text style={[styles.switchBtnText, compareTab === 'p1' && styles.switchBtnTextActive]}>
                Giải bài hộ
              </Text>
            </Pressable>
            <Pressable
              style={[styles.switchBtn, compareTab === 'p2' && styles.switchBtnGood]}
              onPress={() => setCompareTab('p2')}
              accessibilityRole="tab"
              accessibilityState={{ selected: compareTab === 'p2' }}
            >
              <Text style={[styles.switchBtnText, compareTab === 'p2' && styles.switchBtnTextActive]}>
                Đồng hành Socratic
              </Text>
            </Pressable>
          </View>

          {compareTab === 'p1' ? (
            <View style={styles.compareCard}>
              <Text style={styles.compareCardTitle}>Giải bài hộ thương mại</Text>
              <Text style={styles.compareCardSub}>Ăn xổi, thụ động</Text>
              {[
                'Đưa ngay đáp án số cuối cùng, bé chỉ việc chép vào vở.',
                'Bé không hiểu bản chất bước tính hay quy tắc cộng có nhớ.',
                'Dần mất khả năng suy luận và tự giải quyết vấn đề khi gặp dạng bài mới.',
              ].map((t) => (
                <View key={t} style={styles.compareBulletRow}>
                  <View style={[styles.compareIconCircle, { backgroundColor: '#E5484D' }]}>
                    <Text style={styles.compareIconText}>✕</Text>
                  </View>
                  <Text style={styles.compareBulletText}>{t}</Text>
                </View>
              ))}
              <LinearGradient colors={['#F1F5F9', '#E2E8F0']} style={styles.compareDemoBox}>
                <View style={styles.ansBox}>
                  <Text style={styles.ansNum}>423</Text>
                  <Text style={styles.ansHint}>chép vào vở</Text>
                </View>
                <Text style={styles.compareDemoNote}>Bé chép xong, nhưng vẫn chưa hiểu vì sao.</Text>
              </LinearGradient>
            </View>
          ) : (
            <View style={styles.compareCard}>
              <Text style={styles.compareCardTitle}>Đồng hành Socratic</Text>
              <Text style={styles.compareCardSub}>Chuẩn sư phạm Việt Nam</Text>
              {[
                'Phân tích từng bước đặt tính ở ô ly, khoanh vùng chính xác điểm nhầm lẫn: cột đơn vị, cột chục, số nhớ.',
                'Đặt câu hỏi gợi mở để bé tự nhẩm tính và tìm ra kết quả đúng.',
                'Trẻ nhớ lâu và hào hứng tự học.',
              ].map((t) => (
                <View key={t} style={styles.compareBulletRow}>
                  <View style={[styles.compareIconCircle, { backgroundColor: '#12A36B' }]}>
                    <Text style={styles.compareIconText}>✓</Text>
                  </View>
                  <Text style={styles.compareBulletText}>{t}</Text>
                </View>
              ))}
              <LinearGradient colors={['#EEF2FF', '#E0F2FE']} style={styles.compareDemoBox}>
                <View style={styles.b2Box}>
                  <Text style={styles.b2Text}>Gợi ý: “Số nhớ ở cột đơn vị đang ở đâu nhỉ?”</Text>
                </View>
                <View style={styles.b3Box}>
                  <Text style={styles.b3Num}>423</Text>
                  <Text style={styles.b3Text}>Bé tự sửa lại trong vở ✓</Text>
                </View>
                <Text style={styles.compareDemoNote}>Bé đọc gợi ý, tự suy nghĩ rồi tự tìm ra kết quả.</Text>
              </LinearGradient>
            </View>
          )}
        </View>

        {/* 4. TRÁCH NHIỆM VÀ ĐẠO ĐỨC */}
        <View style={styles.section}>
          <View style={styles.sectionHeadRow}>
            <View style={styles.sectionHeadText}>
              <View style={styles.eyebrowRow}>
                <View style={styles.eyebrowDiamond} />
                <Text style={styles.eyebrowText}>TRÁCH NHIỆM VÀ ĐẠO ĐỨC</Text>
              </View>
              <Text style={styles.sectionH2}>Cam kết sư phạm và an toàn cho trẻ</Text>
            </View>
            <Image
              source={require('../../../assets/illustrations/robot-safety.png')}
              style={styles.sectionRobot}
              resizeMode="contain"
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
          <Text style={styles.sectionIntro}>
            Chúng tôi xây dựng MathVisionKids với kim chỉ nam phục vụ giáo dục tiểu học Việt Nam chuẩn mực, nhân văn và an toàn.
          </Text>

          <View style={styles.stepsCol}>
            {[
              {
                title: 'Không giải hộ bài tập',
                desc: 'Khác với các ứng dụng chụp ảnh giải bài ăn xổi, MathVisionKids hướng tới bồi dưỡng tư duy toán học độc lập. Trẻ được gợi mở từng bước để tự tìm ra kết quả đúng.',
                tag: 'Không đưa đáp án sẵn',
                grad: ['#F5B301', '#FB923C'] as const,
                icon: 'disc-outline' as const,
              },
              {
                title: 'Thầy cô là người định đoạt',
                desc: 'AI đóng vai trò người trợ giảng chấm sơ bộ. Mọi bài thi hoặc bài tập có độ tin cậy thấp đều được chuyển đến giáo viên để thẩm định và phê duyệt điểm số cuối cùng.',
                tag: 'Giáo viên phê duyệt 100%',
                grad: ['#0EA5A4', '#2DD4BF'] as const,
                icon: 'person-add-outline' as const,
              },
              {
                title: 'Bảo vệ dữ liệu học sinh',
                desc: 'Thông tin định danh của bé (tên, trường, lớp) được che an toàn trước khi tiếp từ thiết bị. Không chứa quảng cáo, không cơ chế ép streak hay gamification gây nghiện.',
                tag: 'Xem lại vùng che trước khi gửi',
                grad: ['#4F46E5', '#2563EB'] as const,
                icon: 'shield-checkmark-outline' as const,
              },
            ].map((c) => (
              <View key={c.title} style={styles.trustCard}>
                <LinearGradient colors={[c.grad[0], c.grad[1]]} style={styles.trustIconBox}>
                  <Ionicons name={c.icon} size={28} color="#FFFFFF" />
                </LinearGradient>
                <Text style={styles.stepTitle}>{c.title}</Text>
                <Text style={styles.stepDesc}>{c.desc}</Text>
                <View style={styles.mintTag}>
                  <Text style={styles.mintTagText}>{c.tag}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* 5. FINAL CTA BANNER */}
        <View style={styles.finalWrap}>
          <LinearGradient colors={['#312E81', '#2563EB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.finalCard}>
            <Text style={styles.finalTitle}>Sẵn sàng đồng hành cùng bé chinh phục môn Toán?</Text>
            <Text style={styles.finalLead}>
              Đăng nhập để bắt đầu hành trình học Toán thông minh cùng bé.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.finalBtn, pressed && styles.pressed]}
              onPress={handleGoToLogin}
              disabled={openingLogin}
              accessibilityState={{ disabled: openingLogin }}
              accessibilityLabel="Đăng nhập tài khoản"
              accessibilityRole="button"
            >
              <Text style={styles.finalBtnText}>Đăng nhập</Text>
            </Pressable>
          </LinearGradient>
        </View>

        {/* 6. FOOTER */}
        <LinearGradient colors={['#FFFFFF', '#F3F7FE']} style={styles.footer}>
          <View style={styles.footerBrand}>
            <Image
              source={require('../../../assets/illustrations/robot-mascot.png')}
              style={styles.footerMascot}
              resizeMode="contain"
            />
            <Text style={styles.footerBrandText}>
              <Text style={styles.footerSigma}>∑ </Text>MathVision<Text style={styles.footerBrandBlue}>Kids</Text>
            </Text>
          </View>
          <Text style={styles.footerText}>
            Nền tảng học toán số học và gợi mở tư duy trên trang vở ô ly, thiết kế chuyên biệt cho học sinh tiểu học Việt Nam từ Lớp 1 đến Lớp 5, đồng hành cùng thầy cô và phụ huynh.
          </Text>
          <View style={styles.footerBadge}>
            <Ionicons name="shield-checkmark" size={15} color="#2563EB" />
            <Text style={styles.footerBadgeText}>Bảo vệ quyền riêng tư học sinh theo chuẩn giáo dục</Text>
          </View>

          <View style={styles.footerSection}>
            <View style={styles.footerHeadingRow}>
              <View style={[styles.footerHeadingBar, { backgroundColor: '#2563EB' }]} />
              <Text style={styles.footerSectionTitle}>NĂNG LỰC SƯ PHẠM</Text>
            </View>
            {[
              'Nhận diện chữ số & phép tính ô ly',
              'Bảo vệ vùng thông tin cá nhân của bé',
              'Gợi mở từng bước tính · Không làm hộ',
              'Chấm bài theo đợt tự động cho giáo viên',
              'Hàng đợi rà soát sư phạm minh bạch',
            ].map((item) => (
              <View key={item} style={styles.footerItemRow}>
                <Ionicons name="checkmark" size={15} color="#0EA5A4" />
                <Text style={styles.footerItem}>{item}</Text>
              </View>
            ))}
          </View>

          <View style={styles.footerSection}>
            <View style={styles.footerHeadingRow}>
              <View style={[styles.footerHeadingBar, { backgroundColor: '#0EA5A4' }]} />
              <Text style={styles.footerSectionTitle}>CAM KẾT GIÁO DỤC</Text>
            </View>
            <View style={styles.footerCommitQuote}>
              <Text style={styles.footerText}>
                MathVision Kids kiên định nguyên tắc: AI là người bạn đồng hành gợi mở, không giải hộ để bé tự tư duy. Mọi thẩm định sư phạm chính thức luôn thuộc về thầy cô giáo.
              </Text>
            </View>
            <View style={styles.footerGradePill}>
              <View style={styles.footerGradeDot} />
              <Text style={styles.footerSubNote}>Hỗ trợ trọn vẹn chương trình Toán Lớp 1 đến Lớp 5.</Text>
            </View>
          </View>

          <View style={styles.footerDivider} />
          <Text style={styles.footerCopy}>© 2026 MathVision Kids. Tất cả các quyền được bảo lưu.</Text>
          <Text style={styles.footerCopyRight}>Nền tảng AI trợ lý toán học tiểu học Việt Nam</Text>
        </LinearGradient>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FD' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },

  navOuter: {
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'android' ? 10 : 6,
    paddingBottom: 8,
    backgroundColor: '#F6F8FD',
  },
  navBar: {
    minHeight: 68,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0F1B3D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  navBrand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  navLogoBox: { width: 42, height: 42, borderRadius: 13, padding: 6, justifyContent: 'center', alignItems: 'center' },
  navLogoGrid: { flexDirection: 'row', flexWrap: 'wrap', width: 24, height: 24, gap: 2, alignItems: 'center', justifyContent: 'center' },
  navLogoTile: { width: 10, height: 10, borderRadius: 2.5 },
  navBrandText: { fontFamily: FONTS.extraBold, fontSize: 20, color: '#0F1B3D', letterSpacing: -0.4 },
  navRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navTipBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTipBtnOpen: { backgroundColor: '#FEF3C7' },
  navTipPopover: {
    marginTop: 8,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    shadowColor: '#0F1B3D',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 5,
  },
  navTipText: { flex: 1, fontFamily: FONTS.bold, fontSize: 14, lineHeight: 20, color: '#0F1B3D' },
  navTipClose: { padding: 4 },
  navLoginBtn: {
    backgroundColor: '#0F1B3D',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
  },
  navLoginText: { fontFamily: FONTS.bold, fontSize: 16, color: '#FFFFFF' },

  heroSection: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 34, alignItems: 'center' },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 999,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: 16,
    gap: 8,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  heroBadgePill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  heroBadgePillText: { fontFamily: FONTS.extraBold, fontSize: 13, color: '#FFFFFF' },
  heroBadgeLabel: { fontFamily: FONTS.bold, fontSize: 14.5, color: '#0F1B3D', flexShrink: 1 },
  heroTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 42,
    lineHeight: 48,
    textAlign: 'center',
    color: '#0F1B3D',
    letterSpacing: -1,
    marginBottom: 16,
  },
  heroTitleGrad: { color: '#2563EB' },
  heroLead: {
    fontFamily: FONTS.semiBold,
    fontSize: 18,
    lineHeight: 27,
    textAlign: 'center',
    color: '#4A5573',
    marginBottom: 24,
  },
  heroCtaCol: { width: '100%', gap: 12, marginBottom: 22 },
  heroPrimaryBtn: {
    backgroundColor: '#0F1B3D',
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#0F1B3D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 16,
    elevation: 4,
  },
  heroPrimaryBtnText: { fontFamily: FONTS.bold, fontSize: 17.5, color: '#FFFFFF' },
  heroGhostBtn: {
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#CBD5EA',
  },
  heroGhostBtnText: { fontFamily: FONTS.bold, fontSize: 17.5, color: '#0F1B3D' },

  trustChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginBottom: 28 },
  trustChipItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  trustDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#12A36B' },
  trustChipText: { fontFamily: FONTS.bold, fontSize: 15, color: '#4A5573' },

  segPill: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 5,
    padding: 6,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E3E8F3',
  },
  segBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  segBtnSelected: { backgroundColor: '#0F1B3D' },
  segBtnText: { fontFamily: FONTS.bold, fontSize: 16, color: '#4A5573' },
  segBtnTextSelected: { color: '#FFFFFF' },

  flowRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 24 },
  flowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: '#E3E8F3',
  },
  flowPillOn: { backgroundColor: '#0F1B3D', borderColor: '#0F1B3D' },
  flowNumCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#E6EBF7', alignItems: 'center', justifyContent: 'center' },
  flowNumOn: { backgroundColor: '#F5B301' },
  flowNumDone: { backgroundColor: '#12A36B' },
  flowNumText: { fontFamily: FONTS.extraBold, fontSize: 12.5, color: '#0F1B3D' },
  flowNumTextOn: { color: '#0F1B3D' },
  flowNumTextDone: { color: '#FFFFFF' },
  flowLabel: { fontFamily: FONTS.bold, fontSize: 13.5, color: '#4A5573' },
  flowLabelOn: { color: '#FFFFFF' },

  devCard: {
    width: '100%',
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#0F1B3D',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.22,
    shadowRadius: 36,
    elevation: 8,
  },
  devHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 15 },
  devHeaderTitle: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  devStarsPill: { marginLeft: 'auto', backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3 },
  devStarsText: { fontFamily: FONTS.extraBold, fontSize: 13.5, color: '#0F1B3D' },

  notebookPage: {
    position: 'relative',
    paddingTop: 16,
    paddingBottom: 14,
    paddingLeft: 46,
    paddingRight: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E8F3',
    overflow: 'hidden',
    minHeight: 218,
  },
  redMargin: { position: 'absolute', left: 30, top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(229, 72, 77, 0.5)' },
  viewfinder: { position: 'absolute', top: 10, right: 10, bottom: 10, left: 10, zIndex: 2 },
  vfCorner: { position: 'absolute', width: 22, height: 22, borderColor: '#F5B301' },
  vfTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  vfTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  vfBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  vfBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  flashOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#FFFFFF', zIndex: 5 },
  scanBeam: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 56,
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
    borderBottomWidth: 2,
    borderBottomColor: '#2563EB',
    zIndex: 4,
  },
  notebookName: { fontFamily: FONTS.semiBold, fontSize: 14.5, color: '#4A5573', marginBottom: 4 },
  mathRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginVertical: 1 },
  opSlot: { width: 28, alignItems: 'center', justifyContent: 'center' },
  opText: { fontFamily: FONTS.bold, fontSize: 30, color: '#4F46E5' },
  mathCell: {
    width: 48,
    height: 54,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'transparent',
  },
  mathCellScanned: { borderColor: 'rgba(37, 99, 235, 0.4)' },
  mathCellHighlight: { backgroundColor: 'rgba(245, 179, 1, 0.4)', borderColor: '#F5B301' },
  carryDigit: { fontFamily: FONTS.bold, fontSize: 21, color: '#E5484D', opacity: 0 },
  carryDigitVisible: { opacity: 1 },
  mathDigit: { fontFamily: FONTS.extraBold, fontSize: 38, color: '#4F46E5' },
  mathDivider: { height: 3.5, backgroundColor: '#4F46E5', borderRadius: 4, marginVertical: 5, marginRight: 20 },
  resBadCell: { borderBottomWidth: 3.5, borderBottomColor: '#E5484D' },
  resOkCell: { borderBottomWidth: 3.5, borderBottomColor: '#12A36B' },
  resBadText: { color: '#E5484D' },
  resOkText: { color: '#12A36B' },

  dockBox: { minHeight: 160, padding: 18, backgroundColor: '#FFFFFF' },
  dockStage: { gap: 10 },
  dockTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E5484D' },
  dockTitle: { fontFamily: FONTS.extraBold, fontSize: 15.5, color: '#0F1B3D' },
  dockSub: { fontFamily: FONTS.semiBold, fontSize: 14, color: '#4A5573', lineHeight: 20 },
  exprBox: { alignSelf: 'flex-start', backgroundColor: '#EEF2FF', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 6 },
  exprText: { fontFamily: FONTS.extraBold, fontSize: 28, color: '#4F46E5' },
  hintBox: {
    backgroundColor: '#EEF2FF',
    borderLeftWidth: 4,
    borderLeftColor: '#4F46E5',
    borderRadius: 12,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  hintText: { fontFamily: FONTS.semiBold, fontSize: 14.5, color: '#0F1B3D', lineHeight: 21 },
  doneRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  doneNum: { fontFamily: FONTS.extraBold, fontSize: 36, color: '#12A36B' },
  doneLabel: { fontFamily: FONTS.bold, fontSize: 14.5, color: '#4A5573' },

  glassGrid: { width: '100%', gap: 10, marginTop: 18 },
  glassCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  glassIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  glassTitle: { fontFamily: FONTS.bold, fontSize: 15, color: '#0F1B3D' },
  glassSub: { fontFamily: FONTS.semiBold, fontSize: 13.5, color: '#4A5573' },

  marqueeWrap: {
    overflow: 'hidden',
    backgroundColor: '#0F1B3D',
    paddingVertical: 16,
    transform: [{ rotate: '-1.2deg' }],
    marginHorizontal: -12,
    marginVertical: 12,
  },
  marqueeTrack: { flexDirection: 'row', alignItems: 'center', gap: 28, width: 3400 },
  marqueeExpr: { fontFamily: FONTS.extraBold, fontSize: 24 },
  marqueeStar: { fontSize: 18, color: '#FFFFFF' },

  section: { paddingHorizontal: 18, paddingVertical: 46 },
  compareSection: { paddingHorizontal: 18, paddingVertical: 46, backgroundColor: '#EBF0FD' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionHeadText: { flex: 1 },
  sectionRobot: { width: 92, height: 92 },
  eyebrowDiamond: { width: 10, height: 10, borderRadius: 2.5, backgroundColor: '#2563EB', transform: [{ rotate: '45deg' }] },
  eyebrowText: { fontFamily: FONTS.extraBold, fontSize: 13.5, color: '#2563EB', letterSpacing: 0.7 },
  sectionH2: { fontFamily: FONTS.extraBold, fontSize: 30, lineHeight: 36, color: '#0F1B3D', letterSpacing: -0.6 },
  sectionIntro: { fontFamily: FONTS.semiBold, fontSize: 16.5, lineHeight: 25, color: '#4A5573', marginTop: 12 },

  stepsCol: { gap: 16, marginTop: 28 },
  stepCard: {
    position: 'relative',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E3E8F3',
    overflow: 'hidden',
  },
  stepNumWatermark: {
    position: 'absolute',
    right: 16,
    top: 10,
    fontFamily: FONTS.extraBold,
    fontSize: 52,
    color: '#6D7BF7',
  },
  stepIconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  stepTitle: { fontFamily: FONTS.extraBold, fontSize: 21, color: '#0F1B3D', marginBottom: 8 },
  stepDesc: { fontFamily: FONTS.semiBold, fontSize: 16, lineHeight: 23, color: '#4A5573' },
  mintTag: {
    alignSelf: 'flex-start',
    marginTop: 14,
    backgroundColor: '#E2F6EE',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  mintTagText: { fontFamily: FONTS.bold, fontSize: 13.5, color: '#0D7F53' },

  lfBox: {
    marginTop: 18,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 22,
    borderWidth: 1,
    borderColor: '#C7D7FE',
    alignItems: 'center',
    gap: 14,
  },
  lfHeader: { fontFamily: FONTS.extraBold, fontSize: 13, color: '#3730A3', textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'center' },
  lfPills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 },
  lfPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F7',
    borderRadius: 999,
    paddingLeft: 8,
    paddingRight: 15,
    paddingVertical: 7,
  },
  lfNumBadge: { width: 24, height: 24, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  lfNumText: { fontFamily: FONTS.extraBold, fontSize: 12.5, color: '#FFFFFF' },
  lfPillText: { fontFamily: FONTS.extraBold, fontSize: 15, color: '#0F1B3D' },
  lfArrow: { fontFamily: FONTS.extraBold, fontSize: 17, color: '#2563EB' },

  tipBox: {
    marginTop: 16,
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  tipIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: { flex: 1, fontFamily: FONTS.bold, fontSize: 15.5, lineHeight: 22, color: '#0F1B3D' },

  switchPill: {
    flexDirection: 'row',
    padding: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    marginTop: 22,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E3E8F3',
  },
  switchBtn: { flex: 1, paddingVertical: 12, borderRadius: 999, alignItems: 'center' },
  switchBtnBad: { backgroundColor: '#475569' },
  switchBtnGood: { backgroundColor: '#2563EB' },
  switchBtnText: { fontFamily: FONTS.extraBold, fontSize: 15.5, color: '#4A5573' },
  switchBtnTextActive: { color: '#FFFFFF' },

  compareCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E3E8F3',
  },
  compareCardTitle: { fontFamily: FONTS.extraBold, fontSize: 24, color: '#0F1B3D' },
  compareCardSub: { fontFamily: FONTS.bold, fontSize: 14.5, color: '#4A5573', marginBottom: 16 },
  compareBulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  compareIconCircle: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  compareIconText: { fontFamily: FONTS.extraBold, fontSize: 12, color: '#FFFFFF' },
  compareBulletText: { flex: 1, fontFamily: FONTS.semiBold, fontSize: 16, lineHeight: 23, color: '#0F1B3D' },
  compareDemoBox: { borderRadius: 22, padding: 18, marginTop: 12, gap: 12 },
  ansBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ansNum: { fontFamily: FONTS.extraBold, fontSize: 44, color: '#E5484D' },
  ansHint: { fontFamily: FONTS.bold, fontSize: 14.5, color: '#4A5573' },
  b2Box: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderTopLeftRadius: 6,
    padding: 15,
    borderLeftWidth: 5,
    borderLeftColor: '#F5B301',
  },
  b2Text: { fontFamily: FONTS.bold, fontSize: 17.5, color: '#4F46E5', lineHeight: 24 },
  b3Box: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  b3Num: { fontFamily: FONTS.extraBold, fontSize: 32, color: '#12A36B' },
  b3Text: { fontFamily: FONTS.bold, fontSize: 15.5, color: '#0F1B3D', flexShrink: 1 },
  compareDemoNote: { fontFamily: FONTS.bold, fontSize: 14, color: '#4A5573', textAlign: 'center' },

  trustCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  trustIconBox: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    transform: [{ rotate: '-6deg' }],
  },

  finalWrap: { paddingHorizontal: 14, marginTop: 10 },
  finalCard: { borderRadius: 34, paddingHorizontal: 22, paddingVertical: 48, alignItems: 'center' },
  finalTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 30,
    lineHeight: 37,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 14,
  },
  finalLead: {
    fontFamily: FONTS.semiBold,
    fontSize: 17,
    color: '#F8FAFC',
    textAlign: 'center',
    marginBottom: 26,
  },
  finalBtn: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  finalBtnText: { fontFamily: FONTS.extraBold, fontSize: 17, color: '#4F46E5' },

  footer: {
    marginTop: 28,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 24,
    gap: 10,
  },
  footerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  footerMascot: { width: 42, height: 42 },
  footerBrandText: { fontFamily: FONTS.extraBold, fontSize: 21, color: '#0F1B3D' },
  footerSigma: { color: '#2563EB', fontStyle: 'italic' },
  footerBrandBlue: { color: '#2563EB' },
  footerText: { fontFamily: FONTS.medium, fontSize: 14.5, lineHeight: 22, color: '#475569' },
  footerBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F7',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 4,
  },
  footerBadgeText: { fontFamily: FONTS.semiBold, fontSize: 12.5, color: '#1E293B' },
  footerSection: { marginTop: 16, gap: 10 },
  footerHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footerHeadingBar: { width: 5, height: 13, borderRadius: 999 },
  footerSectionTitle: { fontFamily: FONTS.extraBold, fontSize: 13, color: '#0F1B3D', letterSpacing: 0.6 },
  footerItemRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  footerItem: { fontFamily: FONTS.medium, fontSize: 14.5, color: '#334155', flexShrink: 1 },
  footerCommitQuote: {
    borderLeftWidth: 2.5,
    borderLeftColor: '#2563EB',
    paddingLeft: 12,
  },
  footerGradePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E2F6EE',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  footerGradeDot: { width: 6, height: 6, borderRadius: 999, backgroundColor: '#0D7F53' },
  footerSubNote: { fontFamily: FONTS.bold, fontSize: 12, color: '#0D7F53' },
  footerDivider: { height: 1, backgroundColor: '#E2E8F0', marginTop: 16, marginBottom: 6 },
  footerCopy: { fontFamily: FONTS.medium, fontSize: 13.5, lineHeight: 20, color: '#475569' },
  footerCopyRight: { fontFamily: FONTS.medium, fontSize: 13.5, lineHeight: 20, color: '#475569' },
});
