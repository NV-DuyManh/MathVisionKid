# Handwriting OCR

Use the [benchmark policy](HANDWRITING_BENCHMARK_GOVERNANCE.md) and [acceptance criteria](HANDWRITING_MODEL_V2_ACCEPTANCE_GATE.md) when reviewing a candidate. The [benchmark manifest](HANDWRITING_OCR_LOCKED_BENCHMARK_MANIFEST.json) and [dataset manifest](HANDWRITING_MODEL_V2_DATASET_MANIFEST.json) preserve the original inputs and hashes. Verification needs the six source images from revision `fded1238264638a77c738298152d1322d8142740` at their recorded paths. Keep them out of new commits. The eight-line segmentation test reads the same `OWNER_POEM_8_LINES.png` from `ai/runtime/tests/fixtures/ocr_eval/`.

For an Android run, follow the [checklist](OWNER_ANDROID_OCR_TEST_CHECKLIST.md) and copy the [results template](OWNER_ANDROID_OCR_RESULTS_TEMPLATE.md) into local storage.

## Historical provider configuration

[AI.HWTEXT.PROD.2C](https://github.com/NV-DuyManh/MathVisionKid/blob/b1cec20e66c0c8f440536de0ccac6c8d1810796f/reports/archive/ai_hwtext_prod_2c_gemini_multikey_pool_failover.md)

> SUPERSEDED BY AI.HWTEXT.PROD.2E — HISTORICAL RECORD ONLY — CURRENT GEMINI MODEL: gemini-3.6-flash
