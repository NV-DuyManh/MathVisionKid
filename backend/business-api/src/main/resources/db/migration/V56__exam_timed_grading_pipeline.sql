CREATE TABLE IF NOT EXISTS exam_periods (
    exam_period_id UUID PRIMARY KEY,
    creation_request_id UUID NULL,
    class_id UUID NOT NULL REFERENCES classrooms(class_id),
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id),
    title VARCHAR(255) NOT NULL,
    source_mode VARCHAR(32) NOT NULL CHECK (source_mode IN ('PAPER_EXAM', 'TIMED_HOMEWORK')),
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'CONFIRMED', 'ACTIVE', 'CLOSED')),
    published_spec_version INTEGER NULL,
    lock_tutor_during_work BOOLEAN NOT NULL DEFAULT FALSE,
    work_opens_at TIMESTAMP WITH TIME ZONE NULL,
    work_closes_at TIMESTAMP WITH TIME ZONE NULL,
    duration_minutes INTEGER NULL CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 480),
    upload_grace_minutes INTEGER NOT NULL DEFAULT 5 CHECK (upload_grace_minutes BETWEEN 0 AND 120),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_periods_teacher_req
    ON exam_periods (teacher_id, creation_request_id)
    WHERE creation_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exam_periods_teacher_created
    ON exam_periods (teacher_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exam_spec_versions (
    spec_version_id UUID PRIMARY KEY,
    exam_period_id UUID NOT NULL REFERENCES exam_periods(exam_period_id),
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'CONFIRMED')),
    has_variants BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed_by UUID NULL REFERENCES teachers(teacher_id),
    confirmed_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exam_spec_period_version UNIQUE (exam_period_id, version_number)
);

CREATE TABLE IF NOT EXISTS exam_source_assets (
    asset_id UUID PRIMARY KEY,
    spec_version_id UUID NOT NULL REFERENCES exam_spec_versions(spec_version_id),
    asset_role VARCHAR(32) NOT NULL CHECK (asset_role IN ('PROMPT_DOC', 'ANSWER_KEY_DOC', 'PAPER_PAGE')),
    variant_code VARCHAR(16) NOT NULL DEFAULT 'DEFAULT',
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size >= 0),
    storage_key VARCHAR(512) NOT NULL,
    sha256 VARCHAR(64) NOT NULL,
    page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 1),
    parse_status VARCHAR(32) NOT NULL DEFAULT 'PARSED' CHECK (parse_status IN ('PENDING', 'PARSED', 'NEEDS_CONFIRMATION', 'FAILED')),
    extracted_draft_json TEXT NULL,
    discrepancies_json TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_source_pages (
    source_page_id UUID PRIMARY KEY,
    asset_id UUID NOT NULL REFERENCES exam_source_assets(asset_id),
    spec_version_id UUID NOT NULL REFERENCES exam_spec_versions(spec_version_id),
    asset_role VARCHAR(32) NOT NULL CHECK (asset_role IN ('PROMPT_DOC', 'ANSWER_KEY_DOC', 'PAPER_PAGE')),
    variant_code VARCHAR(16) NOT NULL DEFAULT 'DEFAULT',
    page_index INTEGER NOT NULL CHECK (page_index >= 1),
    storage_key VARCHAR(512) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size >= 0),
    width_px INTEGER NOT NULL CHECK (width_px >= 1),
    height_px INTEGER NOT NULL CHECK (height_px >= 1),
    extracted_text TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exam_source_pages_spec
    ON exam_source_pages (spec_version_id, asset_role, variant_code, page_index);

