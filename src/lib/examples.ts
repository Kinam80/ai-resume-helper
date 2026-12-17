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
