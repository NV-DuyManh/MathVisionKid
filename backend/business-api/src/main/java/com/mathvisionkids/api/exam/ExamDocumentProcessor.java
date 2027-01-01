package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.common.ApiException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.security.MessageDigest;
import java.util.*;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class ExamDocumentProcessor {
    public static final long MAX_FILE_BYTES = 10L * 1024 * 1024;
    public static final int MAX_PDF_PAGES = 30;
    public static final int MAX_DIMENSION_PX = 6000;
    public static final long MAX_PIXEL_COUNT = 24_000_000L;

    private static final Pattern ARITH_PATTERN = Pattern.compile("(\\d{1,6})\\s*([+\\-−])\\s*(\\d{1,6})(?:\\s*=\\s*(\\d{1,7}))?");
    private static final Pattern QUESTION_HEADER_PATTERN = Pattern.compile("(?i)(?:câu|cau|bài|bai)\\s*(\\d+)\\s*[:.)-]?");
    private static final Pattern VARIANT_PATTERN = Pattern.compile("(?i)(?:mã\\s*đề|ma\\s*de)\\s*[:\\-]?\\s*([A-Z0-9]{1,8})");
    private static final Pattern SCORE_PATTERN = Pattern.compile("(?i)(\\d+(?:[.,]\\d+)?)\\s*điểm");

    public record NormalizedPage(
            int pageIndex,
            byte[] pngOrJpegBytes,
            String contentType,
            int widthPx,
            int heightPx,
            String sha256,
            String extractedText,
            boolean blurryRisk
    ) {}

    public record ExtractedQuestionDraft(
            String questionCode,
            int displayOrder,
            String variantCode,
            String promptText,
            String normalizedExpression,
            String referenceAnswer,
            BigDecimal maxScore,
            String discrepancyNote,
            boolean discrepancyResolved
    ) {}

    public List<NormalizedPage> ingestDocumentOrImage(byte[] rawBytes, String originalFilename, String declaredMime, int extraRotateDeg) {
        if (rawBytes == null || rawBytes.length == 0) {
            throw new ApiException("EMPTY_FILE", "Tệp rỗng không có nội dung.", HttpStatus.BAD_REQUEST);
        }
        if (rawBytes.length > MAX_FILE_BYTES) {
            throw new ApiException("FILE_TOO_LARGE", "Tệp vượt quá giới hạn 10 MB.", HttpStatus.PAYLOAD_TOO_LARGE);
        }

        if (isPdf(rawBytes)) {
            return splitPdfSafely(rawBytes);
        }

        String normalizedMime = detectSafeImageMime(rawBytes, declaredMime, originalFilename);
        NormalizedPage normalized = normalizeSingleImage(rawBytes, normalizedMime, 1, "", extraRotateDeg);
        return List.of(normalized);
    }

    public NormalizedPage normalizeSingleImage(byte[] rawBytes, String targetMime, int pageIndex, String extractedText, int extraRotateDeg) {
        try {
            int exifOrientation = "image/jpeg".equals(targetMime) ? readJpegExifOrientation(rawBytes) : 1;
            BufferedImage src = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (src == null) {
                throw new ApiException("CORRUPT_IMAGE", "Không đọc được dữ liệu ảnh hợp lệ.", HttpStatus.UNPROCESSABLE_ENTITY);
            }
            if (src.getWidth() > MAX_DIMENSION_PX || src.getHeight() > MAX_DIMENSION_PX
                    || (long) src.getWidth() * src.getHeight() > MAX_PIXEL_COUNT) {
                throw new ApiException("IMAGE_PIXEL_LIMIT", "Kích thước pixel ảnh vượt ngưỡng cho phép.", HttpStatus.BAD_REQUEST);
            }

            BufferedImage upright = applyOrientation(src, exifOrientation, extraRotateDeg);
            // Re-encode into clean RGB image so all EXIF/GPS/device metadata is stripped cleanly
            BufferedImage cleanRgb = new BufferedImage(upright.getWidth(), upright.getHeight(), BufferedImage.TYPE_INT_RGB);
            Graphics2D g = cleanRgb.createGraphics();
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, upright.getWidth(), upright.getHeight());
            g.drawImage(upright, 0, 0, null);
            g.dispose();

            String format = "image/png".equals(targetMime) ? "png" : "jpg";
            String outMime = "png".equals(format) ? "image/png" : "image/jpeg";
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            ImageIO.write(cleanRgb, format, baos);
            byte[] cleanBytes = baos.toByteArray();
            boolean blurry = estimateBlurryRisk(cleanRgb);
            return new NormalizedPage(pageIndex, cleanBytes, outMime, cleanRgb.getWidth(), cleanRgb.getHeight(),
                    sha256(cleanBytes), extractedText, blurry);
        } catch (ApiException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new ApiException("IMAGE_PROCESSING_ERROR", "Không xử lý được tệp ảnh.", HttpStatus.UNPROCESSABLE_ENTITY);
        }
    }

    public List<NormalizedPage> splitPdfSafely(byte[] pdfBytes) {
        try (var data = new RandomAccessReadBuffer(pdfBytes);
             var document = Loader.loadPDF(data, IOUtils.createTempFileOnlyStreamCache())) {
            if (document.isEncrypted()) {
                throw new ApiException("PDF_ENCRYPTED", "Không hỗ trợ PDF có mật khẩu.", HttpStatus.UNPROCESSABLE_ENTITY);
            }
            int totalPages = document.getNumberOfPages();
            if (totalPages < 1 || totalPages > MAX_PDF_PAGES) {
                throw new ApiException("PDF_PAGE_LIMIT", "PDF cần có từ 1 đến 30 trang.", HttpStatus.BAD_REQUEST);
            }
            var renderer = new PDFRenderer(document);
            renderer.setSubsamplingAllowed(true);
            var textStripper = new PDFTextStripper();
            textStripper.setSortByPosition(true);
            List<NormalizedPage> pages = new ArrayList<>(totalPages);
            long outputBytes = 0;
            for (int index = 0; index < totalPages; index++) {
                var box = document.getPage(index).getCropBox();
                float longestSide = Math.max(box.getWidth(), box.getHeight());
                if (!(box.getWidth() > 0 && box.getHeight() > 0 && Float.isFinite(longestSide))) {
                    throw new IOException("Invalid PDF page dimensions");
                }
                float scale = Math.min(2f, 1600f / longestSide);
                BufferedImage rendered = renderer.renderImage(index, scale);
                int pageNumber = index + 1;
                textStripper.setStartPage(pageNumber);
                textStripper.setEndPage(pageNumber);
                String pageText = textStripper.getText(document).strip();
                ByteArrayOutputStream encoded = new ByteArrayOutputStream();
                if (!ImageIO.write(rendered, "png", encoded)) throw new IOException("PNG encoding unavailable");
                outputBytes += encoded.size();
                if (outputBytes > 4 * MAX_FILE_BYTES) {
                    throw new ApiException("PDF_RENDER_LIMIT", "Ảnh các trang PDF vượt giới hạn xử lý.", HttpStatus.PAYLOAD_TOO_LARGE);
                }
                byte[] png = encoded.toByteArray();
                pages.add(new NormalizedPage(pageNumber, png, "image/png", rendered.getWidth(), rendered.getHeight(),
                        sha256(png), pageText, estimateBlurryRisk(rendered)));
            }
            return pages;
        } catch (InvalidPasswordException encrypted) {
            throw new ApiException("PDF_ENCRYPTED", "Không hỗ trợ PDF có mật khẩu.", HttpStatus.UNPROCESSABLE_ENTITY);
        } catch (IOException malformed) {
            throw new ApiException("CORRUPT_PDF", "Không đọc được tài liệu PDF.", HttpStatus.UNPROCESSABLE_ENTITY);
        }
    }

    public List<ExtractedQuestionDraft> extractDraftQuestions(String promptText, String answerKeyText) {
        String combinedPrompt = promptText == null ? "" : promptText;
        String combinedKey = answerKeyText == null ? "" : answerKeyText;

        Map<String, String> keyAnswersByQ = parseAnswerLines(combinedKey);
        List<ExtractedQuestionDraft> drafts = new ArrayList<>();
        String activeVariant = detectVariant(combinedPrompt, "DEFAULT");
        int order = 0;

        for (String rawLine : combinedPrompt.split("\\R+")) {
            String line = rawLine.trim();
            if (line.isEmpty()) continue;
            String v = detectVariant(line, activeVariant);
            if (!v.equals(activeVariant)) {
                activeVariant = v;
            }
            Matcher qm = QUESTION_HEADER_PATTERN.matcher(line);
            Matcher am = ARITH_PATTERN.matcher(line);
            if (qm.find() || am.find()) {
                order++;
                String qNum = QUESTION_HEADER_PATTERN.matcher(line).find()
                        ? extractFirstGroup(QUESTION_HEADER_PATTERN, line)
                        : String.valueOf(order);
                String qCode = "Q" + qNum;
                String expr = null;
                String computed = null;
                Matcher arith = ARITH_PATTERN.matcher(line);
                if (arith.find()) {
                    String a = arith.group(1);
                    String op = arith.group(2).equals("−") ? "-" : arith.group(2);
                    String b = arith.group(3);
                    expr = a + " " + op + " " + b;
                    long valA = Long.parseLong(a);
                    long valB = Long.parseLong(b);
                    computed = String.valueOf("+".equals(op) ? valA + valB : valA - valB);
                }
                String keyVal = keyAnswersByQ.getOrDefault(activeVariant + ":" + qCode,
                        keyAnswersByQ.getOrDefault("DEFAULT:" + qCode, null));
                String refAns = keyVal != null ? keyVal : computed;
                String discrepancyNote = null;
                boolean resolved = true;
                if (computed != null && keyVal != null && !computed.equals(keyVal.trim())) {
                    discrepancyNote = "Đáp án tài liệu ghi " + keyVal + " nhưng phép tính " + expr + " = " + computed + ". Cô cần xác nhận.";
                    resolved = false;
                }
                BigDecimal maxScore = extractScore(line);
                drafts.add(new ExtractedQuestionDraft(qCode, order, activeVariant, line, expr, refAns,
                        maxScore, discrepancyNote, resolved));
            }
        }
        return drafts;
    }

    private Map<String, String> parseAnswerLines(String text) {
        Map<String, String> map = new HashMap<>();
        String activeVariant = "DEFAULT";
        for (String rawLine : text.split("\\R+")) {
            String line = rawLine.trim();
            if (line.isEmpty()) continue;
            activeVariant = detectVariant(line, activeVariant);
            Matcher qm = QUESTION_HEADER_PATTERN.matcher(line);
            if (qm.find()) {
                String qCode = "Q" + qm.group(1);
                String after = line.substring(qm.end()).trim();
                Matcher eq = Pattern.compile("(?:=|đáp án|kết quả)?\\s*[:=]?\\s*(-?\\d+(?:[.,]\\d+)?)\\s*$", Pattern.CASE_INSENSITIVE).matcher(after);
                if (eq.find()) {
                    map.put(activeVariant + ":" + qCode, eq.group(1).replace(',', '.'));
                }
            }
        }
        return map;
    }

    private String detectVariant(String text, String fallback) {
        Matcher m = VARIANT_PATTERN.matcher(text);
        return m.find() ? m.group(1).toUpperCase(Locale.ROOT) : fallback;
    }

    private BigDecimal extractScore(String text) {
        Matcher m = SCORE_PATTERN.matcher(text);
        if (m.find()) {
            try {
                BigDecimal val = new BigDecimal(m.group(1).replace(',', '.'));
                if (val.compareTo(BigDecimal.ZERO) > 0 && val.compareTo(new BigDecimal("100")) <= 0) {
                    return val;
                }
            } catch (NumberFormatException ignored) {}
        }
        return new BigDecimal("2.00");
    }

    private String extractFirstGroup(Pattern p, String input) {
        Matcher m = p.matcher(input);
        return m.find() ? m.group(1) : "1";
    }

    private boolean estimateBlurryRisk(BufferedImage img) {
        int w = img.getWidth();
        int h = img.getHeight();
        if (w < 120 || h < 120) return true;
        long edgeSum = 0;
        long samples = 0;
        int stepX = Math.max(1, w / 80);
        int stepY = Math.max(1, h / 80);
        for (int y = stepY; y < h - stepY; y += stepY) {
            for (int x = stepX; x < w - stepX; x += stepX) {
                int c0 = img.getRGB(x, y) & 0xFF;
                int c1 = img.getRGB(x + stepX, y) & 0xFF;
                int c2 = img.getRGB(x, y + stepY) & 0xFF;
                edgeSum += Math.abs(c0 - c1) + Math.abs(c0 - c2);
                samples++;
            }
        }
        double avgGradient = samples == 0 ? 0 : (double) edgeSum / samples;
        return avgGradient < 1.2;
    }

    public String detectSafeImageMime(byte[] bytes, String declaredMime, String filename) {
        if (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (bytes.length >= 8 && (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G') {
            return "image/png";
        }
        throw new ApiException("UNSUPPORTED_MEDIA_TYPE",
                "Chỉ hỗ trợ tệp PDF, JPEG hoặc PNG hợp lệ (" + (filename != null ? filename : declaredMime) + ").",
                HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }

    public boolean isPdf(byte[] bytes) {
        return bytes.length >= 5 && bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-';
    }

    public String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception ex) {
            return UUID.randomUUID().toString().replace("-", "");
        }
    }

    private BufferedImage applyOrientation(BufferedImage src, int exifOrientation, int extraRotateDeg) {
        int rotate = ((extraRotateDeg % 360) + 360) % 360;
        int exifDeg = switch (exifOrientation) {
            case 6 -> 90;
            case 3 -> 180;
            case 8 -> 270;
            default -> 0;
        };
        int totalDeg = (rotate + exifDeg) % 360;
        if (totalDeg == 0) return src;

        int w = src.getWidth();
        int h = src.getHeight();
        int newW = (totalDeg == 90 || totalDeg == 270) ? h : w;
        int newH = (totalDeg == 90 || totalDeg == 270) ? w : h;
        BufferedImage dest = new BufferedImage(newW, newH, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = dest.createGraphics();
        AffineTransform at = new AffineTransform();
        at.translate(newW / 2.0, newH / 2.0);
        at.rotate(Math.toRadians(totalDeg));
        at.translate(-w / 2.0, -h / 2.0);
        g.drawImage(src, at, null);
        g.dispose();
        return dest;
    }

    private int readJpegExifOrientation(byte[] jpeg) {
        if (jpeg.length < 12) return 1;
        int offset = 2;
        while (offset + 4 < jpeg.length) {
            if ((jpeg[offset] & 0xFF) != 0xFF) break;
            int marker = jpeg[offset + 1] & 0xFF;
            if (marker == 0xD9 || marker == 0xDA) break;
            int segLen = ((jpeg[offset + 2] & 0xFF) << 8) | (jpeg[offset + 3] & 0xFF);
            if (segLen < 2 || offset + 2 + segLen > jpeg.length) break;
            if (marker == 0xE1 && segLen > 14
                    && jpeg[offset + 4] == 'E' && jpeg[offset + 5] == 'x' && jpeg[offset + 6] == 'i' && jpeg[offset + 7] == 'f') {
                int tiffStart = offset + 10;
                boolean little = jpeg[tiffStart] == 'I' && jpeg[tiffStart + 1] == 'I';
                int ifdOffset = readInt32(jpeg, tiffStart + 4, little);
                int dirStart = tiffStart + ifdOffset;
                if (dirStart + 2 <= offset + 2 + segLen) {
                    int entries = readUInt16(jpeg, dirStart, little);
                    for (int i = 0; i < entries; i++) {
                        int entry = dirStart + 2 + i * 12;
                        if (entry + 12 > offset + 2 + segLen) break;
                        int tag = readUInt16(jpeg, entry, little);
                        if (tag == 0x0112) {
                            return readUInt16(jpeg, entry + 8, little);
                        }
                    }
                }
            }
            offset += 2 + segLen;
        }
        return 1;
    }

    private int readUInt16(byte[] b, int off, boolean little) {
        if (off + 1 >= b.length) return 1;
        return little
                ? ((b[off] & 0xFF) | ((b[off + 1] & 0xFF) << 8))
                : (((b[off] & 0xFF) << 8) | (b[off + 1] & 0xFF));
    }

    private int readInt32(byte[] b, int off, boolean little) {
        if (off + 3 >= b.length) return 0;
        return little
                ? ((b[off] & 0xFF) | ((b[off + 1] & 0xFF) << 8) | ((b[off + 2] & 0xFF) << 16) | ((b[off + 3] & 0xFF) << 24))
                : (((b[off] & 0xFF) << 24) | ((b[off + 1] & 0xFF) << 16) | ((b[off + 2] & 0xFF) << 8) | (b[off + 3] & 0xFF));
    }
}
