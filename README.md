# AI 이력서·자소서 도우미 (v1.0.0)

지원 직무와 경험만 적으면 AI가 **이력서 한 줄 요약·핵심 역량 3가지**, **성과형 경력 문장**,
**자소서 3문항 초안**, **예상 면접 질문 5개와 답변 팁**을 만들어 주는 무료 웹 도구입니다.

- 라이브: https://kinam80.github.io/ai-resume-helper/
- 백엔드: `Kinam80/office-server-v2` 의 `routers/resume.py` → `https://api.hancum.com/api/resume/*`
- 버전: 화면 오른쪽 위 `v1.0.0` 배지 ↔ 서버 `GET /api/resume/health` 의 `version`

## 핵심 원칙 — 입력한 개인정보는 저장하지 않습니다

입력(직무·회사·경험 글)은 **요청 한 번을 처리하는 메모리 안에서만** 쓰이고 사라집니다.
서버는 DB·파일·로그에 남기지 않고, 로그에는 글자 수와 성공 여부만 적습니다.
그래서 새로고침하면 결과도 사라지므로, 필요한 부분은 복사하거나 PDF로 저장해야 합니다.

## 화면 구성

1. **초간단 입력** — 지원 직무(필수), 희망 회사(선택), 경력 구분(신입/경력), 문체(깔끔/성과중심/진솔),
   경험 입력창, **예시 채우기** 한 번 클릭.
2. **결과 카드** — ① 요약·핵심 역량 ② 성과형 경력 문장 ③ 자소서 3문항(직접 수정 + 공백 포함/제외 실시간 글자 수)
   ④ 면접 질문·답변 팁. 카드마다 **이 항목만 다시**로 그 항목만 재생성할 수 있습니다.
3. **내보내기** — 항목별 복사, 전체 복사, **인쇄/PDF 저장**(`@media print` 전용 이력서 레이아웃).

## 개발

```bash
npm install
npm run dev      # http://127.0.0.1:5173/ai-resume-helper/
npm test         # vitest (글자 수·복사·생성 흐름 28개)
npm run build    # tsc --noEmit && vite build → dist/
```

- API 주소는 `VITE_API_BASE` 로 바꿀 수 있습니다(기본 `https://api.hancum.com`).
- GitHub Pages 경로는 `base` 로 고정되어 있습니다(`/ai-resume-helper/`).
  나중에 `resume.hancum.com` 을 붙일 때는 `VITE_BASE=/ npm run build` 로 루트 빌드하면 됩니다.

## 배포

`main` 은 소스, `gh-pages` 는 빌드 결과(`dist/`)입니다.

```bash
npm run build
git checkout --orphan gh-pages
git rm -r --cached .
cp -r dist/. .
touch .nojekyll
git add -A && git commit -m "deploy: v1.0.0"
git push origin gh-pages
git checkout main
```

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/resume/health` | 준비 상태(키 존재 여부만), 버전, 지원 모드 |
| POST | `/api/resume/generate` | `job_title`, `company`, `career_level`, `tone`, `experience`, `mode` → 구조화 JSON |

`mode`: `all`(기본) · `summary` · `bullets` · `cover_letter` · `interview` — 카드 하나만 다시 만들 때 씁니다.
AI는 무료 Gemini → Groq 순으로 자동 폴백합니다. 실패하면 `503` + 한국어 `message` 를 돌려줍니다.

## 품질 안전장치 (v1.0.0)

- **지어낸 수치 경고**: 결과 문장에서 숫자를 뽑아 입력과 대조합니다. 입력에 없던 수치
  (예: AI가 만들어 낸 "가용성 99.9%")가 있으면 결과 위에 앰버 배너로 알려 줍니다.
  지우지는 않습니다 — 사람이 실제 수치로 고치거나 지우도록. (지원서에 거짓 수치가 들어가면 지원자가 손해)
- **자소서 글자 수**: 250자 미만은 "조금 짧습니다", 500자 초과는 "조금 깁니다"로 안내합니다.
- **부분 재생성**: 카드마다 `mode` 로 그 항목만 다시 만들어 토큰·무료 한도를 아낍니다.
