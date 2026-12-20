import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ParentGradePanel } from '../features/student-profile/ParentGradePanel';
import { readStudentGrade, promoteStudentGrade, notifyGradeChanged, type GradeStatus } from '../features/student-profile/gradeApi';

jest.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput',
  Platform: { OS: 'ios' }, StyleSheet: { create: (value: unknown) => value } }));
jest.mock('../context/AuthContext', () => ({ AuthContext: require('react').createContext(null) }));
jest.mock('../features/student-profile/ParentPinModal', () => ({ ParentPinModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../components/ui/AppButton', () => ({ AppButton: ({ title, ...props }: any) => require('react').createElement('Button', { ...props, title }) }));
jest.mock('../features/student-profile/gradeApi', () => ({
  readStudentGrade: jest.fn(), promoteStudentGrade: jest.fn(), notifyGradeChanged: jest.fn(), gradeError: () => undefined,
}));
jest.mock('../features/student-profile/parentControlApi', () => ({ parentControlError: () => 'Mã PIN chưa đúng. Vui lòng thử lại.' }));

const initial: GradeStatus = { gradeLevel: 2, revision: 'original', academicYear: '2026-2027', nextGrade: 3,
  canPromote: true, blockedReason: null, nextEligibleAt: null };
let view: TestRenderer.ReactTestRenderer;
const button = (title: string) => view.root.findAllByType('Button' as any).find(node => node.props.title === title)!;
const enter = async (pin: string) => { await act(async () => { view.root.findByType('TextInput' as any).props.onChangeText(pin); }); };
beforeEach(() => { jest.clearAllMocks(); jest.mocked(readStudentGrade).mockResolvedValue(initial); });
afterEach(() => { if (view) act(() => view.unmount()); });

it('reuses the same operation after a failed confirmation and announces the saved grade', async () => {
  await act(async () => { view = TestRenderer.create(<ParentGradePanel owner="pupil" />); });
  await act(async () => { button('Xác nhận lên lớp 3').props.onPress(); });
  await enter('000000');
  jest.mocked(promoteStudentGrade).mockRejectedValueOnce(new Error('wrong PIN'));
  await act(async () => { await button('Xác nhận lên lớp bằng PIN').props.onPress(); });
  await enter('123456');
  jest.mocked(promoteStudentGrade).mockResolvedValueOnce({ ...initial, gradeLevel: 3, nextGrade: 4, canPromote: false });
  await act(async () => { await button('Xác nhận lên lớp bằng PIN').props.onPress(); });
  const calls = jest.mocked(promoteStudentGrade).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0][2]).toBe(calls[1][2]);
  expect(calls[1][0]).toEqual(initial);
  expect(notifyGradeChanged).toHaveBeenCalledWith(calls[1][2]);
  expect(view.root.findAllByType('TextInput' as any)).toHaveLength(0);
  expect(button('Xác nhận lên lớp 4')).toBeUndefined();
});

it('does not submit a short PIN and lets the parent cancel without changing grade', async () => {
  await act(async () => { view = TestRenderer.create(<ParentGradePanel owner="pupil" />); });
  await act(async () => { button('Xác nhận lên lớp 3').props.onPress(); });
  await enter('12');
  await act(async () => { await button('Xác nhận lên lớp bằng PIN').props.onPress(); });
  expect(promoteStudentGrade).not.toHaveBeenCalled();
  await act(async () => { button('Hủy lên lớp').props.onPress(); });
  expect(view.root.findAllByType('TextInput' as any)).toHaveLength(0);
});

it('aborts an in-flight confirmation on unmount and ignores a late result', async () => {
  let finish: (value: GradeStatus) => void = () => {};
  jest.mocked(promoteStudentGrade).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { view = TestRenderer.create(<ParentGradePanel owner="pupil" />); });
  await act(async () => { button('Xác nhận lên lớp 3').props.onPress(); });
  await enter('123456');
  await act(async () => { button('Xác nhận lên lớp bằng PIN').props.onPress(); });
  const signal = jest.mocked(promoteStudentGrade).mock.calls[0][3];
  act(() => view.unmount());
  expect(signal.aborted).toBe(true);
  await act(async () => { finish({ ...initial, gradeLevel: 3 }); });
  expect(notifyGradeChanged).not.toHaveBeenCalled();
});

it('keeps grade five available for learning without a promotion control', async () => {
  jest.mocked(readStudentGrade).mockResolvedValueOnce({ ...initial, gradeLevel: 5, nextGrade: null, canPromote: false });
  await act(async () => { view = TestRenderer.create(<ParentGradePanel owner="pupil" />); });
  expect(view.root.findAllByType('Button' as any).map(node => node.props.title)).toEqual(['Tải lại lớp']);
});
