import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DialogueSystem } from "./dialogue/dialogueSystem.js";
import { createComputerUI } from "./computerUI.js";
import { workOrder } from "./computerDocuments.js";
import { createMonsterMotion } from "./monsterMotion.js";
import { createNarrativeEnding } from "./endingUI.js";
import {
  DIALOGUE_CONFIG,
  clampAffection,
} from "./dialogue/dialogueConfig.js";

const MODEL_URL = "./assets/map.glb";
const EXPOSURE = 0.7;
const GLB_LIGHT_INTENSITY_MULTIPLIER = 0.00025;

const SHADOW_CONFIG = {
  mapSize: 2048,
  near: 0.5,
  far: 60,
  bias: -0.0002,
  normalBias: 0.02,
};

const ROTATION_CONFIG = {
  maxDegrees: 80,
  edgeTriggerWidth: 100,
  edgeTriggerHeight: 400,
  radiansPerSecond: 1.25,
};

const GAME_CONFIG = {
  battery: {
    initialLevel: 100,
    gateDrainIntervalSeconds: 3,
    uvDrainIntervalSeconds: 7,
  },
  gas: {
    soundUrl: "./assets/sound/gas/spinopel-gas-flow-411772.mp3",
    soundDurationSeconds: 3,
    maxHazeOpacity: 0.5,
    buildupSeconds: 2,
    clearingSeconds: 10,
    defensePreparationSeconds: 5,
    particleCount: 36,
    emissionIntervalSeconds: 0.15,
    particleLifetimeSeconds: 3.8,
  },
  switch: {
    pressDistance: 0.08,
    soundUrl: "./assets/sound/spinopel-power-off-button-393051.mp3",
  },
  ambient: {
    soundUrl: "./assets/sound/dragon-studio-creepy-industrial-sounds-ambience-482892.mp3",
    individual: {
      intervalGameSeconds: 120,
      chance: 0.30,
      directoryUrl: "./assets/sound/hh/",
      staticFiles: [
        "dragon-studio-scary-transition-401717.mp3",
        "freesound_community-scary-ambience-59002.mp3",
        "hgoliya08-scary-sound-effect-298866.mp3",
        "samuelfjohanns-futuristic-atmo-hangar-control-room-119109.mp3",
        "soundreality-wrong-place-129242.mp3",
      ],
    },
  },
  gate: {
    soundUrl: "./assets/sound/door/freesound_community-electric-door-32317.mp3",
    openingSoundUrl: "./assets/sound/door/audiopapkin-squeak-metal-ps-003-389397.mp3",
    soundVolume: 0.7,
    travelDistance: 6.65,
    speed: 1.25,
    closingSoundFadeSeconds: 0.5,
  },
  uvLight: {
    soundUrl: "./assets/sound/violet/freesound_community-microwave-19777.mp3",
    color: 0x6654e8,
    emissiveIntensity: 2,
    pointIntensity: 50,
    pointDistance: 32,
    decay: 1.7,
  },
  siren: {
    durationSeconds: 8,
    blinkFrequencyHz: 2,
    emissiveIntensity: 3,
    pointIntensity: 5,
    pointDistance: 7,
    decay: 1.2,
    audioUrl: "./assets/sound/siren/u_whvpuvkdwz-automatic-depressurization-system-nuclear-reactor-497640.mp3",
  },
  radioSoundUrl: "./assets/sound/radio/universfield-new-notification-010-352755.mp3",
  triggers: {
    minimum: 0,
    maximum: 100,
    increasePerSuccess: 5,
    dayBaseProbabilityPercent: [4.85, 7.28, 9.93, 12.46, 14.91],
    probabilityMultipliers: {
      trigger1: 1.4,
      trigger2: 0.55,
      trigger3: 0.4,
    },
    warningEvents: [
      { threshold: 20, volume: 0.5 },
      { threshold: 40, volume: 0.7 },
      { threshold: 60, volume: 0.8 },
      { threshold: 80, volume: 1 },
    ],
    frontMonster: {
      siren: 90,
      scream: 60,
      attack: 100,
      soundUrl: "./assets/sound/main/mainscary.mp3",
    },
    crawler: {
      attack: 100,
      uvDecreasePerGameSecond: 5,
      soundUrls: [
        "./assets/sound/crawler/crawler1.mp3",
        "./assets/sound/crawler/crawler2.mp3",
      ],
    },
    shyGuy: {
      attack: 100,
      gasDecreasePerGameSecond: 7,
      soundUrl: "./assets/sound/shy boy/shyboyscary3.mp3",
      laughSegments: [
        [1.48, 2.45],
        [4.38, 6.3],
        [8.6, 9.32],
        [11.2, 12.5],
        [13.48, 14.28],
        [16.42, 17.15],
        [19.76, 20.65],
        [21.98, 23.1],
        [23.94, 25.32],
      ],
    },
  },
};

const GAME_FLOW_CONFIG = {
  ticksPerHour: 100,
  ticksPerDay: 600,
  dayEndDelaySeconds: 10,
  dayTitleSeconds: 2,
  transitionSeconds: 0.6,
  timeMultiplier: 2,
  adminTimeMultiplier: 10,
  scenePreviewCountdownSeconds: 5,
};

const SCENE_PREVIEW_EVENTS = {
  "main-death": { type: "death", monster: "main" },
  "crawler-death": { type: "death", monster: "crawler" },
  "shyboy-death": { type: "death", monster: "shyboy" },
  "normal-ending": { type: "ending", day: 5, kind: "normal" },
  "hidden-ending": { type: "ending", day: 4, kind: "hidden" },
  "hint-dialogue": { type: "hint", day: 4 },
};

const DEATH_CONFIG = {
  mainSeconds: 0.35,
  crawlerSeconds: 0.75,
  crawlerTiltRadians: 0.3,
  shyboyTurnSeconds: 0.2,
  fadeSeconds: 0.25,
  sounds: {
    main: "./assets/sound/main/mainend.mp3",
    crawler: "./assets/sound/crawler/crawlerend.mp3",
    shyboy: "./assets/sound/shy boy/shynoyend.mp3",
  },
};

const MONSTER_OBJECT_NAMES = {
  main: "main",
  mainEnd: "main end",
  crawler: "crawler",
  crawlerEnd: "crawler end",
  shyboy: "Mesh_0.092",
  shyboyEnd: "shy boy end",
};

const container = document.querySelector("#scene");
const loadingMessage = document.querySelector("#loading");
const errorMessage = document.querySelector("#error");
const elapsedTimeDisplay = document.querySelector("#elapsed-time");
const gasHaze = document.querySelector("#gas-haze");
const uvHaze = document.querySelector("#uv-haze");
const batteryStatus = document.querySelector("#battery-status");
const batteryValueDisplay = document.querySelector("#battery-value");
const radioButton = document.querySelector("#radio-button");
const radioPanel = document.querySelector("#radio-panel");
const radioMessages = radioPanel.querySelector(".radio-messages");
const radioMessageList = radioMessages.querySelector(".radio-message-list");
const radioChoiceList = document.querySelector("#radio-choice-list");
const radioNotification = document.querySelector("#radio-notification");
const radioTyping = document.querySelector("#radio-typing");
const radioProfileButton = document.querySelector("#radio-profile-button");
const radioProfilePreview = document.querySelector("#radio-profile-preview");
const radioProfileClose = document.querySelector("#radio-profile-close");
const startScreen = document.querySelector("#start-screen");
const startButton = document.querySelector("#start-button");
const playerNameInput = document.querySelector("#player-name-input");
const adminStartButton = document.querySelector("#admin-start-button");
const registrationOverlay = document.querySelector("#registration-overlay");
const registrationForm = document.querySelector("#registration-form");
const staffOptions = Array.from(registrationForm.querySelectorAll('input[name="staff"]'));
const registrationCancel = document.querySelector("#registration-cancel");
const registrationSubmit = document.querySelector("#registration-submit");
const registrationError = document.querySelector("#registration-error");
const titleLoadingStatus = document.querySelector("#title-loading-status");
const titleError = document.querySelector("#title-error");
const titleEntryFade = document.querySelector("#title-entry-fade");
const adminPanel = document.querySelector("#admin-panel");
const adminDayValue = document.querySelector("#admin-day");
const adminTimeValue = document.querySelector("#admin-time");
const adminAffectionValue = document.querySelector("#admin-affection");
const adminAffectionRange = document.querySelector("#admin-affection-range");
const adminAffectionInput = document.querySelector("#admin-affection-input");
const adminBatteryValue = document.querySelector("#admin-battery");
const adminTrigger1Value = document.querySelector("#admin-trigger-1");
const adminTrigger2Value = document.querySelector("#admin-trigger-2");
const adminTrigger3Value = document.querySelector("#admin-trigger-3");
const adminMonsterGuideDayValue = document.querySelector("#admin-monster-day");
const adminMonsterProbabilityValues = {
  main: document.querySelector("#admin-probability-main"),
  crawler: document.querySelector("#admin-probability-crawler"),
  shyGuy: document.querySelector("#admin-probability-shy-guy"),
};
const adminPowerStateValue = document.querySelector("#admin-power-state");
const adminGasStateValue = document.querySelector("#admin-gas-state");
const adminCrawlerStageValue = document.querySelector("#admin-crawler-stage");
const adminCrawlerPendingValue = document.querySelector("#admin-crawler-pending");
const adminResetButton = document.querySelector("#admin-reset-button");
const adminSkipPm11Button = document.querySelector("#admin-skip-pm11-button");
const adminScenePreviewButtons = Array.from(
  document.querySelectorAll("[data-scene-preview]"),
);
const adminScenePreviewStatus = document.querySelector(
  "#admin-scene-preview-status",
);
const adminDayButtons = Array.from(
  document.querySelectorAll(".admin-day-button"),
);
const transitionOverlay = document.querySelector("#transition-overlay");
const dayTitle = document.querySelector("#day-title");
const deathFade = document.querySelector("#death-fade");
const gameOverOverlay = document.querySelector("#game-over-overlay");
const gameOverDay = document.querySelector("#game-over-day");
const gameOverRestart = document.querySelector("#game-over-restart");
const endingChoice = document.querySelector("#ending-choice");
const endingChoiceWork = document.querySelector("#ending-choice-work");
const endingChoiceLeave = document.querySelector("#ending-choice-leave");
deathFade.style.transitionDuration = `${DEATH_CONFIG.fadeSeconds}s`;
const dialogueDevPanel = document.querySelector("#dialogue-dev-panel");
const dialogueDevClose = document.querySelector("#dialogue-dev-close");
const dialogueDevDay = document.querySelector("#dialogue-dev-day");
const dialogueDevTimeOfDay = document.querySelector("#dialogue-dev-time-of-day");
const dialogueDevGameTime = document.querySelector("#dialogue-dev-game-time");
const dialogueDevPlayerName = document.querySelector("#dialogue-dev-player-name");
const dialogueDevAffection = document.querySelector("#dialogue-dev-affection");
const dialogueDevDialogueId = document.querySelector("#dialogue-dev-dialogue-id");
const dialogueDevEventId = document.querySelector("#dialogue-dev-event-id");
const dialogueDevSkipWait = document.querySelector("#dialogue-dev-skip-wait");
const dialogueDevSkipTyping = document.querySelector("#dialogue-dev-skip-typing");
const dialogueDevDisableAttacks = document.querySelector("#dialogue-dev-disable-attacks");
const dialogueDevDisableBattery = document.querySelector("#dialogue-dev-disable-battery");
const dialogueDevMessages = document.querySelector("#dialogue-dev-messages");
const dialogueDevChoices = document.querySelector("#dialogue-dev-choices");
const dialogueDevTyping = document.querySelector("#dialogue-dev-typing");
const dialogueDevState = document.querySelector("#dialogue-dev-state");
const isDialogueDevMode =
  new URLSearchParams(window.location.search).get("dev") === "1";
let radioMessagesRead = true;
let isEllieTyping = false;
let playerName = "";
const staffMembers = {
  elly: {
    name: "엘리 대리",
    image: "./assets/profile.png",
    recipient: workOrder.recipient,
    signature: workOrder.signature,
  },
  yujin: {
    name: "최유진 주임",
    image: "./assets/profile2.png",
    recipient: "수명자: 관리부 주임 최유진",
    signature: "명령 확인 : 최유진",
  },
};
let selectedStaff = staffMembers.elly;
let testPlayerName = "테스트";
let testAffection = DIALOGUE_CONFIG.affection.initial;
let testDay = 1;
let testGameTime = 0;
let testTimeOfDay = "PM11";
let disableMonsterAttacksForTesting = false;
let disableBatteryDrainForTesting = false;
let dialogueDataReady = false;
let dialogueSystem;
let testDialogueSystem;

function formatStaffText(text) {
  if (selectedStaff === staffMembers.elly) {
    return text;
  }
  return text.replaceAll("엘리 대리예요", "최유진 주임이에요").replaceAll("대리님", "주임님");
}

function updateStaffDisplay() {
  const { name, image } = selectedStaff;
  const sender = `${name}님`;
  for (const element of document.querySelectorAll(".radio-sender")) {
    element.textContent = sender;
  }
  for (const element of document.querySelectorAll("#radio-panel .radio-profile, #radio-profile-preview img, #ending-chat .radio-profile")) {
    element.src = image;
  }
  radioPanel.setAttribute("aria-label", `${sender}의 통신 메시지`);
  radioProfileButton.setAttribute("aria-label", `${sender} 프로필 사진 확대`);
  radioProfilePreview.setAttribute("aria-label", `${sender} 프로필 사진 확대 보기`);
  radioProfilePreview.querySelector("img").alt = `${sender} 프로필 사진`;
  document.querySelector("#ending-chat").setAttribute("aria-label", `${name} 엔딩 대화`);
  for (const element of [radioTyping, document.querySelector("#ending-typing"), dialogueDevTyping]) {
    element.textContent = `${sender}이 작성 중입니다...`;
  }
  document.querySelector('[data-computer-action="elly"] span').textContent = name;
  document.querySelector("#dialogue-dev-staff-folder").textContent = `${name} 폴더 인증 상태`;
}

function scrollRadioMessagesToBottom() {
  const scrollToBottom = () => {
    radioMessages.scrollTop = radioMessages.scrollHeight;
  };
  scrollToBottom();
  requestAnimationFrame(scrollToBottom);
  window.setTimeout(scrollToBottom, 0);
}

function updateRadioNotification() {
  radioNotification.hidden = radioMessagesRead;

  const isExpanded = radioButton.getAttribute("aria-expanded") === "true";
  radioButton.setAttribute(
    "aria-label",
    isExpanded
      ? "통신 메시지 닫기"
      : radioMessagesRead
        ? "통신 메시지 열기"
        : "새 통신 메시지 있음, 통신 메시지 열기",
  );
}

function updateRadioTyping() {
  radioTyping.hidden = !isEllieTyping || radioPanel.hidden;
  if (!radioTyping.hidden) {
    scrollRadioMessagesToBottom();
  }
}

function appendRadioMessage(text, sender) {
  const message = document.createElement("p");
  message.className = `radio-message radio-message--${sender}`;
  message.textContent = text;
  radioMessageList.insertBefore(message, radioTyping);
  scrollRadioMessagesToBottom();
}

