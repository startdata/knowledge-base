# 05 개발 — 링크 모음

원본은 복사하지 않는다. 모두 로컬 문서다(`docs/`는 커밋하지 않음).

| 무엇 | 위치 |
|---|---|
| 리서치 | `docs/action-history/research.md` (2단계 절), `docs/disconnect-report/v2-조사메모-2026-12-07.md` |
| 계획 | `docs/action-history/plan-2.md` — 결정 1–24, Part A·B·C·D, 측정 장치 |
| 코드 리뷰 | `docs/action-history/review-plan2.md` (높음 0·중간 9·낮음 17, 결정 24로 반영) |
| 판별 실측 | `runs/be866-2-judge.py`, `runs/be866-2-judge-r3.json` (Part C 45/45, Part D 36/36) |
| 시나리오 벤치 | `runs/be866-2-bench-r2.json` (S19·S20·S24 3/3), `runs/be866-2-full-regress.json` (전체 회귀), `runs/be866-2-sp1-s23-{base,current}.json` (SP1·S23 배포 전·후 코드 비교) |
| 브랜치·커밋 | `feature/BE-866` — 6adc2a4(본 작업), 4e94812(상용 확인 후 수정, 결정 25) |
| PR·배포 | PR #485 머지(90b144d, 2026-12-09), Langfuse history-intent/main v2·disconnect-intent/main v2 업로드(이전 v1) |
| 상용 확인 질문 | `docs/action-history/post-deploy-check.md` (2단계 절 추가 예정) |
