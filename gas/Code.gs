/**
 * 안전한 병원 만들기: 주사침 위험 행동을 찾아라!
 * Google Apps Script (Code.gs)
 * ---------------------------------------------------------
 * [최초 설치 방법]
 * 1. 구글 스프레드시트 새로 만들기
 * 2. 상단 메뉴 [확장 프로그램] → [Apps Script] 클릭
 * 3. 기본 코드를 지우고 이 파일 내용을 전체 붙여넣기 후 저장 (Ctrl + S)
 * 4. 우측 상단 [배포] → [새 배포] 클릭
 * 5. 유형 선택: [웹 앱]
 *    - 다음 사용자 권한으로 실행: 나(본인 계정)
 *    - 액세스 권한이 있는 사용자: 모든 사용자
 * 6. [배포] 클릭 후 권한 승인 → 발급된 '웹 앱 URL' 복사
 * 7. 게임 폴더의 js/config.js 파일에서 appsScriptUrl 값에 붙여넣기
 *
 * [이미 배포해 둔 코드를 업데이트할 때 (URL 유지)]
 * 1. 이 코드로 덮어쓰기 후 저장 (Ctrl + S)
 * 2. 우측 상단 [배포] → [배포 관리] 클릭
 * 3. 오른쪽 위 연필(수정) 아이콘 클릭 → 버전에서 [새 버전] 선택 → [배포] 클릭
 */

const SHEET_NAME = '수료기록';

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  const headers = [
    '완료일시',
    '부서',
    '사번',
    '이름',
    '총 소요시간(초)',
    '힌트 사용 횟수',
    '선택 테마',
  ];

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(headers);

    // 헤더 줄 꾸미기
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#e0f2fe');
    headerRange.setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
  } else {
    // 기존 시트(6열)를 깨지 않고 맨 오른쪽 7번째 열(G1)에 '선택 테마' 헤더만 추가
    const themeHeaderCell = sheet.getRange(1, 7);
    if (!String(themeHeaderCell.getValue() || '').trim()) {
      themeHeaderCell.setValue('선택 테마');
      themeHeaderCell.setFontWeight('bold');
      themeHeaderCell.setBackground('#e0f2fe');
      themeHeaderCell.setHorizontalAlignment('center');
    }
  }

  return sheet;
}

/**
 * 웹 게임에서 완료 시 POST 요청으로 전달되는 수료 기록을 시트에 저장합니다.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    // 여러 직원이 동시에 완료해도 행이 겹치지 않도록 잠금(최대 10초 대기)
    lock.waitLock(10000);

    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    const timestamp =
      data.timestamp ||
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    const department = String(data.department || '').trim();
    // 사번 앞자리 '0'이 사라지지 않도록 문자열로 저장
    const employeeId = "'" + String(data.employeeId || '').trim();
    const name = String(data.name || '').trim();
    const totalTimeSec = Number(data.totalTimeSec || 0);
    const hintsUsed = Number(data.hintsUsed || 0);
    const theme = String(data.theme || '').trim();

    const sheet = getOrCreateSheet();
    sheet.appendRow([
      timestamp,
      department,
      employeeId,
      name,
      totalTimeSec,
      hintsUsed,
      theme,
    ]);

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, message: 'saved' })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

/**
 * 웹 앱 URL을 브라우저에서 직접 열어 정상 배포 여부를 확인할 수 있습니다.
 */
function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: true,
      service: '안전한 병원 만들기 - 주사침 찔림 예방 교육 수료 기록 API',
    })
  ).setMimeType(ContentService.MimeType.JSON);
}