function onRadioMessageArrival() {
  if (["normal-ending", "hidden-ending", "ending-complete", "death-sequence", "death-fade", "game-over", "restarting"].includes(gameFlowPhase)) {
    return;
  }
  const wasRead = radioMessagesRead;
  radioMessagesRead = !radioPanel.hidden && !computerUI.isOpen();
  updateRadioNotification();
  if (wasRead && !radioMessagesRead) {
    playEffectSound(radioAudio);
  }
}

function resetRadioConversation() {
  isEllieTyping = false;
  radioMessageList.replaceChildren(radioTyping);
  radioChoiceList.replaceChildren();
  radioProfilePreview.hidden = true;
  radioMessagesRead = true;
  radioPanel.hidden = true;
  radioButton.setAttribute("aria-expanded", "false");
  updateRadioNotification();
  updateRadioTyping();
}

const radioMessageObserver = new MutationObserver((mutations) => {
  const hasNewMessage = mutations.some((mutation) =>
    Array.from(mutation.addedNodes).some(
      (node) =>
        node instanceof Element &&
        node.matches(".radio-message--elly"),
    ),
  );

  if (hasNewMessage) {
    onRadioMessageArrival();
    if (!radioPanel.hidden) {
      scrollRadioMessagesToBottom();
    }
  }
});

radioMessageObserver.observe(radioMessageList, { childList: true });
updateRadioNotification();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const clock = new THREE.Clock();
const worldUp = new THREE.Vector3(0, 1, 0);
const yawRotation = new THREE.Quaternion();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const sirenAudio = new Audio(GAME_CONFIG.siren.audioUrl);
sirenAudio.preload = "auto";
sirenAudio.loop = true;
const doorAudio = new Audio(GAME_CONFIG.gate.soundUrl);
doorAudio.loop = true;
doorAudio.volume = GAME_CONFIG.gate.soundVolume;
const doorOpeningAudio = new Audio(GAME_CONFIG.gate.openingSoundUrl);
doorOpeningAudio.loop = true;
doorOpeningAudio.volume = GAME_CONFIG.gate.soundVolume;
let activeDoorAudio;
const violetAudio = new Audio(GAME_CONFIG.uvLight.soundUrl);
violetAudio.loop = true;
violetAudio.volume = 0.36;
const radioAudio = new Audio(GAME_CONFIG.radioSoundUrl);
const switchAudio = new Audio(GAME_CONFIG.switch.soundUrl);
switchAudio.preload = "auto";
const mainWarningAudio = new Audio(GAME_CONFIG.triggers.frontMonster.soundUrl);
const crawlerWarningAudios = GAME_CONFIG.triggers.crawler.soundUrls.map(
  (url) => new Audio(url),
);
const monsterWarningAudios = [
  mainWarningAudio,
  ...crawlerWarningAudios,
];
const ambientAudio = new Audio(GAME_CONFIG.ambient.soundUrl);
ambientAudio.preload = "auto";
ambientAudio.loop = true;
ambientAudio.volume = 0.45;
const individualAmbientAudios = new Map();
let individualAmbientRequestPending = false;
let individualAmbientGeneration = 0;
let soundAudioContext;
let switchAudioBuffer;
let gasAudioBuffer;
let gasAudioSource;
let gasAudioGeneration = 0;
let shyGuyAudioBufferPromise;
let shyGuyAudioSource;
let shyGuyAudioGeneration = 0;
let gameObjects;
let activeCamera;
let baseCameraQuaternion;
let turnDirection = 0;
let currentYaw = 0;
let gameElapsedSeconds = 0;
let affection = DIALOGUE_CONFIG.affection.initial;
let gameReady = false;
let isAdminMode = false;
let gameFlowPhase = "menu";
let scenePreviewKind = null;
let scenePreviewCountdownSeconds = 0;
let scenePreviewEventStarted = false;
let factConfirmed = false;
let registrationComposing = false;
let pendingTitleStart = null;
let titleInitializationError = "";
let flowTimer = 0;
let dayNumber = 1;
const folderSecurity = {
  failuresToday: 0,
  hintRevealed: false,
  unlocked: false,
};
let processedGameSecond = 0;
let trigger1 = 0;
let trigger2 = 0;
let trigger3 = 0;
let trigger1AttackTriggered = false;
let trigger2AttackPending = false;
let trigger2AttackTriggered = false;
let trigger3AttackTriggered = false;
let yellowDefenseActivatedAt = null;
let batteryLevel = GAME_CONFIG.battery.initialLevel;
let gateBatteryDrainSeconds = 0;
let uvBatteryDrainSeconds = 0;
let gasEnabled = false;
let gasHazeOpacity = 0;
let gasFadeStartOpacity = 0;
let gasFadeElapsed = 0;
let gasEmissionElapsed = 0;
const gasSourcePosition = new THREE.Vector3();
const gasParticles = [];
const switchPressUpdates = [];
const gateOpenPosition = new THREE.Vector3();
const gateTargetPosition = new THREE.Vector3();
const gateDirection = new THREE.Vector3();
let gateIsClosed = false;
let setGreenSwitchPressed = () => {};
let setYellowSwitchPressed = () => {};
let setVioletSwitchPressed = () => {};
let redSirenFill;
let setUvLight = () => {};
let uvLightFill;
let setSirenLight = () => {};
let uvEnabled = false;
let alarmActive = false;
let alarmStartedAt = 0;
let monsterMotion;
let dayCheckpoint;
let deathSequence;
let deathGeneration = 0;
let monsterDebugElapsed = 0;
let crawlerTargetApproachStage = 0;
let crawlerActualApproachStage = 0;
let crawlerApproachPending = false;

function getGameTimeOfDay() {
  if (
    ["menu", "day-title", "fade-out", "standby"].includes(gameFlowPhase)
  ) {
    return "PM11";
  }
  const hour = Math.min(
    Math.floor(gameElapsedSeconds / GAME_FLOW_CONFIG.ticksPerHour),
    GAME_FLOW_CONFIG.ticksPerDay / GAME_FLOW_CONFIG.ticksPerHour,
  );
  return `AM${String(hour).padStart(2, "0")}`;
}

function getLiveDialogueContext() {
  return {
    playerName,
    affection,
    day: dayNumber,
    phase: gameFlowPhase,
    time: getGameTimeOfDay(),
    timeOfDay: getGameTimeOfDay(),
    gameTime: Math.floor(gameElapsedSeconds),
    totalGameTime:
      (dayNumber - 1) * GAME_FLOW_CONFIG.ticksPerDay + gameElapsedSeconds,
  };
}

function getTestDialogueContext() {
  const hour = Math.min(
    Math.floor(testGameTime / GAME_FLOW_CONFIG.ticksPerHour),
    GAME_FLOW_CONFIG.ticksPerDay / GAME_FLOW_CONFIG.ticksPerHour,
  );
  const timeOfDay =
    testTimeOfDay === "PM11"
      ? "PM11"
      : `AM${String(hour).padStart(2, "0")}`;
  return {
    playerName: testPlayerName,
    affection: testAffection,
    day: testDay,
    time: timeOfDay,
    timeOfDay,
    gameTime: testGameTime,
    totalGameTime:
      (testDay - 1) * GAME_FLOW_CONFIG.ticksPerDay + testGameTime,
  };
}

function renderRadioChoices(choices) {
  radioChoiceList.replaceChildren();
  for (const choice of choices) {
    const button = document.createElement("button");
    button.className = "radio-choice-button";
    button.type = "button";
    button.dataset.choiceId = choice.id;
    button.textContent = choice.text;
    radioChoiceList.append(button);
  }
  scrollRadioMessagesToBottom();
}

function renderDialogueTestMessage(text, sender) {
  const message = document.createElement("p");
  message.className = `radio-message radio-message--${sender}`;
  message.textContent = text;
  dialogueDevMessages.append(message);
  dialogueDevMessages.scrollTop = dialogueDevMessages.scrollHeight;
}

function renderDialogueTestChoices(choices) {
  dialogueDevChoices.replaceChildren();
  for (const choice of choices) {
    const button = document.createElement("button");
    button.className = "radio-choice-button";
    button.type = "button";
    button.dataset.choiceId = choice.id;
    button.textContent = choice.text;
    dialogueDevChoices.append(button);
  }
}

function updateDialogueTestState() {
  if (!isDialogueDevMode || !testDialogueSystem) {
    return;
  }
  document.querySelector("#dialogue-dev-password-unlocked").checked = folderSecurity.unlocked;
  document.querySelector("#dialogue-dev-fact").checked = factConfirmed;
  dialogueDevState.textContent = JSON.stringify(
    {
      context: getTestDialogueContext(),
      dialogue: testDialogueSystem.getDebugState(),
      folderSecurity: { ...folderSecurity },
      factConfirmed,
      gameState: gameFlowPhase,
      monsters: isAdminMode && monsterMotion
        ? Object.fromEntries(Object.entries(monsterMotion.runtimes).map(([name, runtime]) => [
            name,
            {
              position: runtime.object.getWorldPosition(new THREE.Vector3()).toArray(),
              targetStage: runtime.target,
              actualStage: runtime.actual,
              visible: monsterMotion.isVisible(name),
              targetVisible: runtime.targetVisible,
              pending: runtime.pending,
            },
          ]))
        : undefined,
    },
    null,
    2,
  );
}

function resetDialogueTestSession() {
  if (!testDialogueSystem) {
    return;
  }
  testDialogueSystem.resetForNewGame();
  dialogueDevMessages.replaceChildren();
  testPlayerName = "테스트";
  testAffection = DIALOGUE_CONFIG.affection.initial;
  testDay = 1;
  testGameTime = 0;
  testTimeOfDay = "PM11";
  dialogueDevDay.value = "1";
  dialogueDevGameTime.value = "0";
  dialogueDevTimeOfDay.value = "PM11";
  dialogueDevPlayerName.value = testPlayerName;
  dialogueDevAffection.value = String(testAffection);
  dialogueDevSkipWait.checked = false;
  dialogueDevSkipTyping.checked = false;
  testDialogueSystem.setSkipResponseWait(false);
  testDialogueSystem.setSkipTypingEffect(false);
  updateDialogueTestState();
}

function updateGameStartAvailability() {
  if (
    pendingTitleStart?.fadeReady &&
    gameReady &&
    dialogueDataReady &&
    !titleInitializationError
  ) {
    const { adminMode, name, staffId } = pendingTitleStart;
    pendingTitleStart = null;
    startGame(adminMode, name, staffId);
  }
}

function showTitleInitializationError(message) {
  titleInitializationError = message;
  titleError.textContent = message;
  titleError.hidden = false;
  registrationError.textContent = message;
  registrationError.hidden = false;
  if (pendingTitleStart) {
    titleLoadingStatus.textContent = message;
    titleLoadingStatus.hidden = false;
  }
}

function clearGameTestOverrides() {
  disableMonsterAttacksForTesting = false;
  disableBatteryDrainForTesting = false;
  dialogueDevDisableAttacks.checked = false;
  dialogueDevDisableBattery.checked = false;
}

function handleDialogueGameEvent(event, payload) {
  console.info(`[Dialogue Event] ${event}`, payload);
}

function submitFolderPassword(password) {
  if (folderSecurity.unlocked) {
    return "success";
  }
  if (folderSecurity.failuresToday >= 5) {
    return "locked";
  }
  if (password === "") {
    return "empty";
  }
  if (password === "1225") {
    folderSecurity.unlocked = true;
    updateDialogueTestState();
    return "success";
  }
  folderSecurity.failuresToday += 1;
  folderSecurity.hintRevealed = true;
  updateDialogueTestState();
  return folderSecurity.failuresToday >= 5 ? "locked" : "failed";
}

const dialogueHandlers = {
  getContext: getLiveDialogueContext,
  formatText: formatStaffText,
  renderMessage: appendRadioMessage,
  renderChoices: renderRadioChoices,
  setTyping(typing) {
    isEllieTyping = typing;
    updateRadioTyping();
  },
  changeAffection(delta) {
    affection = clampAffection(affection + delta);
    updateAdminPanel();
  },
  onGameEvent: handleDialogueGameEvent,
  onWorkStartReady() {},
  onDataLoaded: updateAdminPanel,
  onStateChange(state) {
    updateAdminPanel();
    if (
      scenePreviewKind === "hint-dialogue" &&
      scenePreviewEventStarted &&
      state?.flags?.includes("day4.hint.completed")
    ) {
      finishScenePreview();
    }
  },
};

dialogueSystem = new DialogueSystem(dialogueHandlers);
const computerUI = createComputerUI({
  getState: () => ({
    day: dayNumber,
    date: dayNumber >= 1 && dayNumber <= 5 ? `12월 ${18 + dayNumber}일` : null,
    time: getGameTimeOfDay(),
    phase: gameFlowPhase,
    passwordFailures: folderSecurity.failuresToday,
    passwordHintRevealed: folderSecurity.hintRevealed,
    folderUnlocked: folderSecurity.unlocked,
    staffName: selectedStaff.name,
    staffRecipient: selectedStaff.recipient,
    staffSignature: selectedStaff.signature,
  }),
  startWork,
  finishWork,
  submitPassword: submitFolderPassword,
  onWorkOrderOpened() {
    factConfirmed = true;
    updateDialogueTestState();
  },
  onOpen() {
    turnDirection = 0;
    renderer.domElement.style.cursor = "";
  },
  onClose() {
    if (!radioPanel.hidden && !radioMessagesRead) {
      radioMessagesRead = true;
      updateRadioNotification();
    }
  },
});
const narrativeEnding = createNarrativeEnding(dialogueSystem, () => {
  gameFlowPhase = "ending-complete";
  updateDialogueTestState();
  if (
    scenePreviewEventStarted &&
    SCENE_PREVIEW_EVENTS[scenePreviewKind]?.type === "ending"
  ) {
    finishScenePreview();
  }
}, formatStaffText);
if (isDialogueDevMode) {
  testDialogueSystem = new DialogueSystem({
    getContext: getTestDialogueContext,
    formatText: formatStaffText,
    renderMessage: renderDialogueTestMessage,
    renderChoices: renderDialogueTestChoices,
    setTyping(typing) {
      dialogueDevTyping.hidden = !typing;
    },
    changeAffection(delta) {
      testAffection = clampAffection(testAffection + delta);
    },
    onGameEvent: handleDialogueGameEvent,
    onWorkStartReady() {},
    onStateChange: updateDialogueTestState,
    onDataLoaded: updateDialogueTestState,
  });
}

const dialogueDataLoads = [dialogueSystem.loadData()];
if (testDialogueSystem) {
  dialogueDataLoads.push(testDialogueSystem.loadData());
}
Promise.all(dialogueDataLoads)
  .then(() => {
    dialogueDataReady = true;
    updateGameStartAvailability();
    updateDialogueTestState();
  })
  .catch((error) => {
    console.error("[Dialogue] Dialogue system initialization failed.", error);
    showTitleInitializationError("대화 데이터를 불러오지 못했습니다. 페이지를 새로고침해 주세요.");
  });

radioChoiceList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-choice-id]");
  if (!button) {
    return;
  }
  if (!dialogueSystem.selectChoice(button.dataset.choiceId)) {
    console.warn(`[Dialogue] Choice "${button.dataset.choiceId}" is no longer available.`);
  }
});

dialogueDevChoices.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-choice-id]");
  if (!button || !testDialogueSystem) {
    return;
  }
  if (!testDialogueSystem.selectChoice(button.dataset.choiceId)) {
    console.warn(
      `[Dialogue Test] Choice "${button.dataset.choiceId}" is no longer available.`,
    );
  }
});

