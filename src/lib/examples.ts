import type { CareerLevel, FormState, Tone } from '../types'

export interface Example {
  label: string
  jobTitle: string
  company: string
  careerLevel: CareerLevel
  tone: Tone
  experience: string
}

/** 예시 채우기 — 실제로 흔한 지원 상황 두 가지(신입/경력). */
export const EXAMPLES: Record<CareerLevel, Example> = {
  신입: {
    label: '신입 예시',
    jobTitle: '프론트엔드 개발자',
    company: '토스',
    careerLevel: '신입',
    tone: '성과중심',
    experience: `대학교 4학년 때 4명 팀으로 중고 거래 앱을 만들었습니다. 저는 화면 개발과 상태 관리를 맡았고, React와 TypeScript를 처음 써 봤습니다.
처음에는 상품 목록이 자꾸 깜빡여서 사용자들이 불편해했는데, 원인을 찾아보니 목록을 다시 그리는 조건이 잘못돼 있었습니다. 조건을 정리하고 필요한 부분만 다시 그리게 고쳤더니 깜빡임이 사라졌습니다.
편의점 야간 아르바이트를 1년 했습니다. 손님이 몰리는 시간대에 계산 줄이 길어지면 먼저 대기 고객에게 안내하고, 재고가 떨어진 상품을 미리 채워 두는 식으로 순서를 정해 일했습니다.
팀 프로젝트에서는 회의록을 매번 정리해 공유했고, 발표 자료와 시연 영상을 제가 만들었습니다.`,
  },
  경력: {
    label: '경력 예시',
    jobTitle: '백엔드 개발자',
    company: '네이버',
    careerLevel: '경력',
    tone: '성과중심',
    experience: `쇼핑몰 결제 서버를 3년 운영했습니다. 결제 실패 알림이 하루 200건씩 올라와서 밤에도 확인해야 했습니다.
원인을 로그로 분류해 보니 대부분 일시적인 외부 통신 오류였습니다. 재시도 로직을 넣고 같은 원인의 알림을 묶어서 보내도록 바꿨습니다. 그 뒤로 장애 확인에 걸리던 시간이 30분에서 3분으로 줄었습니다.
결제 데이터 정합성을 맞추기 위해 주문·결제 테이블을 검증하는 야간 배치를 만들었고, 운영팀이 직접 돌릴 수 있도록 실행 가이드를 문서로 정리했습니다.
신규 입사자 2명의 온보딩을 맡아 결제 흐름을 설명하는 자료를 만들었고, 코드 리뷰 규칙도 정리했습니다.`,
  },
}

/** 직무별 빠른 예시 칩 — 누르면 직무·경력 구분·예시 경험이 한 번에 들어간다. */
export interface JobPreset {
  label: string
  jobTitle: string
  careerLevel: CareerLevel
  tone: Tone
  experience: string
}