CREATE TABLE IF NOT EXISTS exam_questions (
    question_id UUID PRIMARY KEY,
    spec_version_id UUID NOT NULL REFERENCES exam_spec_versions(spec_version_id),
    question_code VARCHAR(64) NOT NULL,
    display_order INTEGER NOT NULL CHECK (display_order >= 1),
    variant_code VARCHAR(16) NOT NULL DEFAULT 'DEFAULT',
    prompt_text TEXT NOT NULL,
    normalized_expression VARCHAR(255) NULL,
    reference_answer VARCHAR(255) NULL,
    max_score NUMERIC(8, 2) NOT NULL CHECK (max_score > 0),
    criteria_json TEXT NOT NULL DEFAULT '[]',
    template_region_json TEXT NULL,
    discrepancy_note TEXT NULL,
    discrepancy_resolved BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exam_question_spec_variant_code UNIQUE (spec_version_id, variant_code, question_code)
);

CREATE TABLE IF NOT EXISTS rubric_rules (
    rule_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id),
    exam_period_id UUID NULL REFERENCES exam_periods(exam_period_id),
    question_code VARCHAR(64) NULL,
    rule_version INTEGER NOT NULL DEFAULT 1 CHECK (rule_version >= 1),
    title VARCHAR(255) NOT NULL,
    condition_spec_json TEXT NOT NULL DEFAULT '{}',
    step_criteria_json TEXT NOT NULL DEFAULT '[]',
    target_score NUMERIC(8, 2) NULL CHECK (target_score IS NULL OR target_score >= 0),
    source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('OCR_FIX', 'SINGLE_ADJUSTMENT', 'TEACHER_RULE')),
    scope_type VARCHAR(32) NOT NULL CHECK (scope_type IN ('SINGLE_QUESTION', 'SELECTED_SUBMISSIONS', 'FUTURE_MATCHING')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    confirmed_by UUID NOT NULL REFERENCES teachers(teacher_id),
    confirmed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rubric_rules_teacher
    ON rubric_rules (teacher_id, active, confirmed_at DESC);

CREATE TABLE IF NOT EXISTS timed_student_overrides (
    override_id UUID PRIMARY KEY,
    exam_period_id UUID NOT NULL REFERENCES exam_periods(exam_period_id),
    student_id UUID NOT NULL REFERENCES students(student_id),
    extra_duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (extra_duration_minutes >= 0),
    custom_work_closes_at TIMESTAMP WITH TIME ZONE NULL,
    custom_upload_grace_minutes INTEGER NULL CHECK (custom_upload_grace_minutes IS NULL OR custom_upload_grace_minutes >= 0),
    extra_submit_until TIMESTAMP WITH TIME ZONE NULL,
    reason TEXT NULL,
    granted_by UUID NOT NULL REFERENCES teachers(teacher_id),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_timed_override_period_student UNIQUE (exam_period_id, student_id)
);

CREATE TABLE IF NOT EXISTS timed_attempts (
    attempt_id UUID PRIMARY KEY,
    exam_period_id UUID NOT NULL REFERENCES exam_periods(exam_period_id),
    spec_version_id UUID NOT NULL REFERENCES exam_spec_versions(spec_version_id),
    student_id UUID NOT NULL REFERENCES students(student_id),
    variant_code VARCHAR(16) NOT NULL DEFAULT 'DEFAULT',
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    work_ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    submit_ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    tutor_locked BOOLEAN NOT NULL DEFAULT FALSE,
    submitted_at TIMESTAMP WITH TIME ZONE NULL,
    receipt_code VARCHAR(64) NULL,
    submit_request_id UUID NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'UPLOAD_WINDOW', 'SUBMITTED', 'EXPIRED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_timed_attempts_period_student UNIQUE (exam_period_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_timed_attempts_student_status
    ON timed_attempts (student_id, status, work_ends_at);

CREATE TABLE IF NOT EXISTS exam_submissions (
    exam_submission_id UUID PRIMARY KEY,
    exam_period_id UUID NOT NULL REFERENCES exam_periods(exam_period_id),
    spec_version_id UUID NOT NULL REFERENCES exam_spec_versions(spec_version_id),
    student_id UUID NULL REFERENCES students(student_id),
    attempt_id UUID NULL REFERENCES timed_attempts(attempt_id),
    source_channel VARCHAR(32) NOT NULL CHECK (source_channel IN ('TEACHER_PAPER_UPLOAD', 'STUDENT_TIMED_UPLOAD')),
    variant_code VARCHAR(16) NOT NULL DEFAULT 'DEFAULT',
    status VARCHAR(32) NOT NULL DEFAULT 'ABSENT_NO_PAPER' CHECK (
        status IN ('ABSENT_NO_PAPER', 'UNASSIGNED_EXCEPTION', 'UPLOADED', 'ANALYZING', 'NEEDS_REVIEW', 'FINALIZED', 'PUBLISHED')
    ),
    exception_reason VARCHAR(255) NULL,
    current_published_version_id UUID NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_submissions_period_student
    ON exam_submissions (exam_period_id, student_id)
    WHERE student_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exam_submissions_period_status
    ON exam_submissions (exam_period_id, status);

CREATE TABLE IF NOT EXISTS exam_submission_pages (
    page_id UUID PRIMARY KEY,
    exam_submission_id UUID NOT NULL REFERENCES exam_submissions(exam_submission_id),
    exam_period_id UUID NOT NULL REFERENCES exam_periods(exam_period_id),
    page_version INTEGER NOT NULL DEFAULT 1 CHECK (page_version >= 1),
    page_order INTEGER NOT NULL DEFAULT 1 CHECK (page_order >= 1),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    storage_key VARCHAR(512) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size >= 0),
    sha256 VARCHAR(64) NOT NULL,
    orientation_deg INTEGER NOT NULL DEFAULT 0,
    width_px INTEGER NOT NULL CHECK (width_px >= 1),
    height_px INTEGER NOT NULL CHECK (height_px >= 1),
    detected_student_code VARCHAR(64) NULL,
    detected_variant_code VARCHAR(16) NULL,
    match_confidence NUMERIC(5, 4) NULL,
    exception_flag VARCHAR(64) NULL,
    uploaded_by_role VARCHAR(24) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exam_submission_pages_sub_active
    ON exam_submission_pages (exam_submission_id, is_active, page_order);

CREATE TABLE IF NOT EXISTS exam_question_grades (
    question_grade_id UUID PRIMARY KEY,
    exam_submission_id UUID NOT NULL REFERENCES exam_submissions(exam_submission_id),
    question_id UUID NOT NULL REFERENCES exam_questions(question_id),
    ocr_transcript TEXT NULL,
    ai_proposed_score NUMERIC(8, 2) NULL CHECK (ai_proposed_score IS NULL OR ai_proposed_score >= 0),
    ai_status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (
        ai_status IN ('PENDING', 'MATCHED', 'NEEDS_QUESTION_CHECK', 'UNREADABLE', 'OUT_OF_SCOPE', 'AI_ERROR')
    ),
    ai_job_id UUID NULL,
    ai_reason TEXT NULL,
    teacher_score NUMERIC(8, 2) NULL CHECK (teacher_score IS NULL OR teacher_score >= 0),
    teacher_criteria_scores_json TEXT NOT NULL DEFAULT '[]',
    teacher_comment TEXT NULL,
    applied_rubric_rule_id UUID NULL REFERENCES rubric_rules(rule_id),
    applied_rubric_version INTEGER NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'NEEDS_QUESTION_CHECK', 'AI_PROPOSED', 'GRADED', 'MANUAL_REQUIRED')
    ),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exam_question_grade_sub_q UNIQUE (exam_submission_id, question_id)
);

CREATE TABLE IF NOT EXISTS exam_error_annotations (
    annotation_id UUID PRIMARY KEY,
    exam_submission_id UUID NOT NULL REFERENCES exam_submissions(exam_submission_id),
    question_id UUID NOT NULL REFERENCES exam_questions(question_id),
    page_id UUID NOT NULL REFERENCES exam_submission_pages(page_id),
    page_version INTEGER NOT NULL CHECK (page_version >= 1),
    bbox_x NUMERIC(7, 5) NOT NULL CHECK (bbox_x >= 0 AND bbox_x <= 1),
    bbox_y NUMERIC(7, 5) NOT NULL CHECK (bbox_y >= 0 AND bbox_y <= 1),
    bbox_w NUMERIC(7, 5) NOT NULL CHECK (bbox_w > 0 AND bbox_w <= 1),
    bbox_h NUMERIC(7, 5) NOT NULL CHECK (bbox_h > 0 AND bbox_h <= 1),
    comment_text TEXT NOT NULL,
    source_type VARCHAR(24) NOT NULL CHECK (source_type IN ('AI', 'TEACHER')),
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exam_error_annotations_sub_page
    ON exam_error_annotations (exam_submission_id, page_id, page_version, deleted);

CREATE TABLE IF NOT EXISTS exam_grade_versions (
    grade_version_id UUID PRIMARY KEY,
    exam_submission_id UUID NOT NULL REFERENCES exam_submissions(exam_submission_id),
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version >= 1),
    total_score NUMERIC(8, 2) NOT NULL CHECK (total_score >= 0),
    max_score NUMERIC(8, 2) NOT NULL CHECK (max_score > 0),
    question_scores_snapshot_json TEXT NOT NULL,
    general_comment TEXT NULL,
    reason TEXT NULL,
    edit_classification VARCHAR(32) NOT NULL CHECK (
        edit_classification IN ('INITIAL_FINALIZE', 'OCR_FIX', 'SINGLE_ADJUSTMENT', 'RUBRIC_REGRADE', 'RECHECK_RESPONSE', 'COMMENT_ONLY')
    ),
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    published_at TIMESTAMP WITH TIME ZONE NULL,
    created_by UUID NOT NULL REFERENCES teachers(teacher_id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exam_grade_version_num UNIQUE (exam_submission_id, version_number)
);

CREATE TABLE IF NOT EXISTS grade_recheck_requests (
    recheck_id UUID PRIMARY KEY,
    exam_submission_id UUID NOT NULL REFERENCES exam_submissions(exam_submission_id),
    published_grade_version_id UUID NOT NULL REFERENCES exam_grade_versions(grade_version_id),
    question_id UUID NULL REFERENCES exam_questions(question_id),
    student_id UUID NOT NULL REFERENCES students(student_id),
    request_id UUID NULL,
    reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'REVIEWING', 'RESOLVED')),
    teacher_response TEXT NULL,
    resolved_grade_version_id UUID NULL REFERENCES exam_grade_versions(grade_version_id),
    before_score NUMERIC(8, 2) NULL,
    after_score NUMERIC(8, 2) NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_recheck_open_target
    ON grade_recheck_requests (exam_submission_id, COALESCE(question_id, '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE status IN ('SUBMITTED', 'REVIEWING');

CREATE TABLE IF NOT EXISTS exam_ai_jobs (
    job_id UUID PRIMARY KEY,
    exam_period_id UUID NOT NULL REFERENCES exam_periods(exam_period_id),
    exam_submission_id UUID NULL REFERENCES exam_submissions(exam_submission_id),
    question_id UUID NULL REFERENCES exam_questions(question_id),
    page_id UUID NULL REFERENCES exam_submission_pages(page_id),
    page_version INTEGER NULL,
    spec_version_id UUID NOT NULL REFERENCES exam_spec_versions(spec_version_id),
    job_type VARCHAR(32) NOT NULL CHECK (job_type IN ('DOC_PARSE', 'PAGE_CLASSIFY', 'QUESTION_GRADE')),
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'QUEUED', 'COMPLETED', 'FAILED', 'SUPERSEDED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE NULL
);

CREATE TABLE IF NOT EXISTS exam_idempotency_records (
    idempotency_id UUID PRIMARY KEY,
    actor_id UUID NOT NULL,
    action_type VARCHAR(64) NOT NULL,
    operation_key VARCHAR(128) NOT NULL,
    payload_hash VARCHAR(64) NOT NULL,
    status_code INTEGER NOT NULL,
    response_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exam_idempotency_actor_action_key UNIQUE (actor_id, action_type, operation_key)
);