if (isDialogueDevMode) {
  dialogueDevPanel.hidden = true;
  window.addEventListener("keydown", (event) => {
    if (event.key !== "F8" || event.repeat || computerUI.isOpen() || gameFlowPhase === "menu" ||
        ["ending-choice", "normal-ending", "hidden-ending", "ending-complete", "death-sequence", "death-fade", "game-over", "restarting"].includes(gameFlowPhase)) {
      return;
    }
    event.preventDefault();
    dialogueDevPanel.hidden = !dialogueDevPanel.hidden;
    if (dialogueDevPanel.hidden) {
      clearGameTestOverrides();
    }
    updateDialogueTestState();
  });
}

sirenAudio.addEventListener("error", () => {
  console.error(`[Game] Could not load siren audio: ${GAME_CONFIG.siren.audioUrl}`);
});

function chooseCamera(gltf) {
  const namedCamera = gltf.scene.getObjectByName("Player_Camera");
  if (namedCamera?.isCamera) {
    return namedCamera;
  }

  const embeddedCamera = gltf.scene.getObjectByProperty("isCamera", true);
  if (embeddedCamera) {
    console.warn(
      '[3D] "Player_Camera" was not found; using the first camera embedded in the GLB.',
    );
    return embeddedCamera;
  }

  console.warn(
    "[3D] No camera was embedded in the GLB; creating a default camera.",
  );
  const bounds = new THREE.Box3().setFromObject(gltf.scene);
  const center = bounds.isEmpty()
    ? new THREE.Vector3()
    : bounds.getCenter(new THREE.Vector3());
  const size = bounds.isEmpty()
    ? new THREE.Vector3(10, 10, 10)
    : bounds.getSize(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    Math.max(size.length() * 10, 100),
  );
  camera.position.copy(center).add(new THREE.Vector3(0, size.y * 0.4, size.z * 1.5));
  camera.lookAt(center);
  gltf.scene.add(camera);
  return camera;
}

function logObjects(root) {
  console.groupCollapsed("[3D] Loaded GLB objects");
  root.traverse((object) => {
    console.log(`${object.name || "(unnamed)"} (${object.type})`);
  });
  console.groupEnd();
}

function configureModelLighting(root, camera) {
  root.updateMatrixWorld(true);
  const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
  let shadowLight;
  let nearestShadowLightDistance = Infinity;

  root.traverse((object) => {
    if (object.isLight) {
      object.intensity *= GLB_LIGHT_INTENSITY_MULTIPLIER;
      object.castShadow = false;

      if (object.shadow?.camera) {
        const lightPosition = object.getWorldPosition(new THREE.Vector3());
        const distance = lightPosition.distanceTo(cameraPosition);
        if (distance < nearestShadowLightDistance) {
          shadowLight = object;
          nearestShadowLightDistance = distance;
        }
      }
    }

    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  if (shadowLight) {
    shadowLight.castShadow = true;
    shadowLight.shadow.mapSize.set(SHADOW_CONFIG.mapSize, SHADOW_CONFIG.mapSize);
    shadowLight.shadow.bias = SHADOW_CONFIG.bias;
    shadowLight.shadow.normalBias = SHADOW_CONFIG.normalBias;
    shadowLight.shadow.camera.near = SHADOW_CONFIG.near;
    shadowLight.shadow.camera.far = SHADOW_CONFIG.far;
    shadowLight.shadow.camera.updateProjectionMatrix();
  }
}

function normalizeObjectName(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findGameObject(root, label, aliases = []) {
  const candidates = [label, ...aliases];
  for (const candidate of candidates) {
    const exactMatch = root.getObjectByName(candidate);
    if (exactMatch) {
      if (exactMatch.name !== label) {
        console.info(`[Game] Using "${exactMatch.name}" for ${label}.`);
      }
      return exactMatch;
    }
  }

  const normalizedCandidates = new Set(candidates.map(normalizeObjectName));
  let match;
  root.traverse((object) => {
    if (!match && normalizedCandidates.has(normalizeObjectName(object.name))) {
      match = object;
    }
  });

  if (!match) {
    console.error(
      `[Game] Required object "${label}" was not found (tried: ${candidates.join(", ")}).`,
    );
    return null;
  }

  console.info(`[Game] Using "${match.name}" for ${label}.`);
  return match;
}

function findComputerScreen(root) {
  const screens = [];
  root.traverse((object) => {
    if (!object.isMesh) {
      return;
    }
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.some((material) => material?.name === "computers creen")) {
      screens.push(object);
    }
  });
  if (screens.length !== 1) {
    console.error(`[Game] Expected one monitor screen with material "computers creen"; found ${screens.length}.`);
    return null;
  }
  console.info(`[Game] Using monitor screen "${screens[0].name}".`);
  return screens[0];
}

function initializeGasEffect(yellowSwitch) {
  if (!yellowSwitch) {
    return;
  }

  const cameraRotation = activeCamera.getWorldQuaternion(new THREE.Quaternion());
  const cameraPosition = activeCamera.getWorldPosition(new THREE.Vector3());
  const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraRotation);
  const cameraUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cameraRotation);
  const cameraForward = new THREE.Vector3(0, 0, -1).applyQuaternion(cameraRotation);
  gasSourcePosition
    .copy(cameraPosition)
    .addScaledVector(cameraRight, 3.6)
    .addScaledVector(cameraUp, 2)
    .addScaledVector(cameraForward, 10);

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255, 222, 188, 0.72)");
  gradient.addColorStop(0.35, "rgba(255, 204, 160, 0.36)");
  gradient.addColorStop(1, "rgba(255, 190, 140, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  for (let index = 0; index < GAME_CONFIG.gas.particleCount; index += 1) {
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: 0xffd2a6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    scene.add(sprite);
    gasParticles.push({
      sprite,
      velocity: new THREE.Vector3(),
      age: 0,
      lifetime: 0,
      initialSize: 0,
      opacity: 0,
      active: false,
    });
  }
}

function setGasEnabled(enabled) {
  if (gasEnabled !== enabled) {
    if (enabled) {
      void playGasSound();
      yellowDefenseActivatedAt = gameElapsedSeconds;
      console.info(
        `[Defense] Yellow activated; preparation started at ${gameElapsedSeconds.toFixed(2)}.`,
      );
    } else {
      stopGasSound();
      yellowDefenseActivatedAt = null;
      console.info("[Defense] Yellow deactivated; preparation reset.");
    }
  }
  gasEnabled = enabled;
  gasFadeStartOpacity = gasHazeOpacity;
  gasFadeElapsed = 0;
  if (enabled) {
    gasEmissionElapsed = GAME_CONFIG.gas.emissionIntervalSeconds;
  }
}