export const JOB_PRESETS: JobPreset[] = [
  {
    label: '백엔드 개발',
    jobTitle: '백엔드 개발자',
    careerLevel: '경력',
    tone: '성과중심',
    experience: `쇼핑몰 주문·결제 API를 4년 개발하고 운영했습니다. 하루 주문이 몰리는 시간대에 응답이 3초까지 느려져 고객 문의가 늘었습니다.
원인을 확인해 보니 재고 확인 쿼리가 반복 호출되고 있었습니다. 조회 결과를 캐시하고 인덱스를 정리해 평균 응답 시간을 3초에서 0.4초로 줄였습니다.
배포 자동화가 없어 새벽에 수동으로 서버를 올렸는데, 배포 스크립트와 롤백 절차를 만들어 배포 시간을 40분에서 5분으로 줄였습니다.
주니어 2명의 코드 리뷰를 맡아 API 설계 규칙 문서를 만들고 팀에 정착시켰습니다.`,
  },
  {
    label: '마케터·기획',
    jobTitle: '퍼포먼스 마케터',
    careerLevel: '경력',
    tone: '성과중심',
    experience: `온라인 쇼핑몰에서 퍼포먼스 마케팅을 3년 담당했습니다. 월 광고 예산 3천만 원을 메타·구글·네이버에 나눠 운영했습니다.
처음에는 광고비만 늘고 구매 전환은 늘지 않았습니다. 유입 채널별 구매 전환을 나눠 보고, 전환이 낮은 소재를 매주 정리해 새 소재로 바꿨습니다. 그 결과 같은 예산에서 구매 전환이 두 배로 늘었습니다.
재구매율을 올리기 위해 구매 후 7일 안에 쓰는 쿠폰 흐름을 기획했고, 기획서와 랜딩 페이지 문구를 직접 작성했습니다.
월간 성과 보고서를 만들어 채널별 광고비와 전환을 정리했고, 팀 회의에서 다음 달 예산을 정하는 기준으로 썼습니다.`,
  },
  {
    label: '영업·고객관리',
    jobTitle: 'B2B 영업 담당자',
    careerLevel: '경력',
    tone: '진솔',
    experience: `기업용 소프트웨어를 중소기업에 판매하는 영업을 5년 했습니다. 전화와 방문으로 신규 고객을 만나고, 도입 상담과 계약까지 맡았습니다.
처음 1년은 계약으로 이어지지 않아 어려웠습니다. 고객이 무엇을 걱정하는지 상담 내용을 매번 정리해 보니, 가격보다 담당자 교육과 사후 지원에 대한 불안이 컸습니다. 도입 후 교육 일정과 담당자를 먼저 안내하는 자료를 만들어 상담에 활용했습니다.
그 뒤로 상담에서 계약으로 이어지는 비율이 높아졌고, 3년 차에는 담당 지역 매출이 전년보다 늘었습니다.
기존 고객 관리도 꾸준히 해서, 재계약 문의가 끊기지 않게 관리 대장을 직접 만들어 운영했습니다.`,
  },
  {
    label: '디자인',
    jobTitle: 'UI/UX 디자이너',
    careerLevel: '경력',
    tone: '성과중심',
    experience: `모바일 앱 UI/UX 디자인을 3년 했습니다. 피그마로 화면을 설계하고 개발팀에 전달하는 일을 맡았습니다.
앱 가입 화면에서 이탈이 많다는 이야기가 나와, 사용자가 어디서 멈추는지 화면 흐름을 하나씩 확인했습니다. 입력 항목이 많고 오류 안내가 늦게 나오는 것이 문제였습니다. 꼭 필요한 항목만 먼저 받고 나머지는 나중에 받는 흐름으로 바꿨습니다.
또 디자인 시스템이 없어 화면마다 버튼과 글자 크기가 달랐습니다. 색·글자·버튼 규칙을 문서로 정리해 개발팀과 함께 적용했습니다.
그 결과 새 화면을 만드는 시간이 줄었고, 화면마다 다르던 버튼 모양도 하나로 정리됐습니다.`,
  },
  {
    label: '일반 사무·행정',
    jobTitle: '총무·행정 담당자',
    careerLevel: '경력',
    tone: '깔끔',
    experience: `중견 제조 회사에서 총무·행정 업무를 6년 맡았습니다. 비품 구매, 사무실 관리, 임직원 지원, 행사 준비를 담당했습니다.
비품 구매 요청이 부서마다 메신저로 흩어져 있어, 같은 물건을 중복으로 사는 일이 있었습니다. 요청 양식을 하나로 만들고 월 1회 정리하는 일정을 정했습니다.
또 행사 준비 때마다 담당자가 바뀌면 처음부터 다시 했습니다. 행사별 준비 목록과 협력 업체 연락처를 문서로 정리해 두어, 누가 맡아도 같은 수준으로 진행할 수 있게 했습니다.
월말 정산 자료도 직접 만들어 경리팀에 넘겼고, 정산이 늦어지지 않도록 매주 금요일에 증빙을 확인하는 습관을 들였습니다.`,
  },
]

export const INITIAL_FORM: FormState = {
  jobTitle: '',
  company: '',
  careerLevel: '신입',
  tone: '성과중심',
  experience: '',
}

export function exampleFor(careerLevel: CareerLevel, tone?: Tone): FormState {
  const example = EXAMPLES[careerLevel] ?? EXAMPLES.신입
  return {
    jobTitle: example.jobTitle,
    company: example.company,
    careerLevel: example.careerLevel,
    tone: tone ?? example.tone,
    experience: example.experience,
  }
}

export function formForPreset(preset: JobPreset, company = ''): FormState {
  return {
    jobTitle: preset.jobTitle,
    company,
    careerLevel: preset.careerLevel,
    tone: preset.tone,
    experience: preset.experience,
  }
}
