/**
 * 안전한 병원 만들기: 혈액 및 체액의 위험 행동을 찾아라!
 * ---------------------------------------------------------
 * [관리자 설정 파일]
 * 1) appsScriptUrl: 구글 스프레드시트 연동용 Google Apps Script 웹 앱 URL
 * 2) themes: 그림체(테마 A / 테마 B) 이름과 테마별 병원 조감도 이미지 경로
 * 3) zones: 5개 구역의 힌트·피드백과 테마별 이미지 경로·조감도 핀 위치·정답 좌표(x%, y%, radius%)
 *
 * ※ 실제 일러스트로 교체한 뒤 좌표 찾는 방법:
 *    접속 주소 뒤에 ?debug=true 를 붙여 접속한 뒤 원하는 테마를 선택하면
 *    (예: index.html?debug=true)
 *    이미지 클릭 시 해당 테마의 x%, y% 좌표를 바로 확인하고 복사할 수 있습니다.
 */

window.GAME_CONFIG = {
  // 게임 제목 및 부제
  title: '안전한 병원 만들기: 혈액 및 체액노출 위험 행동을 찾아라!',
  subtitle: '병원 내 5개 구역을 둘러보며 주사침 찔림 위험 행동을 찾아 예방 수칙을 익혀보세요.',

  // 구역별 제한 시간 (초)
  timeLimitSec: 30,

  // Google Apps Script 웹 앱 URL
  appsScriptUrl:
    'https://script.google.com/macros/s/AKfycbwa0JXtFAVey4QZIRaff1Rb4jWaZkKvcXusCehV7UPfiWwskyE918PuvhUDK3gFuFZD/exec',

  // 기본 선택 테마 ('themeA' 또는 'themeB')
  defaultTheme: 'themeA',

  // 그림체(테마) 목록 및 테마별 병원 조감도 이미지 경로
  themes: {
    themeA: {
      id: 'themeA',
      badge: '테마 A',
      name: '깔끔한 일러스트 버전',
      shortDesc: '밝고 선명한 병원 일러스트',
      hospitalMapImage: './assets/images/themeA/hospital-map.png',
    },
    themeB: {
      id: 'themeB',
      badge: '테마 B',
      name: '월리를 찾아라 버전',
      shortDesc: '복잡하고 재미있는 숨은그림찾기 스타일',
      hospitalMapImage: './assets/images/themeB/hospital-map.png',
    },
  },

  // 테마별 조감도 PNG가 아직 없을 때 대신 보여줄 임시 조감도
  fallbackHospitalMapImage: './assets/images/hospital-map.svg',

  // 5개 구역 설정
  // - mapPos: 조감도 위 구역 버튼 위치 (좌측 상단 기준 백분율 0~100%)
  // - target: 정답 영역 원형 좌표 (x%, y%, radius는 이미지 가로 폭 기준 반지름 %)
  zones: [
    {
      id: 'er',
      order: 1,
      name: '응급실',
      shortDesc: '응급 처치 구역',
      hint: '환자가 크게 움직이는 처치 구역을 살펴보세요.',
      riskTitle: '난동을 부리는 환자에게 단독으로 주사를 놓으려는 의사',
      feedback:
        '비협조적 환자에게 단독 시술 시 찔림 위험이 높습니다. 반드시 보조 인력의 협조를 구해 안전을 확보한 뒤 시술합니다.',
      ruleSummary: '비협조적·불안정 환자 시술 시 반드시 보조 인력과 함께 2인 이상 협조 시술하기',
      themes: {
        themeA: {
          image: './assets/images/themeA/zone-er.png',
          mapPos: { x: 24, y: 31 },
          target: { x: 75.8, y: 36.6, radius: 9.5 },
        },
        themeB: {
          image: './assets/images/themeB/zone-er.png',
          mapPos: { x: 24, y: 31 },
          target: { x: 61.1, y: 55.7, radius: 9.5 },
        },
      },
    },
    {
      id: 'lab',
      order: 2,
      name: '검사실',
      shortDesc: '채혈 및 검체 구역',
      hint: '채혈실의 채혈대 앞에서 옆의 직원과 이야기 중인 직원을 찾아보세요.',
      riskTitle: '동료와 대화하며 검체 용기에 샘플을 담는 임상병리사',
      feedback:
        '날카로운 기구나 검체 취급 중 주의가 분산되면 사고로 이어집니다. 작업 완료 시까지 시선을 고정하고 집중합니다.',
      ruleSummary: '채혈·검체 분주·날카로운 기구 취급 중 대화 금지, 작업 완료 시까지 시선 고정하기',
      themes: {
        themeA: {
          image: './assets/images/themeA/zone-lab.png',
          mapPos: { x: 74, y: 29 },
          target: { x: 20.2, y: 71.7, radius: 9.5 },
        },
        themeB: {
          image: './assets/images/themeB/zone-lab.png',
          mapPos: { x: 74, y: 29 },
          target: { x: 48.1, y: 52, radius: 9.5 },
        },
      },
    },
    {
      id: 'ward',
      order: 3,
      name: '병동',
      shortDesc: '입원 병실 및 처치 구역',
      hint: '처치 카트 옆에서 양손으로 주사기를 만지는 직원을 확인하세요.',
      riskTitle: '사용 후 주사침을 리캐핑(Recapping)하는 간호사',
      feedback:
        '리캐핑은 주사침 찔림의 가장 흔한 원인입니다. 뚜껑을 다시 씌우지 말고 사용 직후 손상성 폐기물 용기에 폐기합니다.',
      ruleSummary: '주사침 리캐핑(뚜껑 다시 씌우기) 절대 금지, 사용 직후 손상성 폐기물 용기에 즉시 폐기하기',
      themes: {
        themeA: {
          image: './assets/images/themeA/zone-ward.png',
          mapPos: { x: 25, y: 69 },
          target: { x: 49.1, y: 83.7, radius: 9.5 },
        },
        themeB: {
          image: './assets/images/themeB/zone-ward.png',
          mapPos: { x: 25, y: 69 },
          target: { x: 64.0, y: 58.0, radius: 9.5 },
        },
      },
    },
    {
      id: 'or',
      order: 4,
      name: '수술실',
      shortDesc: '수술 및 시술 구역',
      hint: '수술대 옆에서 기구를 주고받는 의료진의 손을 자세히 보세요.',
      riskTitle: '날카로운 기구를 맨손으로 직접 전달하는 남자 의료진',
      feedback:
        '메스·봉합침 등 날카로운 기구는 맨손으로 직접 건네지 말고, 트레이 등 중립지대(Neutral Zone)를 이용해 전달합니다.',
      ruleSummary: '메스·봉합침 등 예리한 기구는 맨손 직접 전달 금지, 트레이(중립지대)로 안전하게 전달하기',
      themes: {
        themeA: {
          image: './assets/images/themeA/zone-or.png',
          mapPos: { x: 52, y: 50 },
          target: { x: 47.0, y: 54.0, radius: 9.5 },
        },
        themeB: {
          image: './assets/images/themeB/zone-or.png',
          mapPos: { x: 52, y: 50 },
          target: { x: 37.2, y: 52.6, radius: 9.5 },
        },
      },
    },
    {
      id: 'icu',
      order: 5,
      name: '중환자실',
      shortDesc: '중환자실 및 집중치료 구역',
      hint: '중심정맥관(Central catheter) 시술을 진행 중인 의료진의 개인보호구(눈 보호구) 착용 상태를 확인해 보세요.',
      riskTitle: '중심정맥관 삽입 시술 중 고글(보안경)을 착용하지 않은 의사',
      feedback:
        '중심정맥관 삽입 등 침습적 시술 시 혈액이나 체액이 눈 점막에 튈 위험이 높습니다. 표준주의에 따라 반드시 고글(보안경) 또는 안면보호구를 착용해야 합니다.',
      ruleSummary: '혈액·체액 튐 위험 시술 시 고글(보안경) 또는 안면보호구 반드시 착용하기',
      themes: {
        themeA: {
          image: './assets/images/themeA/zone-icu.png',
          mapPos: { x: 77, y: 70 },
          target: { x: 51, y: 64, radius: 9.5 },
        },
        themeB: {
          image: './assets/images/themeB/zone-icu.png',
          mapPos: { x: 77, y: 70 },
         target: { x: 47.3, y: 69.6, radius: 9.5 },
        },
      },
    },
  ],
};
