import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import AutoFixHighOutlined from '@mui/icons-material/AutoFixHighOutlined';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlined from '@mui/icons-material/ErrorOutlineOutlined';
import type { RecomputeTokensResponse, SubmissionToken } from '../../types';

export interface MathColumnViewProps {
  expression?: string;
  tokens?: SubmissionToken[];
  validation?: { isValid?: boolean; diagnosisState?: string; reason?: string; errorColumnIndex?: number };
  onPreviewRecompute?: (corrections: { tokenId: string; value: string }[]) => Promise<RecomputeTokensResponse>;
  onCommitRecompute?: (corrections: { tokenId: string; value: string }[]) => Promise<RecomputeTokensResponse>;
  readOnly?: boolean;
}

export function MathColumnView({
  expression,
  tokens = [],
  validation,
  onPreviewRecompute,
  onCommitRecompute,
  readOnly = false,
}: MathColumnViewProps) {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<RecomputeTokensResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasTokens = Array.isArray(tokens) && tokens.length > 0;
  const rows = hasTokens
    ? Array.from(
        tokens.reduce((acc, tok) => {
          const rowIdx = typeof tok.row === 'number' ? tok.row : 0;
          const list = acc.get(rowIdx) || [];
          list.push(tok);
          acc.set(rowIdx, list);
          return acc;
        }, new Map<number, SubmissionToken[]>()),
      ).sort((a, b) => a[0] - b[0])
    : [];

  const buildCorrections = () =>
    tokens
      .filter((t) => edits[t.tokenId] !== undefined && edits[t.tokenId] !== t.value)
      .map((t) => ({ tokenId: t.tokenId, value: edits[t.tokenId] }));

  const corrections = buildCorrections();

  const handlePreview = async () => {
    if (!onPreviewRecompute || corrections.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await onPreviewRecompute(corrections);
      setPreview(res);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa kiểm chứng lại được phép tính.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!onCommitRecompute || corrections.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await onCommitRecompute(corrections);
      setPreview(res);
      setEdits({});
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu được chỉnh sửa chữ số.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: '14px', borderColor: '#E6E8F0' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#171A2E' }}>
          Phân tích cột tính dọc
        </Typography>
        {validation?.diagnosisState && (
          <Chip
            size="small"
            icon={validation.isValid ? <CheckCircleOutlined fontSize="small" /> : <ErrorOutlineOutlined fontSize="small" />}
            label={validation.isValid ? 'Đúng quy tắc cột dọc' : 'Sai quy tắc toán học'}
            color={validation.isValid ? 'success' : 'error'}
            variant="outlined"
          />
        )}
      </Box>

      {expression && (
        <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#F6F7FB', mb: 1.5, fontFamily: 'monospace', fontSize: '0.95rem', whiteSpace: 'pre-wrap' }}>
          {expression}
        </Box>
      )}

      {!hasTokens && (
        <Typography variant="body2" color="text.secondary">
          Chưa có dữ liệu từng chữ số cho bài làm này.
        </Typography>
      )}

      {hasTokens && (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {rows.map(([rowIdx, rowTokens]) => (
            <Box key={rowIdx} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
              <Typography variant="caption" sx={{ width: 64, color: '#5B6078', fontWeight: 600 }}>
                Dòng {rowIdx + 1}:
              </Typography>
              {rowTokens
                .slice()
                .sort((a, b) => (b.column ?? -1) - (a.column ?? -1))
                .map((tok) => {
                  const val = edits[tok.tokenId] ?? tok.value ?? '';
                  const isEarliestError =
                    typeof validation?.errorColumnIndex === 'number' &&
                    typeof tok.column === 'number' &&
                    tok.column === validation.errorColumnIndex;
                  const lowConfidence = Boolean(tok.ambiguity) || (typeof tok.confidence === 'number' && tok.confidence < 0.8);
                  return (
                    <TextField
                      key={tok.tokenId}
                      size="small"
                      disabled={readOnly}
                      value={val}
                      onChange={(e) => {
                        const v = e.target.value.slice(-1);
                        setEdits((prev) => ({ ...prev, [tok.tokenId]: v }));
                        setPreview(null);
                      }}
                      slotProps={{
                        htmlInput: {
                          maxLength: 1,
                          'aria-label': `Ký tự dòng ${rowIdx + 1} cột ${(tok.column ?? 0) + 1}`,
                          style: { textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, padding: '6px 0' },
                        },
                      }}
                      sx={{
                        width: 40,
                        '& .MuiOutlinedInput-root': {
                          bgcolor: isEarliestError ? '#FDE7E4' : lowConfidence ? '#FFF1C7' : '#FFFFFF',
                          '& fieldset': {
                            borderColor: isEarliestError ? '#D92D20' : lowConfidence ? '#D97706' : '#CBD5E1',
                          },
                        },
                      }}
                    />
                  );
                })}
            </Box>
          ))}

          <Typography variant="caption" sx={{ color: '#5B6078' }}>
            Ô vàng: chữ số AI chưa chắc chắn · Ô đỏ: cột sai đầu tiên (BR-01 không trừ điểm dây chuyền).
          </Typography>

          {!readOnly && corrections.length > 0 && (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
              {onPreviewRecompute && (
                <Button size="small" variant="outlined" startIcon={<AutoFixHighOutlined />} disabled={busy} onClick={handlePreview}>
                  Kiểm chứng thử ({corrections.length} sửa)
                </Button>
              )}
              {onCommitRecompute && (
                <Button size="small" variant="contained" disabled={busy} onClick={handleCommit}>
                  Lưu chữ số & tính lại
                </Button>
              )}
            </Box>
          )}
        </Box>
      )}

      {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}

      {preview && (
        <Alert severity={preview.committed ? 'success' : 'info'} sx={{ mt: 1.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {preview.committed ? 'Đã lưu chữ số & chạy lại bộ kiểm chứng:' : 'Xem trước kết quả sau khi sửa:'}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
            Trước: {preview.beforeExpression || '–'} → Sau: {preview.afterExpression || '–'}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            Trạng thái mới: {preview.status}
          </Typography>
        </Alert>
      )}
    </Paper>
  );
}
