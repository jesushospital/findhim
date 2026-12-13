/**
 * 안전한 병원 만들기: 주사침 위험 행동을 찾아라!
 * 메인 게임 로직 (상태 관리, 타이머, 핀치 줌/드래그, 히트 판정, 디버그 모드, 구글 시트 전송)
 */

(function () {
  'use strict';

  const CONFIG = window.GAME_CONFIG;
  if (!CONFIG || !Array.isArray(CONFIG.zones)) {
    console.error('GAME_CONFIG가 올바르게 로드되지 않았습니다.');
    return;
  }

  const STORAGE_KEY = 'safe_hospital_needlestick_session_v1';
  const IS_DEBUG = new URLSearchParams(window.location.search).get('debug') === 'true';

  function getDefaultThemeId() {
    if (CONFIG.themes && CONFIG.defaultTheme && CONFIG.themes[CONFIG.defaultTheme]) {
      return CONFIG.defaultTheme;
    }
    return 'themeA';
  }

  function getThemeInfo(themeId) {
    if (CONFIG.themes && CONFIG.themes[themeId]) {
      return CONFIG.themes[themeId];
    }
    const fallbackId = getDefaultThemeId();
    if (CONFIG.themes && CONFIG.themes[fallbackId]) {
      return CONFIG.themes[fallbackId];
    }
    return {
      id: 'themeA',
      badge: '테마 A',
      name: '깔끔한 일러스트 버전',
      hospitalMapImage: CONFIG.hospitalMapImage || './assets/images/hospital-map.svg',
    };
  }

  function getZoneThemeData(zone, themeId) {
    if (zone && zone.themes) {
      if (zone.themes[themeId]) return zone.themes[themeId];
      const def = getDefaultThemeId();
      if (zone.themes[def]) return zone.themes[def];
      const firstKey = Object.keys(zone.themes)[0];
      if (firstKey) return zone.themes[firstKey];
    }
    return {
      image: zone.image || '',
      mapPos: zone.mapPos || { x: 50, y: 50 },
      target: zone.target || { x: 50, y: 50, radius: 7.5 },
    };
  }

  // ===================== 상태 =====================
  const state = {
    user: {
      department: '',
      employeeId: '',
      name: '',
    },
    selectedTheme: getDefaultThemeId(),
    // 완료한 구역 기록: { [zoneId]: { timeSec: number } }
    completedZones: {},
    // 힌트 사용 기록 (구역별 1회 카운트)
    hintUsedZones: {},
    hintsUsed: 0,
    completedTimestamp: '',
    sheetSaved: false,
    sheetSaving: false,

    // 현재 진행 중인 스테이지 상태
    currentZoneId: null,
    stageActive: false,
    stageStartMs: 0,
    pausedAccumulatedMs: 0,
    pauseStartMs: 0,
    remainingSec: CONFIG.timeLimitSec || 30,
    timerInterval: null,
    feedbackDelayTimer: null,
    toastTimer: null,

    // 디버그 상태
    debugShowTarget: true,
    debugTimerPaused: false,
    lastDebugSnippet: '',

    // 줌 & 팬 상태
    scale: 1,
    panX: 0,
    panY: 0,
    minScale: 1,
    maxScale: 4,
  };

  // ===================== DOM 요소 =====================
  const $ = (id) => document.getElementById(id);

  const screens = {
    start: $('screen-start'),
    map: $('screen-map'),
    game: $('screen-game'),
    complete: $('screen-complete'),
  };

  const els = {
    // 디버그
    debugBanner: $('debug-banner'),
    btnDebugAutofill: $('btn-debug-autofill'),
    btnDebugToggleTarget: $('btn-debug-toggle-target'),
    btnDebugPauseTimer: $('btn-debug-pause-timer'),
    mapDebugCoords: $('map-debug-coords'),
    mapDebugText: $('map-debug-text'),
    debugPanel: $('debug-panel'),
    debugCoordsCode: $('debug-coords-code'),
    btnCopyCoords: $('btn-copy-coords'),
    debugTargetOverlay: $('debug-target-overlay'),
    debugClickMarker: $('debug-click-marker'),

    // 시작 화면
    gameSubtitle: $('game-subtitle'),
    startForm: $('start-form'),
    inputDepartment: $('input-department'),
    inputEmployeeId: $('input-employee-id'),
    inputName: $('input-name'),
    themeSelector: $('theme-selector'),
    startError: $('start-error'),

    // 조감도 화면
    mapUserInfo: $('map-user-info'),
    mapProgressText: $('map-progress-text'),
    mapProgressBar: $('map-progress-bar'),
    mapThemeBadge: $('map-theme-badge'),
    btnChangeTheme: $('btn-change-theme'),
    mapFallbackNotice: $('map-fallback-notice'),
    mapExpectedPath: $('map-expected-path'),
    mapStage: $('map-stage'),
    hospitalMapImg: $('hospital-map-img'),
    mapPins: $('map-pins'),
    zoneList: $('zone-list'),
    mapCompleteCta: $('map-complete-cta'),
    btnGoComplete: $('btn-go-complete'),

    // 게임 화면
    btnBackMap: $('btn-back-map'),
    gameZoneTitle: $('game-zone-title'),
    gameZoneReplayBadge: $('game-zone-replay-badge'),
    timerBox: $('timer-box'),
    timerText: $('timer-text'),
    btnHint: $('btn-hint'),
    stageGuideBar: $('stage-guide-bar'),
    btnCloseGuide: $('btn-close-guide'),
    hintBanner: $('hint-banner'),
    hintText: $('hint-text'),
    btnCloseHint: $('btn-close-hint'),
    wrongToast: $('wrong-toast'),
    wrongToastText: $('wrong-toast-text'),

    stageViewport: $('stage-viewport'),
    stageTransformLayer: $('stage-transform-layer'),
    stageImageBox: $('stage-image-box'),
    stageImage: $('stage-image'),
    stageImageFallback: $('stage-image-fallback'),
    fallbackZoneName: $('fallback-zone-name'),
    fallbackImagePath: $('fallback-image-path'),
    hitMarker: $('hit-marker'),
    missMarker: $('miss-marker'),

    zoomLevelBadge: $('zoom-level-badge'),
    btnZoomIn: $('btn-zoom-in'),
    btnZoomReset: $('btn-zoom-reset'),
    btnZoomOut: $('btn-zoom-out'),

    // 완료 화면
    completeDepartment: $('complete-department'),
    completeEmployeeId: $('complete-employee-id'),
    completeName: $('complete-name'),
    completeTotalTime: $('complete-total-time'),
    completeHintsUsed: $('complete-hints-used'),
    completeTimestamp: $('complete-timestamp'),
    completeTheme: $('complete-theme'),
    completeZoneRecords: $('complete-zone-records'),
    sheetStatusBox: $('sheet-status-box'),
    sheetStatusIcon: $('sheet-status-icon'),
    sheetStatusText: $('sheet-status-text'),
    btnRetrySave: $('btn-retry-save'),
    completeDebugPayload: $('complete-debug-payload'),
    btnCompleteToMap: $('btn-complete-to-map'),
    btnRestartAll: $('btn-restart-all'),

    // 모달
    modalFeedback: $('modal-feedback'),
    feedbackTimeBadge: $('feedback-time-badge'),
    feedbackZoneName: $('feedback-zone-name'),
    feedbackModalTitle: $('feedback-modal-title'),
    feedbackDetail: $('feedback-detail'),
    feedbackRule: $('feedback-rule'),
    btnNextZone: $('btn-next-zone'),

    modalTimeout: $('modal-timeout'),
    btnRetryStage: $('btn-retry-stage'),
    btnTimeoutToMap: $('btn-timeout-to-map'),
  };

  // ===================== 유틸리티 =====================
  function formatDuration(totalSec) {
    const sec = Math.max(0, Math.round(totalSec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m === 0) return `${s}초`;
    return `${m}분 ${s}초 (${sec}초)`;
  }

  function formatTimestamp(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    );
  }

  function getZoneById(zoneId) {
    return CONFIG.zones.find((z) => z.id === zoneId) || null;
  }

  function getCompletedCount() {
    return CONFIG.zones.filter((z) => Boolean(state.completedZones[z.id])).length;
  }

  function isAllCompleted() {
    return getCompletedCount() >= CONFIG.zones.length;
  }

  function getTotalTimeSec() {
    return CONFIG.zones.reduce((sum, z) => {
      const rec = state.completedZones[z.id];
      return sum + (rec ? rec.timeSec : 0);
    }, 0);
  }

  function saveSession() {
    try {
      const data = {
        user: state.user,
        selectedTheme: state.selectedTheme,
        completedZones: state.completedZones,
        hintUsedZones: state.hintUsedZones,
        hintsUsed: state.hintsUsed,
        completedTimestamp: state.completedTimestamp,
        sheetSaved: state.sheetSaved,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      // sessionStorage 사용 불가 환경 무시
    }
  }

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && data.user && data.user.department && data.user.employeeId && data.user.name) {
        state.user = data.user;
        state.selectedTheme =
          data.selectedTheme && CONFIG.themes && CONFIG.themes[data.selectedTheme]
            ? data.selectedTheme
            : getDefaultThemeId();
        state.completedZones = data.completedZones || {};
        state.hintUsedZones = data.hintUsedZones || {};
        state.hintsUsed = Number(data.hintsUsed) || 0;
        state.completedTimestamp = data.completedTimestamp || '';
        state.sheetSaved = Boolean(data.sheetSaved);
        return true;
      }
    } catch (_) {
      // 파싱 실패 시 무시
    }
    return false;
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {
      // 무시
    }
  }

  // ===================== 화면 전환 =====================
  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      if (!el) return;
      el.classList.toggle('screen--active', key === name);
    });
    document.body.classList.toggle('is-game-screen', name === 'game');
    window.scrollTo(0, 0);
  }

  function closeAllModals() {
    els.modalFeedback.classList.add('hidden');
    els.modalTimeout.classList.add('hidden');
    document.body.classList.remove('modal-open');
  }

  // ===================== 1. 시작 화면 =====================
  function selectTheme(themeId) {
    const info = getThemeInfo(themeId);
    state.selectedTheme = info.id;

    if (els.themeSelector) {
      const buttons = els.themeSelector.querySelectorAll('.theme-option');
      buttons.forEach((btn) => {
        const isActive = btn.dataset.theme === state.selectedTheme;
        btn.classList.toggle('theme-option--active', isActive);
        btn.setAttribute('aria-checked', String(isActive));
      });
    }
  }

  function handleStartSubmit(e) {
    e.preventDefault();
    const department = els.inputDepartment.value.trim();
    const employeeId = els.inputEmployeeId.value.trim();
    const name = els.inputName.value.trim();

    if (!department || !employeeId || !name) {
      els.startError.textContent = '부서, 사번, 이름을 모두 입력해 주세요.';
      els.startError.classList.remove('hidden');
      if (!department) els.inputDepartment.focus();
      else if (!employeeId) els.inputEmployeeId.focus();
      else els.inputName.focus();
      return;
    }

    els.startError.classList.add('hidden');
    state.user = { department, employeeId, name };
    saveSession();
    openMapScreen();
  }

  // ===================== 2. 병원 조감도 화면 =====================
  function openMapScreen() {
    stopStageTimer();
    clearTimeout(state.feedbackDelayTimer);
    closeAllModals();
    state.stageActive = false;
    state.currentZoneId = null;

    renderMapScreen();
    showScreen('map');
  }

  function renderMapScreen() {
    const total = CONFIG.zones.length;
    const completed = getCompletedCount();
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const themeInfo = getThemeInfo(state.selectedTheme);

    els.mapUserInfo.textContent = `${state.user.department} · ${state.user.name} (${state.user.employeeId})`;
    els.mapProgressText.textContent = `${completed} / ${total} 완료`;
    els.mapProgressBar.style.width = `${pct}%`;

    if (els.mapThemeBadge) {
      els.mapThemeBadge.textContent = `🎨 ${themeInfo.name}`;
    }

    // 테마별 조감도 이미지 로드 (아직 이미지가 없을 경우 임시 조감도로 폴백)
    const expectedMapSrc = themeInfo.hospitalMapImage || CONFIG.fallbackHospitalMapImage;
    els.mapFallbackNotice.classList.add('hidden');
    els.hospitalMapImg.dataset.fallbackTried = '';
    els.hospitalMapImg.onload = () => {
      if (els.hospitalMapImg.dataset.fallbackTried !== '1') {
        els.mapFallbackNotice.classList.add('hidden');
      }
    };
    els.hospitalMapImg.onerror = () => {
      if (
        els.hospitalMapImg.dataset.fallbackTried !== '1' &&
        CONFIG.fallbackHospitalMapImage &&
        expectedMapSrc !== CONFIG.fallbackHospitalMapImage
      ) {
        els.hospitalMapImg.dataset.fallbackTried = '1';
        els.mapExpectedPath.textContent = expectedMapSrc;
        els.mapFallbackNotice.classList.remove('hidden');
        els.hospitalMapImg.src = CONFIG.fallbackHospitalMapImage;
      }
    };
    els.hospitalMapImg.src = expectedMapSrc;

    // 조감도 핀 버튼 렌더링
    els.mapPins.innerHTML = '';
    els.zoneList.innerHTML = '';

    CONFIG.zones.forEach((zone, idx) => {
      const record = state.completedZones[zone.id];
      const isDone = Boolean(record);
      const zTheme = getZoneThemeData(zone, state.selectedTheme);

      // 조감도 위 핀 버튼
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = `map-pin ${isDone ? 'map-pin--done' : ''}`;
      pin.style.left = `${zTheme.mapPos.x}%`;
      pin.style.top = `${zTheme.mapPos.y}%`;
      pin.setAttribute('aria-label', `${zone.name} ${isDone ? '완료됨, 다시 보기' : '시작하기'}`);
      pin.innerHTML = isDone
        ? `<span class="map-pin__badge">완료 ✓</span><span>${zone.name}</span>`
        : `<span class="map-pin__badge">${idx + 1}</span><span>${zone.name}</span>`;
      pin.addEventListener('click', () => openZoneStage(zone.id));
      els.mapPins.appendChild(pin);

      // 하단 빠른 선택 카드
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `zone-card-btn ${isDone ? 'zone-card-btn--done' : ''}`;
      card.innerHTML = `
        <div class="zone-card-btn__left">
          <span class="zone-card-btn__name">${idx + 1}. ${zone.name}</span>
          <span class="zone-card-btn__sub">${isDone ? `기록: ${record.timeSec}초` : zone.shortDesc || '도전 대기'}</span>
        </div>
        <span class="zone-status-badge ${isDone ? 'zone-status-badge--done' : 'zone-status-badge--todo'}">
          ${isDone ? '완료 ✓' : '찾기'}
        </span>
      `;
      card.addEventListener('click', () => openZoneStage(zone.id));
      els.zoneList.appendChild(card);
    });

    // 모두 완료 상태면 수료 화면 이동 버튼 표시
    els.mapCompleteCta.classList.toggle('hidden', !isAllCompleted());
  }

  // ===================== 3. 구역별 게임 스테이지 =====================
  function openZoneStage(zoneId) {
    const zone = getZoneById(zoneId);
    if (!zone) return;

    stopStageTimer();
    clearTimeout(state.feedbackDelayTimer);
    closeAllModals();

    state.currentZoneId = zone.id;
    state.stageActive = true;
    state.remainingSec = CONFIG.timeLimitSec || 30;
    state.pausedAccumulatedMs = 0;
    state.pauseStartMs = 0;

    // UI 초기화
    const alreadyDone = Boolean(state.completedZones[zone.id]);
    els.gameZoneTitle.textContent = zone.name;
    els.gameZoneReplayBadge.classList.toggle('hidden', !alreadyDone);

    els.hintBanner.classList.add('hidden');
    els.hintText.textContent = zone.hint;
    if (els.stageGuideBar) {
      els.stageGuideBar.classList.remove('hidden');
    }
    hideToast();

    const zTheme = getZoneThemeData(zone, state.selectedTheme);
    const themeInfo = getThemeInfo(state.selectedTheme);

    els.hitMarker.classList.add('hidden');
    els.missMarker.classList.add('hidden');
    els.debugClickMarker.classList.add('hidden');
    if (IS_DEBUG) {
      els.debugCoordsCode.textContent = `${zone.name} [${themeInfo.id}] 이미지 아무 곳이나 클릭하세요`;
      els.btnCopyCoords.disabled = true;
      els.btnCopyCoords.textContent = '복사';
      state.lastDebugSnippet = '';
    }

    // 이미지 로드 (누락 시 대체 영역 표시)
    els.stageImageFallback.classList.add('hidden');
    els.stageImage.classList.remove('hidden');
    els.stageImage.alt = `${zone.name} (${themeInfo.name}) 일러스트`;
    els.stageImage.onload = () => {
      requestAnimationFrame(() => updateDebugTargetOverlay());
    };
    els.stageImage.onerror = () => {
      els.stageImage.classList.add('hidden');
      els.stageImageFallback.classList.remove('hidden');
      els.fallbackZoneName.textContent = `${zone.name} (${themeInfo.name}) 일러스트 준비 중`;
      els.fallbackImagePath.textContent = zTheme.image;
      requestAnimationFrame(() => updateDebugTargetOverlay());
    };
    els.stageImage.src = zTheme.image;

    resetZoom();
    showScreen('game');
    requestAnimationFrame(() => updateDebugTargetOverlay());
    startStageTimer();
  }

  function startStageTimer() {
    stopStageTimer();
    const limitSec = CONFIG.timeLimitSec || 30;
    state.stageStartMs = Date.now();
    state.pausedAccumulatedMs = 0;
    state.pauseStartMs = state.debugTimerPaused ? Date.now() : 0;
    updateTimerDisplay(limitSec);

    state.timerInterval = window.setInterval(() => {
      if (!state.stageActive) return;
      if (state.debugTimerPaused) return;

      const elapsedMs = Date.now() - state.stageStartMs - state.pausedAccumulatedMs;
      const remain = Math.max(0, limitSec - elapsedMs / 1000);
      state.remainingSec = remain;
      updateTimerDisplay(remain);

      if (remain <= 0) {
        handleTimeout();
      }
    }, 100);
  }

  function stopStageTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function updateTimerDisplay(remainSec) {
    const shown = Math.ceil(remainSec);
    els.timerText.textContent = `${shown}초`;
    els.timerBox.classList.toggle('timer-box--urgent', shown <= 10);
  }

  function handleTimeout() {
    stopStageTimer();
    state.stageActive = false;
    els.modalTimeout.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function handleHintClick() {
    if (!state.stageActive) return;
    const zone = getZoneById(state.currentZoneId);
    if (!zone) return;

    els.hintText.textContent = zone.hint;
    els.hintBanner.classList.remove('hidden');

    // 구역별 최초 힌트 사용 시에만 카운트 증가 (이미 완료된 구역 재진입 시에는 기록 유지)
    if (!state.completedZones[zone.id] && !state.hintUsedZones[zone.id]) {
      state.hintUsedZones[zone.id] = true;
      state.hintsUsed += 1;
      saveSession();
    }
  }

  function showToast(message) {
    els.wrongToastText.textContent = message;
    els.wrongToast.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      els.wrongToast.classList.add('hidden');
    }, 1900);
  }

  function hideToast() {
    clearTimeout(state.toastTimer);
    els.wrongToast.classList.add('hidden');
  }

  // ===================== 히트 판정 & 마커 =====================
  function getActiveStageRect() {
    const targetEl = els.stageImage.classList.contains('hidden')
      ? els.stageImageFallback
      : els.stageImage;
    return targetEl.getBoundingClientRect();
  }

  function positionCircleElement(el, xPct, yPct, radiusPct, rect) {
    const ratio = rect.height > 0 ? rect.width / rect.height : 1.5;
    const widthPct = radiusPct * 2;
    const heightPct = widthPct * ratio;
    el.style.left = `${xPct}%`;
    el.style.top = `${yPct}%`;
    el.style.width = `${widthPct}%`;
    el.style.height = `${heightPct}%`;
  }

  function updateDebugTargetOverlay() {
    if (!IS_DEBUG || !state.debugShowTarget || !state.currentZoneId) {
      els.debugTargetOverlay.classList.add('hidden');
      return;
    }
    const zone = getZoneById(state.currentZoneId);
    if (!zone) return;

    const rect = getActiveStageRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const zTheme = getZoneThemeData(zone, state.selectedTheme);
    positionCircleElement(
      els.debugTargetOverlay,
      zTheme.target.x,
      zTheme.target.y,
      zTheme.target.radius,
      rect
    );
    els.debugTargetOverlay.classList.remove('hidden');
  }

  function handleStageTap(clientX, clientY) {
    if (!state.stageActive) return;
    const zone = getZoneById(state.currentZoneId);
    if (!zone) return;

    const rect = getActiveStageRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // 이미지 영역 밖 클릭은 무시
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return;
    }

    const zTheme = getZoneThemeData(zone, state.selectedTheme);
    const clickX = ((clientX - rect.left) / rect.width) * 100;
    const clickY = ((clientY - rect.top) / rect.height) * 100;

    // 디버그 모드: 현재 선택한 테마 기준으로 클릭 좌표 즉시 표시
    if (IS_DEBUG) {
      const rx = Number(clickX.toFixed(1));
      const ry = Number(clickY.toFixed(1));
      const snippet = `target: { x: ${rx}, y: ${ry}, radius: ${zTheme.target.radius} }`;
      state.lastDebugSnippet = snippet;
      els.debugCoordsCode.textContent = `${zone.name} [${state.selectedTheme}] → ${snippet}`;
      els.btnCopyCoords.disabled = false;
      els.btnCopyCoords.textContent = '복사';

      els.debugClickMarker.style.left = `${clickX}%`;
      els.debugClickMarker.style.top = `${clickY}%`;
      els.debugClickMarker.classList.remove('hidden');
    }

    // 실제 원형 거리 계산 (가로/세로 비율 보정)
    const dxPx = ((clickX - zTheme.target.x) / 100) * rect.width;
    const dyPx = ((clickY - zTheme.target.y) / 100) * rect.height;
    const radiusPx = (zTheme.target.radius / 100) * rect.width;
    const distance = Math.hypot(dxPx, dyPx);

    if (distance <= radiusPx) {
      handleZoneCorrect(zone, zTheme, rect);
    } else {
      handleZoneWrong(clickX, clickY);
    }
  }

  function handleZoneCorrect(zone, zTheme, rect) {
    // 타이머 즉시 정지
    stopStageTimer();
    state.stageActive = false;
    hideToast();

    const limitSec = CONFIG.timeLimitSec || 30;
    const elapsedSec = Math.max(1, Math.min(limitSec, Math.round(limitSec - state.remainingSec)));

    // 최초 완료 시에만 기록 저장 (재진입 시 기존 기록 유지)
    const wasCompleted = Boolean(state.completedZones[zone.id]);
    if (!wasCompleted) {
      state.completedZones[zone.id] = { timeSec: elapsedSec };
      if (isAllCompleted() && !state.completedTimestamp) {
        state.completedTimestamp = formatTimestamp(new Date());
      }
      saveSession();
    }

    // 정답 위치에 강조 원형 애니메이션 표시
    positionCircleElement(
      els.hitMarker,
      zTheme.target.x,
      zTheme.target.y,
      zTheme.target.radius,
      rect
    );
    els.hitMarker.classList.remove('hidden');

    // 애니메이션 확인 후 감염관리 피드백 모달 표시
    const displaySec = wasCompleted ? state.completedZones[zone.id].timeSec : elapsedSec;
    state.feedbackDelayTimer = window.setTimeout(() => {
      openFeedbackModal(zone, displaySec, wasCompleted);
    }, 550);
  }

  function handleZoneWrong(clickX, clickY) {
    // 클릭 위치에 짧은 물결 표시 (연속 클릭 시 애니메이션 재생)
    els.missMarker.classList.add('hidden');
    els.missMarker.style.left = `${clickX}%`;
    els.missMarker.style.top = `${clickY}%`;
    void els.missMarker.offsetWidth;
    els.missMarker.classList.remove('hidden');

    showToast('이 직원은 안전하게 일하고 있어요!');
  }

  function openFeedbackModal(zone, timeSec, wasCompleted) {
    els.feedbackZoneName.textContent = zone.name;
    els.feedbackTimeBadge.textContent = wasCompleted
      ? `기존 기록 ${timeSec}초 유지`
      : `소요 ${timeSec}초`;
    els.feedbackModalTitle.textContent = zone.riskTitle;
    els.feedbackDetail.textContent = zone.feedback;
    els.feedbackRule.textContent = zone.ruleSummary || zone.feedback;

    els.btnNextZone.textContent = isAllCompleted()
      ? '수료 결과 확인하기'
      : '다음 구역 찾기';

    els.modalFeedback.classList.remove('hidden');
    document.body.classList.add('modal-open');
    const modalBody = els.modalFeedback.querySelector('.modal-body');
    if (modalBody) modalBody.scrollTop = 0;
  }

  // ===================== 4. 수료 완료 화면 & 구글 시트 저장 =====================
  function openCompleteScreen() {
    stopStageTimer();
    closeAllModals();
    state.stageActive = false;

    if (!state.completedTimestamp) {
      state.completedTimestamp = formatTimestamp(new Date());
      saveSession();
    }

    const totalTimeSec = getTotalTimeSec();
    const themeInfo = getThemeInfo(state.selectedTheme);

    els.completeDepartment.textContent = state.user.department;
    els.completeEmployeeId.textContent = state.user.employeeId;
    els.completeName.textContent = state.user.name;
    els.completeTotalTime.textContent = formatDuration(totalTimeSec);
    els.completeHintsUsed.textContent = `${state.hintsUsed}회`;
    els.completeTimestamp.textContent = state.completedTimestamp;
    if (els.completeTheme) {
      els.completeTheme.textContent = `${themeInfo.name} (${themeInfo.id})`;
    }

    // 구역별 소요 시간 목록
    els.completeZoneRecords.innerHTML = '';
    CONFIG.zones.forEach((z) => {
      const rec = state.completedZones[z.id];
      const li = document.createElement('li');
      li.innerHTML = `<strong>${z.name}</strong><span>${rec ? `${rec.timeSec}초 ✓` : '-'}</span>`;
      els.completeZoneRecords.appendChild(li);
    });

    const payload = buildSheetPayload();
    if (IS_DEBUG) {
      els.completeDebugPayload.textContent =
        '[DEBUG] 구글 시트 전송 데이터:\n' + JSON.stringify(payload, null, 2);
      els.completeDebugPayload.classList.remove('hidden');
    } else {
      els.completeDebugPayload.classList.add('hidden');
    }

    showScreen('complete');

    // 완료 시점 자동 저장 (이미 저장 완료된 경우 재전송하지 않음)
    if (state.sheetSaved) {
      setSheetStatus('success', '✅', '구글 시트에 수료 기록이 저장되었습니다.');
    } else {
      submitToGoogleSheet(payload);
    }
  }

  function buildSheetPayload() {
    const themeInfo = getThemeInfo(state.selectedTheme);
    return {
      timestamp: state.completedTimestamp || formatTimestamp(new Date()),
      department: state.user.department,
      employeeId: state.user.employeeId,
      name: state.user.name,
      totalTimeSec: getTotalTimeSec(),
      hintsUsed: state.hintsUsed,
      theme: `${themeInfo.name} (${themeInfo.id})`,
    };
  }

  function setSheetStatus(type, icon, message, showRetry = false) {
    els.sheetStatusBox.className = `sheet-status sheet-status--${type}`;
    els.sheetStatusIcon.textContent = icon;
    els.sheetStatusText.textContent = message;
    els.btnRetrySave.classList.toggle('hidden', !showRetry);
  }

  async function submitToGoogleSheet(payload) {
    const url = (CONFIG.appsScriptUrl || '').trim();
    const isPlaceholder =
      !url ||
      url === 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL' ||
      !url.startsWith('http');

    if (isPlaceholder) {
      setSheetStatus(
        'test',
        'ℹ️',
        '테스트 모드입니다. js/config.js에 Apps Script URL을 입력하면 구글 시트에 자동 저장됩니다.'
      );
      return;
    }

    if (state.sheetSaving) return;
    state.sheetSaving = true;
    setSheetStatus('pending', '⏳', '구글 시트에 수료 기록을 저장하고 있습니다...');

    try {
      // text/plain으로 JSON 문자열을 보내면 Google Apps Script CORS preflight를 회피할 수 있습니다.
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      state.sheetSaved = true;
      saveSession();
      setSheetStatus('success', '✅', '구글 시트에 수료 기록이 자동 저장되었습니다.');
    } catch (err) {
      console.error('구글 시트 저장 오류:', err);
      setSheetStatus(
        'error',
        '⚠️',
        '구글 시트 저장에 실패했습니다. 네트워크 상태를 확인 후 다시 시도해 주세요.',
        true
      );
    } finally {
      state.sheetSaving = false;
    }
  }

  // ===================== 핀치 줌 & 드래그(팬) =====================
  function applyTransform() {
    const activeEl = els.stageImage.classList.contains('hidden')
      ? els.stageImageFallback
      : els.stageImage;
    const baseW = activeEl ? activeEl.offsetWidth : els.stageViewport.clientWidth;
    const baseH = activeEl ? activeEl.offsetHeight : els.stageViewport.clientHeight;
    const vpW = els.stageViewport.clientWidth;
    const vpH = els.stageViewport.clientHeight;

    // 확대된 이미지의 네 구석까지 이동 가능하되 화면 밖으로 사라지지 않도록 제한
    const maxOffsetX = Math.max(0, (baseW * state.scale - vpW) / 2) + 32;
    const maxOffsetY = Math.max(0, (baseH * state.scale - vpH) / 2) + 32;

    if (state.scale <= 1.01) {
      state.scale = 1;
      state.panX = 0;
      state.panY = 0;
    } else {
      state.panX = Math.max(-maxOffsetX, Math.min(maxOffsetX, state.panX));
      state.panY = Math.max(-maxOffsetY, Math.min(maxOffsetY, state.panY));
    }

    els.stageTransformLayer.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.scale})`;

    const zoomPct = Math.round(state.scale * 100);
    if (els.zoomLevelBadge) {
      els.zoomLevelBadge.textContent = `${zoomPct}%`;
    }
    if (els.btnZoomIn) {
      els.btnZoomIn.disabled = state.scale >= state.maxScale;
    }
    if (els.btnZoomOut) {
      els.btnZoomOut.disabled = state.scale <= state.minScale;
    }
    if (els.btnZoomReset) {
      els.btnZoomReset.disabled = state.scale <= state.minScale && state.panX === 0 && state.panY === 0;
    }
  }

  function resetZoom() {
    state.scale = 1;
    state.panX = 0;
    state.panY = 0;
    applyTransform();
  }

  function zoomBy(delta) {
    const next = Math.max(state.minScale, Math.min(state.maxScale, state.scale + delta));
    state.scale = Number(next.toFixed(2));
    applyTransform();
  }

  function setupViewportGestures() {
    const activePointers = new Map();
    const DRAG_THRESHOLD_PX = 12;
    let dragStartX = 0;
    let dragStartY = 0;
    let panStartX = 0;
    let panStartY = 0;
    let pointerDownClientX = 0;
    let pointerDownClientY = 0;
    let hasMoved = false;
    let isPinching = false;
    let lastPinchEndMs = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let pinchStartMidX = 0;
    let pinchStartMidY = 0;
    let pinchStartPanX = 0;
    let pinchStartPanY = 0;

    function getPinchMetrics() {
      const pts = Array.from(activePointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.hypot(dx, dy),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
    }

    els.stageViewport.addEventListener('pointerdown', (e) => {
      // 줌 버튼 클릭은 제외
      if (e.target.closest('.zoom-controls')) return;

      try {
        els.stageViewport.setPointerCapture(e.pointerId);
      } catch (_) {
        // 일부 모바일 브라우저 예외 무시
      }
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 1) {
        hasMoved = false;
        isPinching = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        pointerDownClientX = e.clientX;
        pointerDownClientY = e.clientY;
        panStartX = state.panX;
        panStartY = state.panY;
      } else if (activePointers.size === 2) {
        isPinching = true;
        hasMoved = true;
        const m = getPinchMetrics();
        pinchStartDist = Math.max(10, m.dist);
        pinchStartScale = state.scale;
        pinchStartMidX = m.midX;
        pinchStartMidY = m.midY;
        pinchStartPanX = state.panX;
        pinchStartPanY = state.panY;
      }
    });

    els.stageViewport.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const m = getPinchMetrics();
        const nextScale = pinchStartScale * (m.dist / pinchStartDist);
        state.scale = Math.max(state.minScale, Math.min(state.maxScale, nextScale));
        state.panX = pinchStartPanX + (m.midX - pinchStartMidX);
        state.panY = pinchStartPanY + (m.midY - pinchStartMidY);
        applyTransform();
      } else if (activePointers.size === 1 && !isPinching) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
          hasMoved = true;
        }
        if (hasMoved && state.scale > 1) {
          state.panX = panStartX + dx;
          state.panY = panStartY + dy;
          applyTransform();
        }
      }
    });

    function onPointerUp(e) {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);

      // 단일 터치/클릭이 드래그·핀치 없이 끝났을 때만 정답/오답 판정
      const justFinishedPinch = Date.now() - lastPinchEndMs < 260;
      if (activePointers.size === 0 && !isPinching && !hasMoved && !justFinishedPinch) {
        handleStageTap(e.clientX || pointerDownClientX, e.clientY || pointerDownClientY);
      }

      if (activePointers.size < 2 && isPinching) {
        lastPinchEndMs = Date.now();
        // 핀치 종료 직후 남은 한 손가락으로 자연스럽게 이어지도록 기준 갱신
        if (activePointers.size === 1) {
          const remain = Array.from(activePointers.values())[0];
          dragStartX = remain.x;
          dragStartY = remain.y;
          panStartX = state.panX;
          panStartY = state.panY;
        } else {
          isPinching = false;
        }
      }
    }

    function onPointerCancel(e) {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        isPinching = false;
        hasMoved = false;
      }
    }

    els.stageViewport.addEventListener('pointerup', onPointerUp);
    els.stageViewport.addEventListener('pointercancel', onPointerCancel);

    // iOS Safari 브라우저 기본 핀치 제스처 충돌 방지
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
      els.stageViewport.addEventListener(evtName, (e) => e.preventDefault());
    });

    // PC 마우스 휠 확대/축소 지원
    els.stageViewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.3 : -0.3;
        zoomBy(delta);
      },
      { passive: false }
    );
  }

  // ===================== 관리자 디버그 모드 =====================
  function setupDebugMode() {
    if (!IS_DEBUG) return;

    els.debugBanner.classList.remove('hidden');
    els.debugPanel.classList.remove('hidden');
    els.mapDebugCoords.classList.remove('hidden');

    // 테스트용 입력 자동 채우기
    els.btnDebugAutofill.addEventListener('click', () => {
      els.inputDepartment.value = '감염관리실';
      els.inputEmployeeId.value = 'TEST001';
      els.inputName.value = '홍길동';
      els.startError.classList.add('hidden');
    });

    // 정답 영역 오버레이 켜기/끄기
    els.btnDebugToggleTarget.addEventListener('click', () => {
      state.debugShowTarget = !state.debugShowTarget;
      els.btnDebugToggleTarget.textContent = `정답영역 표시: ${state.debugShowTarget ? 'ON' : 'OFF'}`;
      updateDebugTargetOverlay();
    });

    // 좌표 측정 중 타이머 일시정지 토글
    els.btnDebugPauseTimer.addEventListener('click', () => {
      state.debugTimerPaused = !state.debugTimerPaused;
      if (state.debugTimerPaused) {
        state.pauseStartMs = Date.now();
        els.btnDebugPauseTimer.textContent = '타이머 재개';
      } else {
        if (state.pauseStartMs > 0) {
          state.pausedAccumulatedMs += Date.now() - state.pauseStartMs;
          state.pauseStartMs = 0;
        }
        els.btnDebugPauseTimer.textContent = '타이머 정지';
      }
    });

    // 좌표 복사 버튼
    els.btnCopyCoords.addEventListener('click', async () => {
      if (!state.lastDebugSnippet) return;
      try {
        await navigator.clipboard.writeText(state.lastDebugSnippet);
        els.btnCopyCoords.textContent = '복사됨!';
      } catch (_) {
        window.prompt('아래 좌표를 복사하세요:', state.lastDebugSnippet);
      }
    });

    // 조감도 이미지 클릭 좌표 확인 (핀 위치 교체용)
    els.mapStage.addEventListener('click', (e) => {
      if (e.target.closest('.map-pin')) return;
      const rect = els.hospitalMapImg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = (((e.clientX - rect.left) / rect.width) * 100).toFixed(1);
      const y = (((e.clientY - rect.top) / rect.height) * 100).toFixed(1);
      els.mapDebugText.textContent = `[${state.selectedTheme}] mapPos: { x: ${x}, y: ${y} }`;
    });
  }

  // ===================== 이벤트 연결 & 초기화 =====================
  function bindEvents() {
    els.startForm.addEventListener('submit', handleStartSubmit);

    if (els.themeSelector) {
      els.themeSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.theme-option');
        if (!btn || !btn.dataset.theme) return;
        selectTheme(btn.dataset.theme);
      });
    }

    if (els.btnChangeTheme) {
      els.btnChangeTheme.addEventListener('click', () => {
        els.inputDepartment.value = state.user.department;
        els.inputEmployeeId.value = state.user.employeeId;
        els.inputName.value = state.user.name;
        selectTheme(state.selectedTheme);
        showScreen('start');
      });
    }

    els.btnBackMap.addEventListener('click', openMapScreen);
    els.btnHint.addEventListener('click', handleHintClick);
    els.btnCloseHint.addEventListener('click', () => {
      els.hintBanner.classList.add('hidden');
    });
    if (els.btnCloseGuide) {
      els.btnCloseGuide.addEventListener('click', () => {
        els.stageGuideBar.classList.add('hidden');
      });
    }

    els.btnZoomIn.addEventListener('click', () => zoomBy(0.5));
    els.btnZoomOut.addEventListener('click', () => zoomBy(-0.5));
    els.btnZoomReset.addEventListener('click', resetZoom);

    els.btnNextZone.addEventListener('click', () => {
      closeAllModals();
      if (isAllCompleted()) {
        openCompleteScreen();
      } else {
        openMapScreen();
      }
    });

    els.btnRetryStage.addEventListener('click', () => {
      if (state.currentZoneId) {
        openZoneStage(state.currentZoneId);
      }
    });

    els.btnTimeoutToMap.addEventListener('click', openMapScreen);
    els.btnGoComplete.addEventListener('click', openCompleteScreen);
    els.btnCompleteToMap.addEventListener('click', openMapScreen);

    els.btnRetrySave.addEventListener('click', () => {
      submitToGoogleSheet(buildSheetPayload());
    });

    els.btnRestartAll.addEventListener('click', () => {
      clearSession();
      state.user = { department: '', employeeId: '', name: '' };
      state.selectedTheme = getDefaultThemeId();
      state.completedZones = {};
      state.hintUsedZones = {};
      state.hintsUsed = 0;
      state.completedTimestamp = '';
      state.sheetSaved = false;
      els.startForm.reset();
      selectTheme(state.selectedTheme);
      showScreen('start');
    });

    const onViewportResize = () => {
      if (state.currentZoneId) {
        applyTransform();
        updateDebugTargetOverlay();
      }
    };
    window.addEventListener('resize', onViewportResize);
    window.addEventListener('orientationchange', () => {
      window.setTimeout(onViewportResize, 120);
    });
  }

  function init() {
    if (CONFIG.subtitle) {
      els.gameSubtitle.textContent = CONFIG.subtitle;
    }

    selectTheme(state.selectedTheme);
    bindEvents();
    setupViewportGestures();
    setupDebugMode();

    // 새로고침 시 진행 중이던 세션 복구
    if (loadSession()) {
      els.inputDepartment.value = state.user.department;
      els.inputEmployeeId.value = state.user.employeeId;
      els.inputName.value = state.user.name;
      selectTheme(state.selectedTheme);
      openMapScreen();
    } else {
      showScreen('start');
    }
  }

  init();
})();