function spawnGasParticle() {
  const particle = gasParticles.find((entry) => !entry.active);
  if (!particle) {
    return;
  }

  particle.active = true;
  particle.age = 0;
  particle.lifetime = GAME_CONFIG.gas.particleLifetimeSeconds * (0.8 + Math.random() * 0.4);
  particle.initialSize = 0.3 + Math.random() * 0.35;
  particle.opacity = 0.2 + Math.random() * 0.12;
  particle.sprite.position
    .copy(gasSourcePosition)
    .add(new THREE.Vector3(
      (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.5,
    ));
  particle.velocity.set(
    (Math.random() - 0.5) * 0.4,
    -0.15 - Math.random() * 0.3,
    (Math.random() - 0.5) * 0.4,
  );
  particle.sprite.scale.setScalar(particle.initialSize);
  particle.sprite.material.opacity = 0;
  particle.sprite.visible = true;
}

function updateGas(deltaSeconds) {
  if (gasEnabled) {
    gasHazeOpacity = Math.min(
      GAME_CONFIG.gas.maxHazeOpacity,
      gasHazeOpacity +
        (GAME_CONFIG.gas.maxHazeOpacity / GAME_CONFIG.gas.buildupSeconds) * deltaSeconds,
    );
    gasEmissionElapsed += deltaSeconds;
    while (gasEmissionElapsed >= GAME_CONFIG.gas.emissionIntervalSeconds) {
      gasEmissionElapsed -= GAME_CONFIG.gas.emissionIntervalSeconds;
      spawnGasParticle();
    }
  } else if (gasFadeStartOpacity > 0 && gasFadeElapsed < GAME_CONFIG.gas.clearingSeconds) {
    gasFadeElapsed = Math.min(
      GAME_CONFIG.gas.clearingSeconds,
      gasFadeElapsed + deltaSeconds,
    );
    gasHazeOpacity =
      gasFadeStartOpacity * (1 - gasFadeElapsed / GAME_CONFIG.gas.clearingSeconds);
  } else {
    gasHazeOpacity = 0;
  }
  gasHaze.style.opacity = String(gasHazeOpacity);

  for (const particle of gasParticles) {
    if (!particle.active) {
      continue;
    }
    particle.age += deltaSeconds;
    if (particle.age >= particle.lifetime) {
      particle.active = false;
      particle.sprite.visible = false;
      continue;
    }

    const progress = particle.age / particle.lifetime;
    const fadeIn = Math.min(particle.age / 0.35, 1);
    const fadeOut = Math.min((1 - progress) / 0.4, 1);
    particle.sprite.position.addScaledVector(particle.velocity, deltaSeconds);
    particle.sprite.scale.setScalar(particle.initialSize + progress * 1.2);
    particle.sprite.material.opacity = particle.opacity * fadeIn * fadeOut;
  }
}

function createEmissionToggle(object, label, options = {}) {
  if (!object?.material) {
    return () => {};
  }

  const sourceMaterials = Array.isArray(object.material)
    ? object.material
    : [object.material];
  let supportedMaterialCount = 0;
  const materials = sourceMaterials.map((sourceMaterial) => {
    const material = sourceMaterial.clone();
    if (!material.emissive?.isColor) {
      console.error(`[Game] ${label} has no emissive-capable material.`);
      return null;
    }

    supportedMaterialCount += 1;
    return {
      material,
      color: options.color
        ? new THREE.Color(options.color)
        : sourceMaterial.emissive.clone(),
      intensity: options.intensity ?? sourceMaterial.emissiveIntensity,
    };
  });

  if (supportedMaterialCount === 0) {
    return () => {};
  }

  object.material = Array.isArray(object.material)
    ? materials.map((entry, index) => entry?.material ?? sourceMaterials[index])
    : materials[0].material;

  let isEnabled = false;
  for (const entry of materials) {
    if (entry) {
      entry.material.emissive.copy(entry.color);
      entry.material.emissiveIntensity = 0;
    }
  }

  return (enabled) => {
    if (isEnabled === enabled) {
      return;
    }
    isEnabled = enabled;
    for (const entry of materials) {
      if (entry) {
        entry.material.emissive.copy(entry.color);
        entry.material.emissiveIntensity = enabled ? entry.intensity : 0;
      }
    }
  };
}

function createSwitchPressToggle(object) {
  if (!object) {
    return () => {};
  }

  const restingY = object.position.y;
  let pressed = false;
  switchPressUpdates.push((deltaSeconds) => {
    const targetY = restingY - (pressed ? GAME_CONFIG.switch.pressDistance : 0);
    const blend = 1 - Math.exp(-20 * deltaSeconds);
    object.position.y += (targetY - object.position.y) * blend;
  });

  return (isPressed) => {
    pressed = isPressed;
  };
}

function resolveGameObjects(root) {
  gameObjects = {
    computerScreen: findComputerScreen(root),
    greenSwitch: findGameObject(root, "Green_Switch", ["green switch", "green button"]),
    yellowSwitch: findGameObject(root, "Yellow_Switch", ["yellow switch", "yellow button"]),
    gate: findGameObject(root, "Gate", ["door"]),
    redSiren: findGameObject(root, "Red_Siren", ["red"]),
    violetSwitch: findGameObject(root, "Violet_Switch", ["violet switch", "violet button"]),
    uvLight: findGameObject(root, "자외선등", ["UV_Light", "violet"]),
    mainMonster: findGameObject(root, MONSTER_OBJECT_NAMES.main),
    mainEnd: findGameObject(root, MONSTER_OBJECT_NAMES.mainEnd),
    crawler: findGameObject(root, MONSTER_OBJECT_NAMES.crawler),
    crawlerEnd: findGameObject(root, MONSTER_OBJECT_NAMES.crawlerEnd),
    shyboy: findGameObject(root, MONSTER_OBJECT_NAMES.shyboy),
    shyboyEnd: findGameObject(root, MONSTER_OBJECT_NAMES.shyboyEnd),
  };

  root.updateMatrixWorld(true);
  setGreenSwitchPressed = createSwitchPressToggle(gameObjects.greenSwitch);
  setYellowSwitchPressed = createSwitchPressToggle(gameObjects.yellowSwitch);
  setVioletSwitchPressed = createSwitchPressToggle(gameObjects.violetSwitch);
  initializeGasEffect(gameObjects.yellowSwitch);
  if (gameObjects.gate) {
    gateOpenPosition.copy(gameObjects.gate.position);
    gateTargetPosition.copy(gateOpenPosition);
    if (gameObjects.redSiren) {
      const redLightWorldPosition = gameObjects.redSiren.getWorldPosition(
        new THREE.Vector3(),
      );
      const redLightLocalPosition = gameObjects.gate.parent
        ? gameObjects.gate.parent.worldToLocal(redLightWorldPosition)
        : redLightWorldPosition;
      gateDirection.subVectors(redLightLocalPosition, gateOpenPosition);
      gateDirection.y = 0;
      if (gateDirection.lengthSq() === 0) {
        console.error("[Game] Gate and Red_Siren need different horizontal positions.");
      } else {
        gateDirection.normalize();
      }
    }
  }
  gateIsClosed = false;

  const setUvLightEmission = createEmissionToggle(
    gameObjects.uvLight,
    "자외선등",
    {
      color: GAME_CONFIG.uvLight.color,
      intensity: GAME_CONFIG.uvLight.emissiveIntensity,
    },
  );
  if (gameObjects.uvLight) {
    const uvLightWorldPosition = gameObjects.uvLight.getWorldPosition(
      new THREE.Vector3(),
    );
    uvLightFill = new THREE.PointLight(
      GAME_CONFIG.uvLight.color,
      GAME_CONFIG.uvLight.pointIntensity,
      GAME_CONFIG.uvLight.pointDistance,
      GAME_CONFIG.uvLight.decay,
    );
    uvLightFill.position.copy(uvLightWorldPosition);
    scene.add(uvLightFill);
    setUvLight = (enabled) => {
      setUvLightEmission(enabled);
      uvLightFill.visible = enabled;
      uvHaze.classList.toggle("visible", enabled);
    };
  }
  setUvLight(false);
  setSirenLight = createEmissionToggle(gameObjects.redSiren, "Red_Siren", {
    color: 0xff0000,
    intensity: GAME_CONFIG.siren.emissiveIntensity,
  });
  if (gameObjects.redSiren) {
    const redSirenWorldPosition = gameObjects.redSiren.getWorldPosition(
      new THREE.Vector3(),
    );
    redSirenFill = new THREE.PointLight(
      0xff0000,
      GAME_CONFIG.siren.pointIntensity,
      GAME_CONFIG.siren.pointDistance,
      GAME_CONFIG.siren.decay,
    );
    redSirenFill.position.copy(redSirenWorldPosition);
    scene.add(redSirenFill);
    const setRedSirenEmission = setSirenLight;
    setSirenLight = (enabled) => {
      setRedSirenEmission(enabled);
      redSirenFill.visible = enabled;
    };
  }
  setSirenLight(false);

  monsterMotion = createMonsterMotion(scene, activeCamera, gameObjects);
}

function updateCrawlerTargetApproachStage() {
  const runtime = monsterMotion?.runtimes.crawler;
  crawlerTargetApproachStage = runtime?.target ?? 0;
  crawlerActualApproachStage = runtime?.actual ?? 0;
  crawlerApproachPending = runtime?.pending ?? false;
}

function updateCrawlerThreat() {
  const crawler = monsterMotion?.runtimes.crawler;
  if (crawler?.actual > 0 && crawler.visible) {
    dialogueSystem.discoverEvent(
      "crawler_arm_seen_first",
      getLiveDialogueContext(),
    );
  }

  if (trigger2 < GAME_CONFIG.triggers.crawler.attack) {
    if (trigger2AttackPending) {
      console.info(
        `[Threat] Crawler attack canceled at trigger2=${trigger2}.`,
      );
    }
    trigger2AttackPending = false;
    trigger2AttackTriggered = false;
    return;
  }

  if (!trigger2AttackPending || trigger2AttackTriggered) {
    return;
  }

  if (!crawler) {
    return;
  }
  trigger2AttackPending = false;
  trigger2AttackTriggered = true;
  if (disableMonsterAttacksForTesting) {
    console.info("[Dialogue Test] Crawler attack suppressed.");
  } else {
    crawlerAttackEvent();
  }
}

function updateElapsedTime() {
  const gameTick = Math.min(
    Math.floor(gameElapsedSeconds),
    GAME_FLOW_CONFIG.ticksPerDay,
  );
  const hour = Math.min(
    Math.floor(gameTick / GAME_FLOW_CONFIG.ticksPerHour),
    GAME_FLOW_CONFIG.ticksPerDay / GAME_FLOW_CONFIG.ticksPerHour,
  );
  elapsedTimeDisplay.textContent = `AM${String(hour).padStart(2, "0")}`;
  computerUI.updateStatus();
}

function getTriggerProbabilities() {
  const triggerConfig = GAME_CONFIG.triggers;
  const dayIndex = Math.min(
    dayNumber - 1,
    triggerConfig.dayBaseProbabilityPercent.length - 1,
  );
  const baseProbability = triggerConfig.dayBaseProbabilityPercent[dayIndex];
  return {
    trigger1: baseProbability * triggerConfig.probabilityMultipliers.trigger1,
    trigger2: baseProbability * triggerConfig.probabilityMultipliers.trigger2,
    trigger3: baseProbability * triggerConfig.probabilityMultipliers.trigger3,
  };
}

function updateAdminPanel() {
  if (!isAdminMode) {
    return;
  }

  adminSkipPm11Button.disabled =
    gameFlowPhase !== "standby" || scenePreviewKind !== null;
  for (const button of adminScenePreviewButtons) {
    button.disabled = scenePreviewKind !== null;
  }
  adminAffectionRange.disabled = scenePreviewKind !== null;
  adminAffectionInput.disabled = scenePreviewKind !== null;
  for (const button of adminDayButtons) {
    button.disabled = scenePreviewKind !== null;
  }
  if (scenePreviewKind !== null && !scenePreviewEventStarted) {
    adminScenePreviewStatus.textContent =
      `${Math.ceil(scenePreviewCountdownSeconds)}초 후 장면 시작 · 일반 근무 속도`;
    adminScenePreviewStatus.hidden = false;
  } else {
    adminScenePreviewStatus.textContent = "";
    adminScenePreviewStatus.hidden = true;
  }
  const probabilities = getTriggerProbabilities();
  const yellowElapsed =
    gasEnabled && yellowDefenseActivatedAt !== null
      ? Math.max(0, gameElapsedSeconds - yellowDefenseActivatedAt)
      : 0;
  const yellowDefenseReady =
    gasEnabled &&
    yellowElapsed >= GAME_CONFIG.gas.defensePreparationSeconds;

  adminDayValue.textContent = String(dayNumber);
  adminTimeValue.textContent =
    `${gameElapsedSeconds.toFixed(1)} / ${GAME_FLOW_CONFIG.ticksPerDay}.0초`;
  adminAffectionValue.textContent =
    `${affection} / ${DIALOGUE_CONFIG.affection.maximum}`;
  if (document.activeElement !== adminAffectionInput) {
    adminAffectionInput.value = String(affection);
  }
  if (document.activeElement !== adminAffectionRange) {
    adminAffectionRange.value = String(affection);
  }
  adminBatteryValue.textContent = String(batteryLevel);
  adminTrigger1Value.textContent =
    `${trigger1} / ${GAME_CONFIG.triggers.maximum}`;
  adminTrigger2Value.textContent =
    `${trigger2} / ${GAME_CONFIG.triggers.maximum}`;
  adminTrigger3Value.textContent =
    `${trigger3} / ${GAME_CONFIG.triggers.maximum}`;
  adminMonsterGuideDayValue.textContent = String(dayNumber);
  adminMonsterProbabilityValues.main.textContent =
    `${probabilities.trigger1.toFixed(2)}%`;
  adminMonsterProbabilityValues.crawler.textContent =
    `${probabilities.trigger2.toFixed(2)}%`;
  adminMonsterProbabilityValues.shyGuy.textContent =
    `${probabilities.trigger3.toFixed(2)}%`;
  adminPowerStateValue.textContent =
    `${gateIsClosed ? "닫힘" : "열림"} / ${uvEnabled ? "켜짐" : "꺼짐"}`;
  adminGasStateValue.textContent =
    `${yellowElapsed.toFixed(1)} / ` +
    `${GAME_CONFIG.gas.defensePreparationSeconds}.0초 · ` +
    `${yellowDefenseReady ? "방어 중" : gasEnabled ? "준비 중" : "꺼짐"}`;
  adminCrawlerStageValue.textContent =
    `${crawlerActualApproachStage} / ${crawlerTargetApproachStage}`;
  adminCrawlerPendingValue.textContent =
    `${crawlerApproachPending ? "접근 보류" : "접근 없음"} · ` +
    `${trigger2AttackPending ? "공격 보류" : "공격 없음"}`;
  for (const button of adminDayButtons) {
    button.setAttribute(
      "aria-pressed",
      String(Number(button.dataset.day) === dayNumber),
    );
  }
}

function updateBatteryDisplay() {
  batteryValueDisplay.textContent = String(batteryLevel);
  batteryStatus.setAttribute("aria-label", `배터리 ${batteryLevel}`);
}

function resetThreatSystem() {
  processedGameSecond = 0;
  trigger1 = 0;
  trigger2 = 0;
  trigger3 = 0;
  trigger1AttackTriggered = false;
  trigger2AttackPending = false;
  trigger2AttackTriggered = false;
  trigger3AttackTriggered = false;
  yellowDefenseActivatedAt = null;
  crawlerTargetApproachStage = 0;
  crawlerActualApproachStage = 0;
  crawlerApproachPending = false;
  monsterMotion?.reset();

  console.info(`[Threat] Day ${dayNumber} trigger state reset.`);
}

function resetStageSystems() {
  computerUI.close();
  gameElapsedSeconds = 0;
  stopIndividualAmbientSounds();
  monsterWarningAudios.forEach(stopEffectSound);
  stopShyGuyWarningSound();
  stopGasSound();
  stopDoorSound();
  stopEffectSound(violetAudio);
  stopEffectSound(radioAudio);
  setGreenSwitchPressed(false);
  setYellowSwitchPressed(false);
  setVioletSwitchPressed(false);
  setGasEnabled(false);
  gasHazeOpacity = 0;
  gasFadeStartOpacity = 0;
  gasFadeElapsed = 0;
  gasEmissionElapsed = 0;
  gasHaze.style.opacity = "0";
  for (const particle of gasParticles) {
    particle.active = false;
    particle.sprite.visible = false;
  }
  batteryLevel = GAME_CONFIG.battery.initialLevel;
  gateBatteryDrainSeconds = 0;
  uvBatteryDrainSeconds = 0;
  updateBatteryDisplay();
  stopRedSiren();

  gateIsClosed = false;
  if (gameObjects?.gate) {
    gameObjects.gate.position.copy(gateOpenPosition);
    gateTargetPosition.copy(gateOpenPosition);
  }
  uvEnabled = false;
  setUvLight(false);

  resetThreatSystem();
  updateElapsedTime();
}

function beginScenePreview(kind) {
  const previewEvent = SCENE_PREVIEW_EVENTS[kind];
  if (!isAdminMode || !previewEvent || scenePreviewKind !== null) {
    return;
  }

  scenePreviewKind = kind;
  scenePreviewCountdownSeconds =
    GAME_FLOW_CONFIG.scenePreviewCountdownSeconds;
  scenePreviewEventStarted = false;
  if (previewEvent.day) {
    dayNumber = previewEvent.day;
  }
  if (previewEvent.type === "hint") {
    affection = DIALOGUE_CONFIG.affection.maximum;
  }

  clearGameTestOverrides();
  if (isDialogueDevMode) {
    dialogueDevPanel.hidden = true;
  }
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  stopAmbientSound();
  computerUI.close({ restoreFocus: false });
  dialogueSystem.stopForDeath();
  dialogueSystem.resetForNewGame();
  narrativeEnding.reset();
  resetRadioConversation();
  if (deathSequence) {
    deathGeneration += 1;
    stopEffectSound(deathSequence.audio);
    deathSequence = undefined;
  }

  container.classList.remove("death-active");
  deathFade.classList.remove("is-visible");
  gameOverOverlay.hidden = true;
  endingChoice.hidden = true;
  document.querySelector("#ending-choice-error").hidden = true;
  transitionOverlay.hidden = true;
  transitionOverlay.classList.remove("visible");
  titleEntryFade.hidden = true;
  titleEntryFade.classList.remove("is-revealing");
  startScreen.hidden = true;
  elapsedTimeDisplay.hidden = false;
  turnDirection = 0;
  currentYaw = 0;
  if (activeCamera && baseCameraQuaternion) {
    activeCamera.quaternion.copy(baseCameraQuaternion);
  }

  factConfirmed = false;
  folderSecurity.failuresToday = 0;
  folderSecurity.hintRevealed = false;
  folderSecurity.unlocked = false;
  dayCheckpoint = undefined;
  gameFlowPhase = "standby";
  flowTimer = 0;
  resetStageSystems();
  enterWorkStartPhase();
  dialogueSystem.skipPrework();
  if (!startWork()) {
    console.error(`[Scene Preview] Could not start ${kind}.`);
    finishScenePreview();
    return;
  }
  startAmbientSound();
  adminPanel.hidden = false;
  updateAdminPanel();
}

function launchScenePreview() {
  const previewEvent = SCENE_PREVIEW_EVENTS[scenePreviewKind];
  if (!previewEvent || scenePreviewEventStarted) {
    return;
  }

  scenePreviewEventStarted = true;
  adminScenePreviewStatus.textContent = "";
  adminScenePreviewStatus.hidden = true;
  adminPanel.hidden = true;
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  let started = false;
  if (previewEvent.type === "death") {
    started = startDeathSequence(previewEvent.monster);
  } else if (previewEvent.type === "ending") {
    started = beginNarrativeEnding(previewEvent.kind);
    document.querySelector("#dialogue-dev-reset-ending").hidden = true;
  } else if (previewEvent.type === "hint") {
    started = dialogueSystem.startDay4HintDialogue({ restart: true });
  }

  if (!started) {
    console.error(`[Scene Preview] Could not launch ${scenePreviewKind}.`);
    finishScenePreview();
  }
}

function updateScenePreview(deltaSeconds) {
  if (scenePreviewKind === null || scenePreviewEventStarted) {
    return;
  }
  scenePreviewCountdownSeconds = Math.max(
    0,
    scenePreviewCountdownSeconds - deltaSeconds,
  );
  if (scenePreviewCountdownSeconds === 0) {
    launchScenePreview();
  }
}

function finishScenePreview() {
  if (scenePreviewKind === null) {
    return;
  }

  scenePreviewKind = null;
  scenePreviewCountdownSeconds = 0;
  scenePreviewEventStarted = false;
  if (deathSequence) {
    deathGeneration += 1;
    stopEffectSound(deathSequence.audio);
    deathSequence = undefined;
  }
  narrativeEnding.reset();
  container.classList.remove("death-active");
  deathFade.classList.remove("is-visible");
  gameOverOverlay.hidden = true;
  endingChoice.hidden = true;
  transitionOverlay.hidden = true;
  transitionOverlay.classList.remove("visible");
  factConfirmed = false;
  folderSecurity.failuresToday = 0;
  folderSecurity.hintRevealed = false;
  folderSecurity.unlocked = false;
  resetRadioConversation();
  dialogueSystem.resetForNewGame();
  resetStageSystems();
  turnDirection = 0;
  currentYaw = 0;
  if (activeCamera && baseCameraQuaternion) {
    activeCamera.quaternion.copy(baseCameraQuaternion);
  }
  gameFlowPhase = "standby";
  flowTimer = 0;
  enterWorkStartPhase();
  startAmbientSound();
  adminPanel.hidden = false;
  updateAdminPanel();
  adminScenePreviewButtons[0]?.focus();
}

function showDayTitle(day) {
  computerUI.close();
  transitionOverlay.hidden = false;
  transitionOverlay.classList.remove("visible");
  dayTitle.textContent = `day${day}`;
  void transitionOverlay.offsetWidth;
  transitionOverlay.classList.add("visible");
  elapsedTimeDisplay.textContent = "PM11";
  elapsedTimeDisplay.hidden = false;
  gameFlowPhase = "day-title";
  flowTimer = GAME_FLOW_CONFIG.dayTitleSeconds;
}

function enterWorkStartPhase() {
  gameFlowPhase = "standby";
  elapsedTimeDisplay.textContent = "PM11";
  elapsedTimeDisplay.hidden = false;
  dayCheckpoint = {
    day: dayNumber,
    affection,
    factConfirmed,
    folderSecurity: { ...folderSecurity },
    dialogue: dialogueSystem.createCheckpoint(),
  };
  dialogueSystem.beginDay(dayNumber, "PM11");
  dialogueSystem.resumePending();
}

function startGame(adminMode, enteredName, staffId) {
  if (!gameReady || !dialogueDataReady || gameFlowPhase !== "menu") {
    return;
  }

  scenePreviewKind = null;
  scenePreviewCountdownSeconds = 0;
  scenePreviewEventStarted = false;
  if (!enteredName) {
    console.error("[Game] Cannot start without a player name.");
    return;
  }
  playerName = enteredName;
  selectedStaff = staffMembers[staffId];
  updateStaffDisplay();
  startAmbientSound();
  void ensureSwitchAudioLoaded()
    .then(() => {
      if (soundAudioContext?.state === "suspended") {
        return soundAudioContext.resume();
      }
      return undefined;
    })
    .catch((error) => {
      console.error("[Game] Could not preload switch sound.", error);
    });
  void loadShyGuyWarningAudio().catch((error) => {
    console.error("[Game] Could not preload Shy Boy sound.", error);
  });
  isAdminMode = adminMode;
  dayNumber = 1;
  dayCheckpoint = undefined;
  folderSecurity.failuresToday = 0;
  folderSecurity.hintRevealed = false;
  folderSecurity.unlocked = false;
  factConfirmed = false;
  document.querySelector("#dialogue-dev-password-unlocked").checked = false;
  affection = DIALOGUE_CONFIG.affection.initial;
  dialogueSystem.resetForNewGame();
  resetDialogueTestSession();
  resetStageSystems();
  titleEntryFade.hidden = false;
  titleEntryFade.classList.remove("is-revealing");
  void titleEntryFade.offsetWidth;
  startScreen.hidden = true;
  titleEntryFade.classList.add("is-revealing");
  elapsedTimeDisplay.hidden = true;
  adminPanel.hidden = !isAdminMode;
  updateAdminPanel();
  showDayTitle(dayNumber);
}

function resetGame() {
  if (!gameReady) {
    return;
  }

  scenePreviewKind = null;
  scenePreviewCountdownSeconds = 0;
  scenePreviewEventStarted = false;
  adminScenePreviewStatus.textContent = "";
  adminScenePreviewStatus.hidden = true;
  stopAmbientSound();
  computerUI.close();
  folderSecurity.failuresToday = 0;
  folderSecurity.hintRevealed = false;
  folderSecurity.unlocked = false;
  document.querySelector("#dialogue-dev-password-unlocked").checked = false;
  stopIndividualAmbientSounds();
  resetRadioConversation();
  isAdminMode = false;
  playerName = "";
  factConfirmed = false;
  narrativeEnding.reset();
  endingChoice.hidden = true;
  playerNameInput.value = "";
  registrationOverlay.hidden = true;
  registrationSubmit.disabled = true;
  registrationComposing = false;
  pendingTitleStart = null;
  startScreen.classList.remove("is-loading");
  titleLoadingStatus.hidden = true;
  titleLoadingStatus.textContent = "시스템 초기화 중...";
  titleEntryFade.hidden = true;
  titleEntryFade.classList.remove("is-revealing");
  affection = DIALOGUE_CONFIG.affection.initial;
  dayNumber = 1;
  dayCheckpoint = undefined;
  gameFlowPhase = "menu";
  flowTimer = 0;
  turnDirection = 0;
  currentYaw = 0;
  if (activeCamera && baseCameraQuaternion) {
    activeCamera.quaternion.copy(baseCameraQuaternion);
  }
  dialogueSystem.resetForNewGame();
  resetDialogueTestSession();
  clearGameTestOverrides();
  resetStageSystems();

  transitionOverlay.hidden = true;
  transitionOverlay.classList.remove("visible");
  dayTitle.textContent = "";
  elapsedTimeDisplay.hidden = true;
  adminPanel.hidden = true;
  startScreen.hidden = false;
  updateGameStartAvailability();
}

function selectAdminDay(selectedDay) {
  if (
    !isAdminMode ||
    !Number.isInteger(selectedDay) ||
    selectedDay < 1 ||
    selectedDay > GAME_CONFIG.triggers.dayBaseProbabilityPercent.length
  ) {
    return;
  }

  dialogueSystem.skipPrework();
  dayNumber = selectedDay;
  dayCheckpoint = undefined;
  dialogueSystem.onDayEnd();
  resetRadioConversation();
  turnDirection = 0;
  currentYaw = 0;
  if (activeCamera && baseCameraQuaternion) {
    activeCamera.quaternion.copy(baseCameraQuaternion);
  }
  resetStageSystems();
  startScreen.hidden = true;
  elapsedTimeDisplay.hidden = false;
  showDayTitle(dayNumber);
  updateAdminPanel();
}

function startWork() {
  if (gameFlowPhase !== "standby" || !dialogueSystem.workStartUnlocked) {
    return false;
  }

  gameElapsedSeconds = 0;
  updateElapsedTime();
  gameFlowPhase = "playing";
  dialogueSystem.beginWork();
  return true;
}

function completeCurrentWork() {
  if (gameFlowPhase !== "playing" || gameElapsedSeconds < GAME_FLOW_CONFIG.ticksPerDay) {
    return false;
  }
  gameFlowPhase = dayNumber === 5 ? "work-complete" : "day-end-delay";
  flowTimer = GAME_FLOW_CONFIG.dayEndDelaySeconds;
  if (dayNumber !== 5) {
    computerUI.close();
  }
  resetRadioConversation();
  dialogueSystem.completeDay(dayNumber);
  dialogueSystem.onDayEnd();
  turnDirection = 0;
  stopRedSiren();
  monsterWarningAudios.forEach(stopEffectSound);
  stopShyGuyWarningSound();
  computerUI.updateStatus();
  return true;
}

function advanceToNextDay() {
  endingChoice.hidden = true;
  document.querySelector("#ending-choice-error").hidden = true;
  dayNumber += 1;
  folderSecurity.failuresToday = 0;
  updateDialogueTestState();
  resetStageSystems();
  showDayTitle(dayNumber);
}

function beginNarrativeEnding(kind) {
  if (["normal-ending", "hidden-ending", "ending-complete", "death-sequence", "death-fade", "game-over", "restarting"].includes(gameFlowPhase)) {
    return false;
  }
  if (!narrativeEnding.start(kind, dayNumber)) {
    return false;
  }
  gameFlowPhase = kind === "normal" ? "normal-ending" : "hidden-ending";
  document.querySelector("#dialogue-dev-reset-ending").hidden = !(isDialogueDevMode && isAdminMode);
  endingChoice.hidden = true;
  computerUI.close({ restoreFocus: false });
  dialogueSystem.stopForDeath();
  resetRadioConversation();
  turnDirection = 0;
  stopAmbientSound();
  stopIndividualAmbientSounds();
  monsterWarningAudios.forEach(stopEffectSound);
  stopShyGuyWarningSound();
  stopRedSiren();
  stopGasSound();
  stopEffectSound(violetAudio);
  stopDoorSound();
  stopEffectSound(radioAudio);
  updateDialogueTestState();
  return true;
}

function finishWork() {
  if (dayNumber !== 5 || gameFlowPhase !== "work-complete") {
    return false;
  }
  return beginNarrativeEnding("normal");
}

endingChoiceWork.addEventListener("click", () => {
  if (gameFlowPhase === "ending-choice") {
    advanceToNextDay();
  }
});
endingChoiceLeave.addEventListener("click", () => {
  if (gameFlowPhase === "ending-choice") {
    if (!beginNarrativeEnding("hidden")) {
      document.querySelector("#ending-choice-error").hidden = false;
    }
  }
});
endingChoice.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
  } else if (event.key === "Tab") {
    if (event.shiftKey && document.activeElement === endingChoiceWork) {
      event.preventDefault();
      endingChoiceLeave.focus();
    } else if (!event.shiftKey && document.activeElement === endingChoiceLeave) {
      event.preventDefault();
      endingChoiceWork.focus();
    }
  }
});

