import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import PortalScreen from '../features/portal/PortalScreen';
import { hasCompletedOnboarding } from '../features/onboarding/onboardingStorage';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (callback: () => () => void) => require('react').useEffect(callback, [callback]),
}));

jest.mock('../features/onboarding/onboardingStorage', () => ({
  hasCompletedOnboarding: jest.fn(async () => true),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children, ...props }: any) => {
    const React = require('react');
    return React.createElement('View', props, children);
  },
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: ({ name, ...props }: any) => {
    const React = require('react');
    return React.createElement('Text', props, name);
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children, ...props }: any) => {
    const React = require('react');
    return React.createElement('View', props, children);
  },
}));

let view: TestRenderer.ReactTestRenderer;

function getAllText(): string {
  return view.root
    .findAllByType('Text' as any)
    .map((n) => {
      const c = n.props.children;
      if (Array.isArray(c)) return c.join('');
      return String(c ?? '');
    })
    .join(' ');
}

function findByLabel(label: string) {
  return view.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )[0];
}

function findByLabelPrefix(prefix: string) {
  return view.root.findAll(
    (node) =>
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.startsWith(prefix) &&
      typeof node.props.onPress === 'function',
  )[0];
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.mocked(hasCompletedOnboarding).mockResolvedValue(true);
});

afterEach(() => {
  if (view) {
    act(() => view.unmount());
  }
});

describe('PortalScreen (Unified Mobile Portal)', () => {
  it('handles rapid presses on two login buttons as one navigation', async () => {
    await act(async () => {
      view = TestRenderer.create(<PortalScreen />);
    });
    let finish!: (completed: boolean) => void;
    jest.mocked(hasCompletedOnboarding).mockImplementationOnce(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const header = findByLabel('Đăng nhập').props.onPress;
    const hero = findByLabel('Đăng nhập để bắt đầu').props.onPress;
    await act(async () => {
      void header();
      void hero();
    });
    expect(mockPush).not.toHaveBeenCalled();
    expect(hasCompletedOnboarding).toHaveBeenCalledTimes(1);
    expect(findByLabel('Đăng nhập').props.disabled).toBe(true);
    await act(async () => finish(false));
    expect(mockPush.mock.calls).toEqual([['/welcome']]);
  });


  it('renders the complete Unified Portal UI on mobile and routes based on onboarding state', async () => {
    await act(async () => {
      view = TestRenderer.create(<PortalScreen />);
    });

    const fullText = getAllText();

    // Header & Hero
    expect(fullText).toContain('MathVisionKids');
    expect(fullText).toContain('Mở vở ô ly,');
    expect(fullText).toContain('học toán từng bước');
    expect(fullText).toContain('Gia sư gợi mở cho học sinh lớp 1 đến lớp 5');

    // 4-step flow + learning flow strip
    expect(fullText).toContain('Chụp ảnh');
    expect(fullText).toContain('AI nhận diện');
    expect(fullText).toContain('Gợi ý');
    expect(fullText).toContain('Bé tự tìm kết quả');
    expect(fullText).toContain('Hiểu đề');
    expect(fullText).toContain('Chọn cách làm');
    expect(fullText).toContain('Kiểm tra lại');

    // Sections
    expect(fullText).toContain('PHƯƠNG PHÁP SOCRATIC');
    expect(fullText).toContain('Bé hiểu bài thật sâu, thay vì chép bài thụ động');
    expect(fullText).toContain('Tại sao gợi mở tư duy tốt hơn đưa sẵn đáp số?');
    expect(fullText).toContain('Cam kết sư phạm và an toàn cho trẻ');
    expect(fullText).toContain('Không giải hộ bài tập');
    expect(fullText).toContain('Thầy cô là người định đoạt');
    expect(fullText).toContain('Bảo vệ dữ liệu học sinh');

    // No unsupported social login promises
    expect(fullText).toContain('Sẵn sàng đồng hành cùng bé chinh phục môn Toán?');
    expect(fullText).not.toContain('Tiếp tục với Facebook');
    expect(fullText).not.toContain('Tiếp tục với Google');

    // Lightbulb tip popover right next to Login button
    expect(getAllText()).not.toContain('Mẹo khi chụp: giữ máy song song với trang vở');
    const tipBtn = findByLabel('Mẹo khi chụp bài toán');
    expect(tipBtn).toBeDefined();
    await act(async () => tipBtn.props.onPress());
    expect(getAllText()).toContain('Mẹo khi chụp: giữ máy song song với trang vở');

    // Login navigation when onboarding is completed
    const headerLoginBtn = findByLabel('Đăng nhập');
    expect(headerLoginBtn).toBeDefined();
    await act(async () => headerLoginBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/login');

    const heroLoginBtn = findByLabel('Đăng nhập để bắt đầu');
    expect(heroLoginBtn).toBeDefined();
    await act(async () => heroLoginBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/login');

    // First-time onboarding route when not completed
    await act(async () => {
      view.unmount();
      view = TestRenderer.create(<PortalScreen />);
    });
    jest.mocked(hasCompletedOnboarding).mockResolvedValueOnce(false);
    const ctaLoginBtn = findByLabel('Đăng nhập tài khoản');
    expect(ctaLoginBtn).toBeDefined();
    await act(async () => ctaLoginBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/welcome');
  });

  it('switches grades across 1..5, updates accessibilityState, and renders Socratic 4-step result', async () => {
    await act(async () => {
      view = TestRenderer.create(<PortalScreen />);
    });

    expect(getAllText()).toContain('Bài của bé · Lớp 3A');
    expect(getAllText()).toContain('423 ✓');
    expect(getAllText()).toContain('Bé tự sửa trong vở');
    expect(findByLabelPrefix('Lớp 3').props.accessibilityState).toEqual({ selected: true });
    expect(findByLabelPrefix('Lớp 1').props.accessibilityState).toEqual({ selected: false });

    const expectedByGrade: Record<number, { sum: number; digits: number }> = {
      1: { sum: 45, digits: 5 },
      2: { sum: 85, digits: 6 },
      3: { sum: 423, digits: 9 },
      4: { sum: 6244, digits: 12 },
      5: { sum: 22225, digits: 14 },
    };

    for (const grade of [1, 2, 3, 4, 5]) {
      await act(async () => {
        findByLabelPrefix(`Lớp ${grade}`).props.onPress();
      });
      const info = expectedByGrade[grade];
      const txt = getAllText();
      expect(txt).toContain(`Bài của bé · Lớp ${grade}A`);
      expect(txt).toContain(`${info.digits} chữ số viết tay`);
      expect(txt).toContain(`${info.sum} ✓`);
      expect(findByLabelPrefix(`Lớp ${grade}`).props.accessibilityState).toEqual({ selected: true });
    }
  });
});
