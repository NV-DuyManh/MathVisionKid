package com.mathvisionkids.api.report;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher/reports")
@Tag(name = "Teacher Reports", description = "Thống kê tiến độ, ma trận học sinh × chủ đề, cảnh báo sớm và xuất báo cáo không kèm ảnh gốc")
public class TeacherReportController {

    private final TeacherReportService reportService;

    public TeacherReportController(TeacherReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping
    @Operation(summary = "Báo cáo học tập tổng hợp và cảnh báo sớm")
    public ResponseEntity<TeacherReportService.ReportsResponseDto> getReports(
            Principal principal,
            @RequestParam(required = false) UUID classId,
            @RequestParam(required = false, defaultValue = "30d") String range) {
        return ResponseEntity.ok(reportService.getReports(principal.getName(), classId, range));
    }

    @GetMapping("/export.csv")
    @Operation(summary = "Xuất báo cáo CSV không chứa ảnh gốc học sinh (có ghi nhận audit log)")
    public ResponseEntity<byte[]> exportCsv(
            Principal principal,
            @RequestParam(required = false) UUID classId,
            @RequestParam(required = false, defaultValue = "30d") String range) {
        byte[] csv = reportService.exportCsv(principal.getName(), classId, range);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"mathvision-teacher-report.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/students/{studentId}/export-summary")
    @Operation(summary = "Dữ liệu bản tóm tắt in PDF từng học sinh (không kèm ảnh gốc học sinh)")
    public ResponseEntity<TeacherReportService.PrintableStudentSummaryDto> exportStudentSummary(
            Principal principal,
            @PathVariable UUID studentId) {
        return ResponseEntity.ok(reportService.exportStudentPrintableSummary(principal.getName(), studentId));
    }
}