function updateGameFlow(deltaSeconds) {
  if (["menu", "standby", "work-complete", "ending-choice", "normal-ending", "hidden-ending", "ending-complete", "death-sequence", "death-fade", "game-over", "restarting"].includes(gameFlowPhase)) {
    return;
  }

  if (gameFlowPhase === "playing") {
    const previousGameTime = gameElapsedSeconds;
    const activeDeltaSeconds = Math.min(
      deltaSeconds * GAME_FLOW_CONFIG.timeMultiplier *
        (isAdminMode && scenePreviewKind === null
          ? GAME_FLOW_CONFIG.adminTimeMultiplier
          : 1),
      GAME_FLOW_CONFIG.ticksPerDay - gameElapsedSeconds,
    );
    gameElapsedSeconds += activeDeltaSeconds;
    updateElapsedTime();
    let simulatedGameTime = previousGameTime;
    const currentGameSecond = Math.floor(gameElapsedSeconds);
    while (processedGameSecond < currentGameSecond) {
      const nextGameSecond = processedGameSecond + 1;
      const stepSeconds = Math.max(0, nextGameSecond - simulatedGameTime);
      if (stepSeconds > 0) {
        updatePlayingSystems(stepSeconds, nextGameSecond);
        if (gameFlowPhase !== "playing") {
          return;
        }
      }
      simulatedGameTime = nextGameSecond;
      processedGameSecond = nextGameSecond;
      processTriggerTick(processedGameSecond);
      if (gameFlowPhase !== "playing") {
        return;
      }
      processIndividualAmbientTick(processedGameSecond);
      if (scenePreviewKind === null) {
        dialogueSystem.tryStartDay4HintDialogue();
      }
      dialogueSystem.onGameTimeTick(
        processedGameSecond,
        (dayNumber - 1) * GAME_FLOW_CONFIG.ticksPerDay + processedGameSecond,
      );
    }
    const remainingSeconds = gameElapsedSeconds - simulatedGameTime;
    if (remainingSeconds > 0) {
      updatePlayingSystems(remainingSeconds, gameElapsedSeconds);
    } else {
      updateCrawlerThreat();
    }
    if (gameFlowPhase !== "playing") {
      return;
    }

    if (gameElapsedSeconds >= GAME_FLOW_CONFIG.ticksPerDay) {
      completeCurrentWork();
    }
    return;
  }

  if (gameFlowPhase === "day-end-delay") {
    updateGate(deltaSeconds);
    flowTimer -= deltaSeconds;
    if (flowTimer <= 0) {
      if (factConfirmed) {
        gameFlowPhase = "ending-choice";
        endingChoice.hidden = false;
        endingChoiceWork.focus();
      } else {
        advanceToNextDay();
      }
    }
    return;
  }

  flowTimer -= deltaSeconds;
  if (flowTimer > 0) {
    return;
  }

  if (gameFlowPhase === "day-title") {
    gameFlowPhase = "fade-out";
    flowTimer = GAME_FLOW_CONFIG.transitionSeconds;
    transitionOverlay.classList.remove("visible");
  } else if (gameFlowPhase === "fade-out") {
    transitionOverlay.hidden = true;
    enterWorkStartPhase();
  }
}

function updatePlayingSystems(deltaSeconds, simulationTime) {
  updateGate(deltaSeconds);
  updateBattery(deltaSeconds);
  updateGas(deltaSeconds);
  updateSiren(simulationTime);
  updateCrawlerThreat();
}

function updateBattery(deltaSeconds) {
  if (batteryLevel <= 0 || disableBatteryDrainForTesting) {
    return;
  }

  if (gateIsClosed) {
    gateBatteryDrainSeconds += deltaSeconds;
  }
  if (uvEnabled) {
    uvBatteryDrainSeconds += deltaSeconds;
  }

  let drainedUnits = 0;
  while (gateBatteryDrainSeconds >= GAME_CONFIG.battery.gateDrainIntervalSeconds) {
    gateBatteryDrainSeconds -= GAME_CONFIG.battery.gateDrainIntervalSeconds;
    drainedUnits += 1;
  }
  while (uvBatteryDrainSeconds >= GAME_CONFIG.battery.uvDrainIntervalSeconds) {
    uvBatteryDrainSeconds -= GAME_CONFIG.battery.uvDrainIntervalSeconds;
    drainedUnits += 1;
  }

  if (drainedUnits > 0) {
    const previousBatteryLevel = batteryLevel;
    batteryLevel = Math.max(0, batteryLevel - drainedUnits);
    if (previousBatteryLevel > 20 && batteryLevel <= 20) {
      dialogueSystem.discoverEvent(
        "battery_low_first",
        getLiveDialogueContext(),
      );
    }
    if (previousBatteryLevel > 0 && batteryLevel === 0) {
      forcePowerDown();
    }
    updateBatteryDisplay();
  }
}

function forcePowerDown() {
  gateIsClosed = false;
  gateBatteryDrainSeconds = 0;
  uvBatteryDrainSeconds = 0;
  setGreenSwitchPressed(false);
  if (gameObjects?.gate) {
    gateTargetPosition.copy(gateOpenPosition);
  }

  uvEnabled = false;
  stopEffectSound(violetAudio);
  setVioletSwitchPressed(false);
  setUvLight(false);
  console.warn(
    "[Power] Battery depleted; gate and UV system forced off, gate opening.",
  );
}

function updateGate(deltaSeconds) {
  const gate = gameObjects?.gate;
  if (!gate) {
    return;
  }

  const difference = gateTargetPosition.clone().sub(gate.position);
  const distance = difference.length();
  const step = GAME_CONFIG.gate.speed * deltaSeconds;
  if (distance > 0 && step > 0) {
    const audio = gateIsClosed ? doorAudio : doorOpeningAudio;
    if (activeDoorAudio !== audio) {
      stopDoorSound();
      activeDoorAudio = audio;
      playEffectSound(audio);
    }
    if (gateIsClosed) {
      const timeMultiplier = gameFlowPhase === "playing"
        ? GAME_FLOW_CONFIG.timeMultiplier *
          (isAdminMode && scenePreviewKind === null
            ? GAME_FLOW_CONFIG.adminTimeMultiplier
            : 1)
        : 1;
      const fadeDistance = GAME_CONFIG.gate.speed * timeMultiplier * GAME_CONFIG.gate.closingSoundFadeSeconds;
      doorAudio.volume =
        GAME_CONFIG.gate.soundVolume *
        Math.min(1, Math.max(0, distance - step) / fadeDistance);
    }
  }
  if (distance <= step) {
    gate.position.copy(gateTargetPosition);
    stopDoorSound();
  } else {
    gate.position.addScaledVector(difference, step / distance);
  }
}

function crossedThreshold(previous, current, threshold) {
  return previous < threshold && current >= threshold;
}

function playEffectSound(audio) {
  audio.currentTime = 0;
  const playback = audio.play();
  if (playback) {
    playback.catch((error) => {
      if (error.name !== "AbortError") {
        console.error(`[Game] Could not play sound: ${audio.src}`, error);
      }
    });
  }
}

function stopEffectSound(audio) {
  audio.pause();
  audio.currentTime = 0;
}

function stopDoorSound() {
  if (activeDoorAudio) {
    stopEffectSound(activeDoorAudio);
    activeDoorAudio.volume = GAME_CONFIG.gate.soundVolume;
    activeDoorAudio = undefined;
  }
}

function clampTrigger(value) {
  return THREE.MathUtils.clamp(
    value,
    GAME_CONFIG.triggers.minimum,
    GAME_CONFIG.triggers.maximum,
  );
}

function rollTriggerIncrease(name, value, probabilityPercent) {
  if (Math.random() * 100 >= probabilityPercent) {
    return value;
  }

  const increasedValue = clampTrigger(
    value + GAME_CONFIG.triggers.increasePerSuccess,
  );
  const actualIncrease = increasedValue - value;
  if (actualIncrease > 0) {
    console.debug(`[Threat] ${name} +${actualIncrease} (${value} -> ${increasedValue}).`);
  }
  return increasedValue;
}

function activateRedSiren(startedAt) {
  if (alarmActive) {
    return;
  }

  alarmActive = true;
  alarmStartedAt = startedAt;
  dialogueSystem.discoverEvent(
    "front_alarm_first",
    getLiveDialogueContext(),
  );
  console.info("[Threat Event] Front monster red siren activated.");
  const playback = sirenAudio.play();
  if (playback) {
    playback.catch((error) => {
      console.error(`[Game] Could not play siren audio: ${GAME_CONFIG.siren.audioUrl}`, error);
    });
  }
}

