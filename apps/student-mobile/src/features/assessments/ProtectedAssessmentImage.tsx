import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import { COLORS, FONTS } from '../../constants/theme';
import { fetchProtectedImageUri, type PublishedErrorAnnotation } from '../../services/api/studentExamApi';

interface Props {
  path: string;
  widthPx?: number;
  heightPx?: number;
  annotations?: PublishedErrorAnnotation[];
  activeAnnotationId?: string | null;
  onSelectAnnotation?: (annotation: PublishedErrorAnnotation) => void;
  accessibilityLabel?: string;
}

export function ProtectedAssessmentImage({
  path,
  widthPx,
  heightPx,
  annotations = [],
  activeAnnotationId,
  onSelectAnnotation,
  accessibilityLabel = 'Ảnh bài làm',
}: Props) {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setLoading(true);
    setFailed(false);

    void (async () => {
      try {
        const res = await fetchProtectedImageUri(path);
        if (cancelled) {
          if (res.isObjectUrl && typeof URL !== 'undefined') URL.revokeObjectURL(res.uri);
          return;
        }
        if (res.isObjectUrl) objectUrlToRevoke = res.uri;
        setImageUri(res.uri);
      } catch {
        if (!cancelled) {
          setImageUri(null);
          setFailed(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrlToRevoke && typeof URL !== 'undefined') {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [path]);

  const ratio = widthPx && heightPx && heightPx > 0 ? Math.max(0.4, Math.min(2.2, widthPx / heightPx)) : 4 / 3;

  if (loading) {
    return (
      <View style={[styles.frame, { aspectRatio: ratio }]} accessibilityLabel="Đang tải ảnh bài làm">
        <ActivityIndicator size="small" color={COLORS.primaryDark} />
        <Text style={styles.statusText}>Đang tải ảnh bài làm...</Text>
      </View>
    );
  }

  if (failed || !imageUri) {
    return (
      <View style={[styles.frame, { aspectRatio: ratio }]} accessibilityLabel="Không tải được ảnh bài làm">
        <Text style={styles.errorText}>Chưa tải được ảnh bài làm.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.imageWrapper, { aspectRatio: ratio }]} accessible accessibilityLabel={accessibilityLabel}>
      <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
      {annotations.map((ann, idx) => {
        const active = ann.annotationId === activeAnnotationId;
        const left = `${Math.max(0, Math.min(95, ann.x * 100))}%` as DimensionValue;
        const top = `${Math.max(0, Math.min(95, ann.y * 100))}%` as DimensionValue;
        const width = `${Math.max(4, Math.min(100 - ann.x * 100, ann.w * 100))}%` as DimensionValue;
        const height = `${Math.max(4, Math.min(100 - ann.y * 100, ann.h * 100))}%` as DimensionValue;
        return (
          <Pressable
            key={ann.annotationId}
            accessibilityRole="button"
            accessibilityLabel={`Ghi chú lỗi ${idx + 1}: ${ann.commentText}`}
            onPress={() => onSelectAnnotation?.(ann)}
            style={[
              styles.box,
              { left, top, width, height },
              active && styles.boxActive,
            ]}
          >
            <View style={[styles.badge, active && styles.badgeActive]}>
              <Text style={styles.badgeText}>{idx + 1}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubdued,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
  imageWrapper: {
    width: '100%',
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  statusText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  errorText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.errorText,
  },
  box: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#DC2626',
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
    borderRadius: 6,
  },
  boxActive: {
    borderColor: '#7C3AED',
    backgroundColor: 'rgba(124, 58, 237, 0.2)',
    borderWidth: 3,
  },
  badge: {
    position: 'absolute',
    top: -10,
    left: -2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeActive: {
    backgroundColor: '#7C3AED',
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: FONTS.extraBold,
    fontSize: 11,
  },
});
