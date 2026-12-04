import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MathText } from '../../components/domain/MathText';
import { problemPresentation } from '../../components/domain/problemPresentation';
import { COLORS, FONTS } from '../../constants/theme';
import { LessonProblemHandle, useLessonProblemResize } from './LessonProblemResize';

type Section = 'problem' | 'work';

type Props = {
  compact: boolean;
  problemText: string;
  workText: string;
  problemImage?: string;
  workImage: string;
  workPhoto: React.ReactNode;
  section: Section;
  onSelect: (section: Section) => void;
};

/** The two parts may refer to the same source image. Work markers stay in that source's coordinates. */
export function WorkReviewReference({ compact, problemText, workText, problemImage, workImage, workPhoto, section, onSelect }: Props) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [failedImage, setFailedImage] = useState<string>();
  const separateProblemPhoto = problemImage !== workImage ? problemImage : undefined;
  const source = section === 'work' ? `work:${workPhoto ? workImage : workText}` : `problem:${separateProblemPhoto || problemText}`;
  const resize = useLessonProblemResize({ enabled: compact, source, panel, body, inner });
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [source]);
  const labels = {
    problem: separateProblemPhoto ? 'Ảnh đề bài' : 'Đề bài',
    work: workPhoto ? (workImage === problemImage ? 'Ảnh đề và bài làm' : 'Ảnh bài làm') : 'Bài làm',
  };

  return <div ref={panel} data-testid="work-review-reference" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
    <View style={styles.tabs} accessibilityRole="group" accessibilityLabel="Phần đối chiếu">
      {(['problem', 'work'] as const).map(field =>
        <Pressable key={field} accessibilityRole="button" aria-pressed={section === field} aria-controls={id}
          onPress={() => onSelect(field)} style={[styles.tab, section === field && styles.activeTab]}>
          <Text style={[styles.tabText, section === field && styles.activeText]}>{labels[field]}</Text>
        </Pressable>,
      )}
    </View>
    <div id={id} data-testid="work-review-reference-content" ref={body}
      role={compact && resize.clipped ? 'region' : undefined} aria-label={compact && resize.clipped ? labels[section] : undefined}
      tabIndex={compact && resize.clipped ? 0 : undefined}
      style={{ height: compact ? resize.height ?? 0 : undefined, overflowY: compact ? 'auto' : undefined,
        overscrollBehaviorY: compact ? 'contain' : undefined, borderTop: `1px solid ${COLORS.border}`, boxSizing: 'border-box' }}>
      <div ref={inner} style={{ display: 'flow-root' }}>
        {section === 'work' ? workPhoto ?? <MathText style={styles.transcript}>{workText}</MathText> :
          separateProblemPhoto && failedImage !== separateProblemPhoto ?
          <img src={separateProblemPhoto} alt="Ảnh đề bài đã che thông tin" draggable={false}
            onError={() => setFailedImage(separateProblemPhoto)}
            style={{ display: 'block', maxWidth: '100%', height: 'auto', marginInline: 'auto' }} /> :
          <MathText style={styles.transcript}>{problemPresentation(problemText)}</MathText>}
      </div>
    </div>
    {compact ? <LessonProblemHandle contentId={id} height={resize.height ?? 0}
      min={resize.min} max={resize.max} resize={resize.resize} label="Đổi chiều cao khung ảnh" /> : null}
  </div>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 4, padding: 4, marginBottom: 6, borderRadius: 12, backgroundColor: COLORS.surfaceSubdued },
  tab: { flex: 1, minHeight: 44, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activeTab: { backgroundColor: COLORS.primaryDark },
  tabText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primaryDark, textAlign: 'center' },
  activeText: { color: COLORS.surface },
  transcript: { padding: 12, color: COLORS.textPrimary, fontSize: 15, lineHeight: 24, fontFamily: FONTS.regular },
});