function stopRedSiren() {
  alarmActive = false;
  setSirenLight(false);
  sirenAudio.pause();
  sirenAudio.currentTime = 0;
}

function startAmbientSound() {
  ambientAudio.loop = true;
  ambientAudio.volume = 0.45;
  const playback = ambientAudio.play();
  if (playback) {
    playback.catch((error) => {
      console.error(
        `[Game] Could not start ambient sound: ${GAME_CONFIG.ambient.soundUrl}`,
        error,
      );
    });
  }
}

function stopAmbientSound() {
  ambientAudio.pause();
  ambientAudio.currentTime = 0;
}

function stopIndividualAmbientSounds() {
  individualAmbientGeneration += 1;
  for (const audio of individualAmbientAudios.values()) {
    audio.pause();
    audio.currentTime = 0;
  }
}

async function playIndividualAmbientSound() {
  if (individualAmbientRequestPending) {
    console.debug("[Ambient] Individual ambient selection is already pending.");
    return;
  }
  const alreadyPlaying = Array.from(individualAmbientAudios.values()).some(
    (audio) => !audio.paused,
  );
  if (alreadyPlaying) {
    console.debug(
      "[Ambient] Individual ambient deferred while another is playing.",
    );
    return;
  }

  individualAmbientRequestPending = true;
  const generation = individualAmbientGeneration;
  try {
    const directoryUrl = new URL(
      GAME_CONFIG.ambient.individual.directoryUrl,
      window.location.href,
    );
    const response = await fetch(directoryUrl, { cache: "no-store" });
    if (!response.ok && response.status !== 404) {
      throw new Error(`Directory request failed: HTTP ${response.status}`);
    }
    const listing = response.ok
      ? new DOMParser().parseFromString(await response.text(), "text/html")
      : null;
    const fileList = listing?.querySelector("#files");
    const soundUrls = fileList
      ? Array.from(fileList.querySelectorAll("a[href]"))
        .map((link) => new URL(link.getAttribute("href"), directoryUrl))
        .filter((url) => {
          const name = url.pathname.slice(directoryUrl.pathname.length);
          return (
            url.origin === directoryUrl.origin &&
            url.pathname.startsWith(directoryUrl.pathname) &&
            !name.includes("/") &&
            /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(name)
          );
        })
        .map((url) => url.href)
      : GAME_CONFIG.ambient.individual.staticFiles.map(
        (name) => new URL(name, directoryUrl).href,
      );
    if (!fileList) {
      console.info("[Ambient] Directory listing unavailable; using configured static files.");
    }
    if (soundUrls.length === 0) {
      throw new Error("The individual ambient directory has no audio files.");
    }
    if (generation !== individualAmbientGeneration || gameFlowPhase !== "playing") {
      return;
    }

    const soundUrl = soundUrls[Math.floor(Math.random() * soundUrls.length)];
    let audio = individualAmbientAudios.get(soundUrl);
    if (!audio) {
      audio = new Audio(soundUrl);
      audio.preload = "auto";
      audio.loop = false;
      audio.volume = 0.55;
      individualAmbientAudios.set(soundUrl, audio);
    }
    audio.currentTime = 0;
    await audio.play();
  } catch (error) {
    console.error("[Ambient] Could not select or play individual ambient sound.", error);
  } finally {
    individualAmbientRequestPending = false;
  }
}

function processIndividualAmbientTick(gameSecond) {
  const interval =
    GAME_CONFIG.ambient.individual.intervalGameSeconds;
  if (
    interval <= 0 ||
    gameSecond % interval !== 0
  ) {
    return;
  }
  if (Math.random() < GAME_CONFIG.ambient.individual.chance) {
    void playIndividualAmbientSound();
  }
}

function getSoundAudioContext() {
  if (!soundAudioContext) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      soundAudioContext = new AudioContextClass();
    }
  }
  return soundAudioContext;
}

async function playGasSound() {
  const generation = ++gasAudioGeneration;
  try {
    const context = getSoundAudioContext();
    if (!context) {
      throw new Error("Web Audio is not available.");
    }
    if (context.state === "suspended") {
      await context.resume();
    }
    if (!gasAudioBuffer) {
      const response = await fetch(GAME_CONFIG.gas.soundUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      gasAudioBuffer = await context.decodeAudioData(await response.arrayBuffer());
    }
    if (generation !== gasAudioGeneration) {
      return;
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    const startTime = context.currentTime;
    const duration = GAME_CONFIG.gas.soundDurationSeconds;
    source.buffer = gasAudioBuffer;
    source.connect(gain);
    gain.connect(context.destination);
    gain.gain.setValueAtTime(1, startTime);
    gain.gain.linearRampToValueAtTime(0, startTime + duration);
    source.addEventListener("ended", () => {
      if (gasAudioSource === source) {
        gasAudioSource = undefined;
      }
      source.disconnect();
      gain.disconnect();
    });
    source.start(startTime, 0, duration);
    gasAudioSource = source;
  } catch (error) {
    console.error(`[Game] Could not play gas sound: ${GAME_CONFIG.gas.soundUrl}`, error);
  }
}

function stopGasSound() {
  gasAudioGeneration += 1;
  if (gasAudioSource) {
    gasAudioSource.stop();
    gasAudioSource = undefined;
  }
}

async function ensureSwitchAudioLoaded() {
  const context = getSoundAudioContext();
  if (context && !switchAudioBuffer) {
    const response = await fetch(GAME_CONFIG.switch.soundUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    switchAudioBuffer = await context.decodeAudioData(
      await response.arrayBuffer(),
    );
  }
}

async function playSwitchSound() {
  try {
    await ensureSwitchAudioLoaded();
    if (soundAudioContext && switchAudioBuffer) {
      if (soundAudioContext.state === "suspended") {
        await soundAudioContext.resume();
      }
      const source = soundAudioContext.createBufferSource();
      const gain = soundAudioContext.createGain();
      gain.gain.value = 2.5;
      source.buffer = switchAudioBuffer;
      source.connect(gain);
      gain.connect(soundAudioContext.destination);
      source.start(0);
      source.addEventListener("ended", () => {
        source.disconnect();
        gain.disconnect();
      });
      console.debug("[Game] Switch sound played.");
      return;
    }
  } catch (error) {
    console.error(
      `[Game] Could not decode switch sound: ${GAME_CONFIG.switch.soundUrl}`,
      error,
    );
  }

  try {
    switchAudio.pause();
    switchAudio.currentTime = 0;
    switchAudio.volume = 1;
    await switchAudio.play();
  } catch (error) {
    console.error(
      `[Game] Could not play switch sound: ${GAME_CONFIG.switch.soundUrl}`,
      error,
    );
  }
}

function frontMonsterScreamEvent() {
  playEffectSound(mainWarningAudio);
}

function barrierKnockEvent() {
  console.info("[Threat Event] Barrier knock sound placeholder.");
}

function crawlerCrawlSoundEvent(threshold, volume) {
  if (threshold === GAME_CONFIG.triggers.warningEvents[0].threshold) {
    dialogueSystem.discoverEvent(
      "crawler_crawl_first",
      getLiveDialogueContext(),
    );
  }
  for (const audio of crawlerWarningAudios) {
    audio.volume = volume;
    playEffectSound(audio);
  }
}

function shyGuyLaughEvent(threshold, volume) {
  if (threshold === GAME_CONFIG.triggers.warningEvents[0].threshold) {
    dialogueSystem.discoverEvent(
      "shy_laugh_first",
      getLiveDialogueContext(),
    );
  }
  void playShyGuyWarningSound(volume);
}

function loadShyGuyWarningAudio() {
  const context = getSoundAudioContext();
  if (!context) {
    return Promise.reject(new Error("Web Audio is not available."));
  }
  if (!shyGuyAudioBufferPromise) {
    shyGuyAudioBufferPromise = fetch(GAME_CONFIG.triggers.shyGuy.soundUrl)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .catch((error) => {
        shyGuyAudioBufferPromise = undefined;
        throw error;
      });
  }
  return shyGuyAudioBufferPromise;
}

function stopShyGuyWarningSound() {
  shyGuyAudioGeneration += 1;
  if (shyGuyAudioSource) {
    shyGuyAudioSource.stop();
    shyGuyAudioSource = undefined;
  }
}

async function playShyGuyWarningSound(volume) {
  stopShyGuyWarningSound();
  const generation = shyGuyAudioGeneration;
  try {
    const buffer = await loadShyGuyWarningAudio();
    const context = getSoundAudioContext();
    if (context.state === "suspended") {
      await context.resume();
    }
    if (generation !== shyGuyAudioGeneration) {
      return;
    }
    const segments = GAME_CONFIG.triggers.shyGuy.laughSegments;
    const [start, end] = segments[Math.floor(Math.random() * segments.length)];
    if (end > buffer.duration) {
      throw new Error(`Laugh segment ends after audio duration: ${end}s.`);
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    const startTime = context.currentTime;
    const duration = end - start;
    const fade = Math.min(0.02, duration / 2);
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + fade);
    gain.gain.setValueAtTime(volume, startTime + duration - fade);
    gain.gain.linearRampToValueAtTime(0, startTime + duration);
    source.addEventListener("ended", () => {
      if (shyGuyAudioSource === source) {
        shyGuyAudioSource = undefined;
      }
      source.disconnect();
      gain.disconnect();
    });
    source.start(startTime, start, duration);
    shyGuyAudioSource = source;
  } catch (error) {
    console.error("[Game] Could not play Shy Boy sound.", error);
  }
}

function getCrawlerAttackDestination(runtime, targetRotation) {
  const object = runtime.object;
  const originalRotation = object.quaternion.clone();
  const attackTilt = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    DEATH_CONFIG.crawlerTiltRadians,
  );
  object.quaternion.copy(runtime.rotation).multiply(attackTilt);
  object.updateWorldMatrix(true, false);

  const direction = runtime.destination.clone().sub(runtime.start).setY(0).normalize();
  const positions = object.geometry.getAttribute("position");
  const vertices = [];
  let minimum = Infinity;
  let maximum = -Infinity;
  for (let index = 0; index < positions.count; index += 1) {
    const vertex = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(object.matrixWorld);
    const distance = vertex.dot(direction);
    vertices.push({ vertex, distance });
    minimum = Math.min(minimum, distance);
    maximum = Math.max(maximum, distance);
  }
  // The hand is the leading end of the crawler's single mesh.
  const hand = vertices
    .filter(({ distance }) => distance >= minimum + (maximum - minimum) * 0.8)
    .map(({ vertex }) => vertex);
  const handCenter = new THREE.Box3().setFromPoints(hand).getCenter(new THREE.Vector3());
  const cameraWorldRotation = targetRotation.clone();
  if (activeCamera.parent) {
    cameraWorldRotation.premultiply(
      activeCamera.parent.getWorldQuaternion(new THREE.Quaternion()),
    );
  }
  const cameraRotation = cameraWorldRotation.clone().invert();
  const verticalTangent = Math.tan(THREE.MathUtils.degToRad(activeCamera.fov) / 2);
  const horizontalTangent = verticalTangent * activeCamera.aspect;
  let distance = activeCamera.near;
  for (const vertex of hand) {
    const offset = vertex.clone().sub(handCenter).applyQuaternion(cameraRotation);
    distance = Math.max(
      distance,
      offset.z + Math.abs(offset.x) / horizontalTangent,
      offset.z + Math.abs(offset.y) / verticalTangent,
      offset.z + activeCamera.near,
    );
  }
  const cameraPosition = activeCamera.getWorldPosition(new THREE.Vector3());
  const cameraDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(cameraWorldRotation);
  const target = cameraPosition
    .addScaledVector(cameraDirection, distance * 1.1)
    .sub(handCenter)
    .add(monsterMotion.position("crawler"));

  object.quaternion.copy(originalRotation);
  object.updateWorldMatrix(true, false);
  return target;
}

function startDeathSequence(monster) {
  if (gameFlowPhase !== "playing" || !monsterMotion?.runtimes[monster]) {
    return false;
  }
  const runtime = monsterMotion.runtimes[monster];
  const generation = ++deathGeneration;
  const audio = new Audio(DEATH_CONFIG.sounds[monster]);
  const start = monsterMotion.position(monster);
  const duration = monster === "main"
    ? DEATH_CONFIG.mainSeconds
    : monster === "crawler" ? DEATH_CONFIG.crawlerSeconds : DEATH_CONFIG.shyboyTurnSeconds;
  const targetRotation = activeCamera.quaternion.clone();
  if (monster === "crawler") {
    targetRotation.copy(baseCameraQuaternion).premultiply(
      new THREE.Quaternion().setFromAxisAngle(
        worldUp,
        THREE.MathUtils.degToRad(ROTATION_CONFIG.maxDegrees),
      ),
    );
  } else if (monster === "shyboy") {
    monsterMotion.placeAt(monster, 1);
    const bounds = new THREE.Box3().setFromObject(runtime.object);
    const target = bounds.getCenter(new THREE.Vector3());
    target.y = bounds.min.y + (bounds.max.y - bounds.min.y) * 0.75;
    const cameraPosition = activeCamera.getWorldPosition(new THREE.Vector3());
    const matrix = new THREE.Matrix4().lookAt(cameraPosition, target, activeCamera.up);
    targetRotation.setFromRotationMatrix(matrix);
    if (activeCamera.parent) {
      const parentRotation = activeCamera.parent.getWorldQuaternion(new THREE.Quaternion());
      targetRotation.premultiply(parentRotation.invert());
    }
  }
  deathSequence = {
    monster, audio, generation, start, duration, elapsed: 0,
    destination: monster === "crawler" ? getCrawlerAttackDestination(runtime, targetRotation) : null,
    startCameraRotation: activeCamera.quaternion.clone(),
    targetRotation, soundFinished: false, fadeElapsed: 0,
  };
  gameFlowPhase = "death-sequence";
  container.classList.add("death-active");
  turnDirection = 0;
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  computerUI.close({ restoreFocus: false });
  dialogueSystem.stopForDeath();
  resetRadioConversation();
  stopAmbientSound();
  stopIndividualAmbientSounds();
  monsterWarningAudios.forEach(stopEffectSound);
  stopShyGuyWarningSound();
  stopRedSiren();
  stopGasSound();
  stopEffectSound(violetAudio);
  stopDoorSound();
  stopEffectSound(radioAudio);
  const finishAudio = () => {
    if (deathSequence?.generation === generation) {
      deathSequence.soundFinished = true;
    }
  };
  audio.addEventListener("ended", finishAudio, { once: true });
  audio.addEventListener("error", () => {
    console.error(`[Game] Could not load death sound: ${audio.src}`);
    finishAudio();
  }, { once: true });
  const playback = audio.play();
  if (playback) {
    playback.catch((error) => {
      if (deathSequence?.generation === generation) {
        console.error(`[Game] Could not play death sound: ${audio.src}`, error);
        finishAudio();
      }
    });
  }
  return true;
}

function updateDeathSequence(deltaSeconds) {
  if (!deathSequence) {
    return;
  }
  if (gameFlowPhase === "death-sequence") {
    deathSequence.elapsed += deltaSeconds;
    const progress = Math.min(1, deathSequence.elapsed / deathSequence.duration);
    if (deathSequence.monster === "shyboy" || deathSequence.monster === "crawler") {
      activeCamera.quaternion.slerpQuaternions(
        deathSequence.startCameraRotation,
        deathSequence.targetRotation,
        progress,
      );
    }
    if (deathSequence.monster !== "shyboy") {
      monsterMotion.placeAt(deathSequence.monster, progress, deathSequence.start, deathSequence.destination);
      if (deathSequence.monster === "crawler") {
        const runtime = monsterMotion.runtimes.crawler;
        const tilt = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1, 0, 0),
          DEATH_CONFIG.crawlerTiltRadians * Math.sin(progress * Math.PI / 2),
        );
        runtime.object.quaternion.copy(runtime.rotation).multiply(tilt);
      }
    }
    if (progress === 1 && deathSequence.soundFinished) {
      gameFlowPhase = "death-fade";
      deathFade.classList.add("is-visible");
    }
  } else if (gameFlowPhase === "death-fade") {
    deathSequence.fadeElapsed += deltaSeconds;
    if (deathSequence.fadeElapsed >= DEATH_CONFIG.fadeSeconds) {
      gameFlowPhase = "game-over";
      gameOverDay.textContent = `DAY ${String(dayNumber).padStart(2, "0")}`;
      gameOverOverlay.hidden = false;
      gameOverRestart.focus();
      if (
        scenePreviewEventStarted &&
        SCENE_PREVIEW_EVENTS[scenePreviewKind]?.type === "death"
      ) {
        finishScenePreview();
      }
    }
  }
}

function restartFromCheckpoint(force = false) {
  if (!dayCheckpoint || dayCheckpoint.day !== dayNumber ||
      (gameFlowPhase !== "game-over" && !(force && isAdminMode && isDialogueDevMode))) {
    return;
  }
  gameFlowPhase = "restarting";
  gameOverRestart.disabled = true;
  deathGeneration += 1;
  dialogueSystem.stopForDeath();
  if (deathSequence) {
    stopEffectSound(deathSequence.audio);
    deathSequence = undefined;
  }
  resetStageSystems();
  resetRadioConversation();
  dayNumber = dayCheckpoint.day;
  affection = dayCheckpoint.affection;
  factConfirmed = dayCheckpoint.factConfirmed;
  Object.assign(folderSecurity, dayCheckpoint.folderSecurity);
  dialogueSystem.restoreCheckpoint(dayCheckpoint.dialogue);
  currentYaw = 0;
  turnDirection = 0;
  activeCamera.quaternion.copy(baseCameraQuaternion);
  deathFade.classList.remove("is-visible");
  gameOverOverlay.hidden = true;
  container.classList.remove("death-active");
  gameOverRestart.disabled = false;
  startAmbientSound();
  enterWorkStartPhase();
  updateAdminPanel();
  updateDialogueTestState();
}

function frontMonsterAttackEvent() {
  startDeathSequence("main");
}

function crawlerAttackEvent() {
  startDeathSequence("crawler");
}

function shyGuyAttackEvent() {
  startDeathSequence("shyboy");
}

function processTriggerTick(gameSecond, forcedValues = null) {
  const triggerConfig = GAME_CONFIG.triggers;
  const probabilities = getTriggerProbabilities();
  const previous = { trigger1, trigger2, trigger3 };

  let nextTrigger1 = forcedValues ? forcedValues.trigger1 : rollTriggerIncrease(
    "trigger1",
    trigger1,
    probabilities.trigger1,
  );
  let nextTrigger2 = forcedValues ? forcedValues.trigger2 : rollTriggerIncrease(
    "trigger2",
    trigger2,
    probabilities.trigger2,
  );
  let nextTrigger3 = forcedValues ? forcedValues.trigger3 : rollTriggerIncrease(
    "trigger3",
    trigger3,
    probabilities.trigger3,
  );

  const uvDefenseApplies = uvEnabled && !gasEnabled && batteryLevel > 0;
  const yellowDefenseApplies =
    gasEnabled &&
    yellowDefenseActivatedAt !== null &&
    gameSecond - yellowDefenseActivatedAt >=
      GAME_CONFIG.gas.defensePreparationSeconds;

  if (uvDefenseApplies) {
    const beforeDefense = nextTrigger2;
    nextTrigger2 = clampTrigger(
      nextTrigger2 -
        triggerConfig.crawler.uvDecreasePerGameSecond,
    );
    if (nextTrigger2 < beforeDefense) {
      console.debug(
        `[Defense] UV trigger2 -${beforeDefense - nextTrigger2} (${beforeDefense} -> ${nextTrigger2}).`,
      );
    }
  }
  if (yellowDefenseApplies) {
    const beforeDefense = nextTrigger3;
    nextTrigger3 = clampTrigger(
      nextTrigger3 -
        triggerConfig.shyGuy.gasDecreasePerGameSecond,
    );
    if (nextTrigger3 < beforeDefense) {
      console.debug(
        `[Defense] Yellow trigger3 -${beforeDefense - nextTrigger3} (${beforeDefense} -> ${nextTrigger3}).`,
      );
    }
  }

  trigger1 = nextTrigger1;
  trigger2 = nextTrigger2;
  trigger3 = nextTrigger3;

  if (trigger1 < triggerConfig.frontMonster.attack) {
    trigger1AttackTriggered = false;
  }
  if (trigger2 < triggerConfig.crawler.attack) {
    if (trigger2AttackPending) {
      console.info(`[Threat] Crawler attack canceled at trigger2=${trigger2}.`);
    }
    trigger2AttackPending = false;
    trigger2AttackTriggered = false;
  }
  if (trigger3 < triggerConfig.shyGuy.attack) {
    trigger3AttackTriggered = false;
  }

  if (crossedThreshold(previous.trigger1, trigger1, triggerConfig.frontMonster.siren)) {
    activateRedSiren(gameSecond);
  }
  if (crossedThreshold(previous.trigger1, trigger1, triggerConfig.frontMonster.scream)) {
    frontMonsterScreamEvent();
  }
  if (
    crossedThreshold(previous.trigger1, trigger1, triggerConfig.frontMonster.attack) &&
    !trigger1AttackTriggered
  ) {
    if (gateIsClosed) {
      console.info("[Defense] Closed barrier blocked the front monster attack.");
      dialogueSystem.discoverEvent(
        "front_defense_success",
        getLiveDialogueContext(),
      );
      barrierKnockEvent();
      trigger1 = 0;
      trigger1AttackTriggered = false;
      stopRedSiren();
    } else {
      trigger1AttackTriggered = true;
      if (disableMonsterAttacksForTesting) {
        console.info("[Dialogue Test] Front monster attack suppressed.");
      } else {
        frontMonsterAttackEvent();
        if (gameFlowPhase !== "playing") {
          return;
        }
      }
    }
  }

  for (const event of triggerConfig.warningEvents) {
    if (crossedThreshold(previous.trigger2, trigger2, event.threshold)) {
      crawlerCrawlSoundEvent(event.threshold, event.volume);
    }
  }
  if (
    crossedThreshold(previous.trigger2, trigger2, triggerConfig.crawler.attack) &&
    !trigger2AttackTriggered
  ) {
    trigger2AttackPending = true;
    console.info("[Threat] Crawler reached the attack threshold.");
  }
  updateCrawlerTargetApproachStage();

  for (const event of triggerConfig.warningEvents) {
    if (crossedThreshold(previous.trigger3, trigger3, event.threshold)) {
      shyGuyLaughEvent(event.threshold, event.volume);
    }
  }
  if (
    crossedThreshold(previous.trigger3, trigger3, triggerConfig.shyGuy.attack) &&
    !trigger3AttackTriggered
  ) {
    trigger3AttackTriggered = true;
    if (disableMonsterAttacksForTesting) {
      console.info("[Dialogue Test] Shy Guy attack suppressed.");
    } else {
      shyGuyAttackEvent();
    }
  }

  updateCrawlerThreat();
  const yellowElapsed =
    gasEnabled && yellowDefenseActivatedAt !== null
      ? Math.max(0, gameSecond - yellowDefenseActivatedAt)
      : 0;
  console.debug(
    `[Threat] Day ${dayNumber} time=${String(gameSecond).padStart(3, "0")} ` +
      `probability=${probabilities.trigger1.toFixed(2)}/${probabilities.trigger2.toFixed(2)}/${probabilities.trigger3.toFixed(2)}% ` +
      `trigger=${trigger1}/${trigger2}/${trigger3} ` +
      `UV-defense=${uvDefenseApplies} yellow-defense=${yellowDefenseApplies} ` +
      `yellow-preparation=${yellowElapsed.toFixed(2)}/${GAME_CONFIG.gas.defensePreparationSeconds}s ` +
      `crawler-stage=${crawlerActualApproachStage}/${crawlerTargetApproachStage} ` +
      `crawler-approach-pending=${crawlerApproachPending} ` +
      `crawler-attack-pending=${trigger2AttackPending} ` +
      `defense-canceled=${uvEnabled && gasEnabled}.`,
  );
}

function updateSiren(gameTime) {
  if (!alarmActive) {
    return;
  }

  const alarmElapsed = gameTime - alarmStartedAt;
  if (alarmElapsed >= GAME_CONFIG.siren.durationSeconds) {
    stopRedSiren();
    return;
  }

  const isBlinkOn =
    Math.floor(alarmElapsed * GAME_CONFIG.siren.blinkFrequencyHz * 2) % 2 === 0;
  setSirenLight(isBlinkOn);
}

function canUseComputer() {
  return gameFlowPhase === "playing" || gameFlowPhase === "work-complete" ||
    (gameFlowPhase === "standby" && dialogueSystem.workStartUnlocked);
}

function isMonitorHit() {
  const screen = gameObjects?.computerScreen;
  if (!screen || raycaster.intersectObject(screen, true).length === 0) {
    return false;
  }
  const intersections = raycaster.intersectObjects(scene.children, true);
  const firstVisibleMesh = intersections.find((hit) => {
    if (!hit.object.isMesh) {
      return false;
    }
    for (let object = hit.object; object; object = object.parent) {
      if (!object.visible) {
        return false;
      }
    }
    const materials = hit.object.material;
    const material = Array.isArray(materials)
      ? materials[hit.face?.materialIndex ?? 0]
      : materials;
    return material && material.visible && material.opacity > 0;
  });
  return firstVisibleMesh?.object === screen;
}

function setPointerRay(event) {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, activeCamera);
}

function onScenePointerDown(event) {
  if (
    event.button !== 0 ||
    computerUI.isOpen() ||
    !gameObjects ||
    !activeCamera
  ) {
    return;
  }

  setPointerRay(event);
  if (event.target === renderer.domElement && canUseComputer() && isMonitorHit()) {
    computerUI.open();
    return;
  }
  if (gameFlowPhase !== "playing") {
    return;
  }

  if (
    gameObjects.yellowSwitch &&
    raycaster.intersectObject(gameObjects.yellowSwitch, true).length > 0
  ) {
    setGasEnabled(!gasEnabled);
    setYellowSwitchPressed(gasEnabled);
    playSwitchSound();
    console.info(`[Game] Gas release ${gasEnabled ? "on" : "off"}.`);
    return;
  }

  if (
    gameObjects.greenSwitch &&
    raycaster.intersectObject(gameObjects.greenSwitch, true).length > 0
  ) {
    if (batteryLevel <= 0) {
      console.info("[Power] Green switch unavailable while battery is empty.");
      return;
    }

    gateIsClosed = !gateIsClosed;
    gateTargetPosition
      .copy(gateOpenPosition)
      .addScaledVector(
        gateDirection,
        gateIsClosed ? GAME_CONFIG.gate.travelDistance : 0,
      );
    setGreenSwitchPressed(gateIsClosed);
    playSwitchSound();
    console.info(`[Game] Gate ${gateIsClosed ? "closed" : "opened"}.`);
    return;
  }

  if (
    gameObjects.violetSwitch &&
    raycaster.intersectObject(gameObjects.violetSwitch, true).length > 0
  ) {
    if (batteryLevel <= 0) {
      console.info("[Power] Violet switch unavailable while battery is empty.");
      return;
    }

    uvEnabled = !uvEnabled;
    setVioletSwitchPressed(uvEnabled);
    setUvLight(uvEnabled);
    if (uvEnabled) {
      playEffectSound(violetAudio);
    } else {
      stopEffectSound(violetAudio);
    }
    playSwitchSound();
    console.info(`[Game] 자외선등 ${uvEnabled ? "켜짐" : "꺼짐"}.`);
  }
}

function onPointerMove(event) {
  const canLookAround =
    gameFlowPhase === "playing" ||
    gameFlowPhase === "standby" ||
    gameFlowPhase === "work-complete" ||
    gameFlowPhase === "day-end-delay";
  if (!canLookAround || computerUI.isOpen()) {
    turnDirection = 0;
    renderer.domElement.style.cursor = "";
    return;
  }

  if (event.target === renderer.domElement && activeCamera && canUseComputer()) {
    setPointerRay(event);
    renderer.domElement.style.cursor = isMonitorHit() ? "pointer" : "";
  } else {
    renderer.domElement.style.cursor = "";
  }

  const triggerTop = (window.innerHeight - ROTATION_CONFIG.edgeTriggerHeight) / 2;
  const isWithinTriggerHeight =
    event.clientY >= triggerTop &&
    event.clientY <= triggerTop + ROTATION_CONFIG.edgeTriggerHeight;

  if (!isWithinTriggerHeight) {
    turnDirection = 0;
  } else if (event.clientX <= ROTATION_CONFIG.edgeTriggerWidth) {
    turnDirection = 1;
  } else if (event.clientX >= window.innerWidth - ROTATION_CONFIG.edgeTriggerWidth) {
    turnDirection = -1;
  } else {
    turnDirection = 0;
  }
}

function stopTurning() {
  turnDirection = 0;
  renderer.domElement.style.cursor = "";
}

function resize() {
  if (!activeCamera) {
    renderer.setSize(window.innerWidth, window.innerHeight);
    return;
  }

  if (activeCamera.isPerspectiveCamera) {
    activeCamera.aspect = window.innerWidth / window.innerHeight;
    activeCamera.updateProjectionMatrix();
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  const deltaSeconds = clock.getDelta();

  if (activeCamera) {
    if (gameFlowPhase === "death-sequence" || gameFlowPhase === "death-fade") {
      updateDeathSequence(deltaSeconds);
    } else if (gameFlowPhase !== "game-over" && gameFlowPhase !== "restarting") {
      const maxYaw = THREE.MathUtils.degToRad(ROTATION_CONFIG.maxDegrees);
      currentYaw = THREE.MathUtils.clamp(
        currentYaw + turnDirection * ROTATION_CONFIG.radiansPerSecond * deltaSeconds,
        -maxYaw,
        maxYaw,
      );
      yawRotation.setFromAxisAngle(worldUp, currentYaw);
      activeCamera.quaternion.copy(baseCameraQuaternion).premultiply(yawRotation);
    }
    if (gameFlowPhase === "playing" && monsterMotion) {
      const crawler = monsterMotion.runtimes.crawler;
      monsterMotion.update("crawler", trigger2, deltaSeconds, trigger2 >= 100 || crawler?.actual > 0);
      monsterMotion.update("shyboy", trigger3, deltaSeconds);
      updateCrawlerTargetApproachStage();
    }
    for (const updateSwitch of switchPressUpdates) {
      updateSwitch(deltaSeconds);
    }
    renderer.render(scene, activeCamera);
  }

  if (gameReady) {
    updateGameFlow(deltaSeconds);
    updateScenePreview(deltaSeconds);
    updateAdminPanel();
    if (isDialogueDevMode && !dialogueDevPanel.hidden && isAdminMode) {
      monsterDebugElapsed += deltaSeconds;
      if (monsterDebugElapsed >= 0.3) {
        monsterDebugElapsed = 0;
        updateDialogueTestState();
      }
    }
  }
}

new GLTFLoader().load(
  MODEL_URL,
  (gltf) => {
    scene.add(gltf.scene);
    logObjects(gltf.scene);
    const cutter = gltf.scene.getObjectByName("Cutter");
    if (cutter?.parent) {
      cutter.parent.remove(cutter);
    }
    activeCamera = chooseCamera(gltf);
    configureModelLighting(gltf.scene, activeCamera);
    baseCameraQuaternion = activeCamera.quaternion.clone();
    resolveGameObjects(gltf.scene);
    updateElapsedTime();
    gameReady = true;
    updateGameStartAvailability();
    loadingMessage.hidden = true;
    resize();
  },
  undefined,
  (error) => {
    loadingMessage.hidden = true;
    errorMessage.hidden = false;
    errorMessage.textContent = `3D 모델을 불러오지 못했습니다: ${MODEL_URL}`;
    showTitleInitializationError("3D 모델을 불러오지 못했습니다. 페이지를 새로고침해 주세요.");
    console.error("[3D] Failed to load GLB model.", error);
  },
);

function openRegistration() {
  if (gameFlowPhase !== "menu" || pendingTitleStart) {
    return;
  }
  registrationOverlay.hidden = false;
  registrationSubmit.disabled = !playerNameInput.value.trim();
  playEffectSound(switchAudio);
  playerNameInput.focus();
}

function closeRegistration() {
  if (pendingTitleStart) {
    return;
  }
  registrationOverlay.hidden = true;
  registrationComposing = false;
  startButton.focus();
}

function beginTitleStart(adminMode, name, staffId) {
  if (gameFlowPhase !== "menu" || pendingTitleStart || titleInitializationError) {
    return;
  }
  playEffectSound(switchAudio);
  pendingTitleStart = { adminMode, name, staffId, fadeReady: false };
  startScreen.classList.add("is-loading");
  titleLoadingStatus.textContent = "시스템 초기화 중...";
  titleLoadingStatus.hidden = gameReady && dialogueDataReady;
  window.setTimeout(() => {
    if (pendingTitleStart) {
      pendingTitleStart.fadeReady = true;
      updateGameStartAvailability();
    }
  }, 600);
}

startButton.addEventListener("click", openRegistration);
adminStartButton.addEventListener("click", () => beginTitleStart(true, "관리자", "elly"));
registrationCancel.addEventListener("click", () => {
  playEffectSound(switchAudio);
  closeRegistration();
});
playerNameInput.addEventListener("input", () => {
  registrationSubmit.disabled = !playerNameInput.value.trim();
});
playerNameInput.addEventListener("compositionstart", () => {
  registrationComposing = true;
});
playerNameInput.addEventListener("compositionend", () => {
  registrationComposing = false;
});
registrationForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (registrationComposing || pendingTitleStart || titleInitializationError ||
      !playerNameInput.value.trim()) {
    return;
  }
  const selectedOption = staffOptions.find((option) => option.checked);
  if (!selectedOption || !Object.hasOwn(staffMembers, selectedOption.value)) {
    console.error("[Game] Invalid staff selection.");
    registrationError.textContent = "담당자를 선택해 주세요.";
    registrationError.hidden = false;
    return;
  }
  beginTitleStart(false, playerNameInput.value.trim(), selectedOption.value);
});
startScreen.addEventListener("keydown", (event) => {
  if (event.key === "Enter" &&
      (registrationComposing || event.isComposing || event.keyCode === 229)) {
    event.preventDefault();
    return;
  }
  if (event.key === "Escape" && !registrationOverlay.hidden && !pendingTitleStart &&
      !registrationComposing && !event.isComposing) {
    event.preventDefault();
    closeRegistration();
    return;
  }
  if (event.key !== "Tab") {
    return;
  }
  if (pendingTitleStart) {
    event.preventDefault();
    return;
  }
  const focusable = registrationOverlay.hidden
    ? [startButton, adminStartButton]
    : [playerNameInput, staffOptions.find((option) => option.checked), registrationCancel, registrationSubmit]
        .filter((element) => element && !element.disabled);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
startScreen.addEventListener("pointerdown", (event) => event.stopPropagation());
startScreen.addEventListener("pointermove", (event) => event.stopPropagation());
document.addEventListener("focusin", (event) => {
  if (gameFlowPhase === "menu" && !startScreen.hidden &&
      !startScreen.contains(event.target)) {
    (registrationOverlay.hidden ? startButton : playerNameInput).focus();
  }
});
titleEntryFade.addEventListener("transitionend", () => {
  if (titleEntryFade.classList.contains("is-revealing")) {
    titleEntryFade.hidden = true;
  }
});
adminResetButton.addEventListener("click", resetGame);
for (const button of adminScenePreviewButtons) {
  button.addEventListener("click", () =>
    beginScenePreview(button.dataset.scenePreview),
  );
}
gameOverRestart.addEventListener("click", () => restartFromCheckpoint());
adminSkipPm11Button.addEventListener("click", () => {
  if (!isAdminMode || gameFlowPhase !== "standby") {
    return;
  }
  dialogueSystem.skipPrework();
  startWork();
  updateAdminPanel();
});
for (const button of adminDayButtons) {
  button.addEventListener("click", () =>
    selectAdminDay(Number(button.dataset.day)),
  );
}
function setAdminAffection(value) {
  if (!isAdminMode) {
    return;
  }
  affection = clampAffection(Math.floor(Number(value) || 0));
  adminAffectionRange.value = String(affection);
  adminAffectionInput.value = String(affection);
  updateAdminPanel();
}
adminAffectionRange.addEventListener("input", () => {
  setAdminAffection(adminAffectionRange.value);
});
adminAffectionInput.addEventListener("input", () => {
  if (adminAffectionInput.value === "") {
    return;
  }
  setAdminAffection(adminAffectionInput.value);
});
adminAffectionInput.addEventListener("change", () => {
  setAdminAffection(adminAffectionInput.value);
});
dialogueDevClose.addEventListener("click", () => {
  dialogueDevPanel.hidden = true;
  clearGameTestOverrides();
});
document
  .querySelector("#dialogue-dev-apply-context")
  .addEventListener("click", () => {
    if (!testDialogueSystem) {
      return;
    }
    testDay = THREE.MathUtils.clamp(
      Math.floor(Number(dialogueDevDay.value) || 1),
      1,
      5,
    );
    testGameTime = THREE.MathUtils.clamp(
      Math.floor(Number(dialogueDevGameTime.value) || 0),
      0,
      GAME_FLOW_CONFIG.ticksPerDay,
    );
    testTimeOfDay = dialogueDevTimeOfDay.value;
    testPlayerName = dialogueDevPlayerName.value.trim();
    testAffection = clampAffection(Number(dialogueDevAffection.value));
    dialogueDevDay.value = String(testDay);
    dialogueDevGameTime.value = String(testGameTime);
    dialogueDevAffection.value = String(testAffection);
    testDialogueSystem.beginDay(
      testDay,
      getTestDialogueContext().timeOfDay,
    );
    updateDialogueTestState();
  });
document
  .querySelector("#dialogue-dev-run-dialogue")
  .addEventListener("click", () => {
    const dialogueId = dialogueDevDialogueId.value.trim();
    if (dialogueId) {
      testDialogueSystem?.runDialogue(dialogueId);
    }
  });
document
  .querySelector("#dialogue-dev-discover-event")
  .addEventListener("click", () => {
    const eventId = dialogueDevEventId.value.trim();
    if (eventId && testDialogueSystem) {
      testDialogueSystem.discoverEvent(eventId, getTestDialogueContext());
    }
  });
document
  .querySelector("#dialogue-dev-force-checkin")
  .addEventListener("click", () => {
    testDialogueSystem?.forceCheckin(getTestDialogueContext());
  });
dialogueDevSkipWait.addEventListener("change", () => {
  testDialogueSystem?.setSkipResponseWait(dialogueDevSkipWait.checked);
});
dialogueDevSkipTyping.addEventListener("change", () => {
  testDialogueSystem?.setSkipTypingEffect(dialogueDevSkipTyping.checked);
});
document
  .querySelector("#dialogue-dev-reset-private")
  .addEventListener("click", () => {
    testDialogueSystem?.resetPrivateDailyUses();
  });
document
  .querySelector("#dialogue-dev-reset-discoveries")
  .addEventListener("click", () => {
    testDialogueSystem?.resetDiscoveryRecords();
  });
document
  .querySelector("#dialogue-dev-reset-password-failures")
  .addEventListener("click", () => {
    if (!isDialogueDevMode) {
      return;
    }
    folderSecurity.failuresToday = 0;
    updateDialogueTestState();
  });
document
  .querySelector("#dialogue-dev-password-unlocked")
  .addEventListener("change", (event) => {
    if (!isDialogueDevMode) {
      return;
    }
    folderSecurity.unlocked = event.currentTarget.checked;
    updateDialogueTestState();
  });
document
  .querySelector("#dialogue-dev-force-day4-story")
  .addEventListener("click", () => {
    if (isDialogueDevMode && isAdminMode && gameFlowPhase === "playing" && dayNumber === 4) {
      dialogueSystem.startDay4HintDialogue({ restart: true });
    } else if (isDialogueDevMode && testDialogueSystem) {
      testDialogueSystem.startDay4HintDialogue({ restart: true });
    }
  });
document.querySelector("#dialogue-dev-day4-briefing").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode && testDialogueSystem) {
    testDay = 4;
    testTimeOfDay = "PM11";
    dialogueDevDay.value = "4";
    dialogueDevTimeOfDay.value = "PM11";
    testDialogueSystem.runDialogue("day4.prework.greeting");
  }
});
document.querySelector("#dialogue-dev-fact").addEventListener("change", (event) => {
  if (isDialogueDevMode && isAdminMode) {
    factConfirmed = event.currentTarget.checked;
    updateDialogueTestState();
  }
});
document.querySelector("#dialogue-dev-work-order").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode && ["standby", "playing", "work-complete"].includes(gameFlowPhase)) {
    computerUI.openWorkOrderForTesting();
  }
});
document.querySelector("#dialogue-dev-complete-day").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode && gameFlowPhase === "playing") {
    gameElapsedSeconds = GAME_FLOW_CONFIG.ticksPerDay;
    processedGameSecond = GAME_FLOW_CONFIG.ticksPerDay;
    updateElapsedTime();
    completeCurrentWork();
    updateAdminPanel();
  }
});
document.querySelector("#dialogue-dev-normal-ending").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode) {
    beginNarrativeEnding("normal");
  }
});
document.querySelector("#dialogue-dev-hidden-ending").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode) {
    beginNarrativeEnding("hidden");
  }
});
document.querySelector("#dialogue-dev-reset-ending").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode && dayCheckpoint) {
    narrativeEnding.reset();
    restartFromCheckpoint(true);
  }
});
document
  .querySelector("#dialogue-dev-reload-data")
  .addEventListener("click", async () => {
    if (testDialogueSystem) {
      await testDialogueSystem.reloadData();
    }
  });
dialogueDevDisableAttacks.addEventListener("change", () => {
  if (!isAdminMode) {
    dialogueDevDisableAttacks.checked = false;
    return;
  }
  disableMonsterAttacksForTesting = dialogueDevDisableAttacks.checked;
});
dialogueDevDisableBattery.addEventListener("change", () => {
  if (!isAdminMode) {
    dialogueDevDisableBattery.checked = false;
    return;
  }
  disableBatteryDrainForTesting = dialogueDevDisableBattery.checked;
});
document.querySelector("#monster-dev-apply").addEventListener("click", () => {
  if (!isDialogueDevMode || !isAdminMode || gameFlowPhase !== "playing") {
    return;
  }
  const input = document.querySelector("#monster-dev-value");
  const value = Number(input.value);
  if (input.value.trim() === "" || !Number.isFinite(value) || value < 0 || value > 100) {
    input.setCustomValidity("0부터 100까지 입력하십시오.");
    input.reportValidity();
    input.setCustomValidity("");
    return;
  }
  const values = { trigger1, trigger2, trigger3 };
  const kind = document.querySelector("#monster-dev-kind").value;
  const key = { main: "trigger1", crawler: "trigger2", shyboy: "trigger3" }[kind];
  if (!key) {
    console.error(`[Monster Test] Unknown monster: ${kind}`);
    return;
  }
  values[key] = value;
  processTriggerTick(gameElapsedSeconds, values);
});
document.querySelector("#monster-dev-attack").addEventListener("click", () => {
  if (isDialogueDevMode && isAdminMode && gameFlowPhase === "playing") {
    startDeathSequence(document.querySelector("#monster-dev-kind").value);
  }
});
document.querySelector("#monster-dev-game-over").addEventListener("click", () => {
  if (!isDialogueDevMode || !isAdminMode || gameFlowPhase !== "playing") {
    return;
  }
  if (startDeathSequence("main")) {
    deathGeneration += 1;
    stopEffectSound(deathSequence.audio);
    deathSequence = undefined;
    gameFlowPhase = "game-over";
    gameOverDay.textContent = `DAY ${String(dayNumber).padStart(2, "0")}`;
    gameOverOverlay.hidden = false;
    gameOverRestart.focus();
  }
});
document.querySelector("#monster-dev-restart").addEventListener("click", () => {
  restartFromCheckpoint(true);
});
radioButton.addEventListener("click", () => {
  const isExpanded = radioButton.getAttribute("aria-expanded") === "true";
  radioButton.setAttribute("aria-expanded", String(!isExpanded));
  radioPanel.hidden = isExpanded;
  if (isExpanded) {
    radioProfilePreview.hidden = true;
  }
  if (!isExpanded) {
    radioMessagesRead = true;
  }
  scrollRadioMessagesToBottom();
  updateRadioNotification();
  updateRadioTyping();
});
radioProfileButton.addEventListener("click", (event) => {
  event.stopPropagation();
  radioProfilePreview.hidden = false;
});
radioProfileClose.addEventListener("click", (event) => {
  event.stopPropagation();
  radioProfilePreview.hidden = true;
});
radioButton.addEventListener("pointerdown", (event) => event.stopPropagation());
radioPanel.addEventListener("pointerdown", (event) => event.stopPropagation());
adminPanel.addEventListener("pointerdown", (event) => event.stopPropagation());
adminPanel.addEventListener("pointermove", (event) => event.stopPropagation());
radioProfilePreview.addEventListener("pointerdown", (event) => event.stopPropagation());
radioProfilePreview.addEventListener("pointermove", (event) => event.stopPropagation());
dialogueDevPanel.addEventListener("pointerdown", (event) => event.stopPropagation());
dialogueDevPanel.addEventListener("pointermove", (event) => event.stopPropagation());
container.addEventListener("pointermove", onPointerMove);
container.addEventListener("pointerdown", onScenePointerDown);
container.addEventListener("pointerleave", stopTurning);
window.addEventListener("blur", stopTurning);
window.addEventListener("resize", resize);
animate();
