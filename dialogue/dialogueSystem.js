import {
  DIALOGUE_CONFIG,
  getPrivateDailyLimit,
  getPrivateFollowUpLimit,
  getPrivateInitialAffectionDelta,
  getReplyDelayRange,
  randomInteger,
} from "./dialogueConfig.js";

const DATA_FILES = [
  ["day1", new URL("./day1.json", import.meta.url)],
  ["day2", new URL("./day2.json", import.meta.url)],
  ["day3", new URL("./day3.json", import.meta.url)],
  ["day4", new URL("./day4.json", import.meta.url)],
  ["day5", new URL("./day5.json", import.meta.url)],
  ["reports", new URL("./reports.json", import.meta.url)],
  ["private", new URL("./private.json", import.meta.url)],
  ["checkin", new URL("./checkin.json", import.meta.url)],
  ["ending", new URL("./ending.json", import.meta.url)],
];

const VALID_SPEAKERS = new Set(["elly", "player", "system"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidConditions(conditions) {
  if (!isRecord(conditions)) {
    return false;
  }
  const numericFields = [
    "day",
    "minimumDay",
    "maximumDay",
    "affectionMin",
    "affectionMax",
  ];
  if (
    numericFields.some(
      (field) =>
        conditions[field] !== undefined &&
        !Number.isFinite(conditions[field]),
    )
  ) {
    return false;
  }
  if (conditions.time !== undefined && typeof conditions.time !== "string") {
    return false;
  }
  if (
    (conditions.days !== undefined &&
      (!Array.isArray(conditions.days) ||
        !conditions.days.every(Number.isInteger))) ||
    (conditions.flagsAll !== undefined &&
      (!Array.isArray(conditions.flagsAll) ||
        !conditions.flagsAll.every((flag) => typeof flag === "string"))) ||
    (conditions.flagsNone !== undefined &&
      (!Array.isArray(conditions.flagsNone) ||
        !conditions.flagsNone.every((flag) => typeof flag === "string")))
  ) {
    return false;
  }
  return (
    conditions.eventStatuses === undefined ||
    (isRecord(conditions.eventStatuses) &&
      Object.values(conditions.eventStatuses).every(
        (status) => typeof status === "string",
      ))
  );
}

function resolveText(value, context, formatText) {
  const text = formatText ? formatText(String(value)) : String(value);
  return text.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (token, key) =>
    Object.prototype.hasOwnProperty.call(context, key)
      ? String(context[key])
      : token,
  );
}

function matchesConditions(conditions, context, flags, eventStates) {
  if (!conditions) {
    return true;
  }
  if (!isRecord(conditions)) {
    return false;
  }

  if (conditions.day !== undefined && conditions.day !== context.day) {
    return false;
  }
  if (
    Array.isArray(conditions.days) &&
    !conditions.days.includes(context.day)
  ) {
    return false;
  }
  if (
    conditions.minimumDay !== undefined &&
    context.day < conditions.minimumDay
  ) {
    return false;
  }
  if (
    conditions.maximumDay !== undefined &&
    context.day > conditions.maximumDay
  ) {
    return false;
  }
  if (
    conditions.time !== undefined &&
    conditions.time !== context.timeOfDay
  ) {
    return false;
  }
  if (
    conditions.affectionMin !== undefined &&
    context.affection < conditions.affectionMin
  ) {
    return false;
  }
  if (
    conditions.affectionMax !== undefined &&
    context.affection > conditions.affectionMax
  ) {
    return false;
  }
  if (
    Array.isArray(conditions.flagsAll) &&
    !conditions.flagsAll.every((flag) => flags.has(flag))
  ) {
    return false;
  }
  if (
    Array.isArray(conditions.flagsNone) &&
    conditions.flagsNone.some((flag) => flags.has(flag))
  ) {
    return false;
  }
  if (isRecord(conditions.eventStatuses)) {
    for (const [eventId, status] of Object.entries(conditions.eventStatuses)) {
      if (eventStates.get(eventId)?.status !== status) {
        return false;
      }
    }
  }
  return true;
}

export class DialogueSystem {
  constructor(handlers) {
    this.handlers = handlers;
    this.dialogues = new Map();
    this.reportDefinitions = new Map();
    this.storyHooks = [];
    this.privateData = null;
    this.checkinData = null;
    this.loaded = false;
    this.queue = [];
    this.choices = new Map();
    this.flags = new Set();
    this.eventStates = new Map();
    this.sequence = 0;
    this.generation = 0;
    this.processing = false;
    this.currentJob = null;
    this.activeWait = null;
    this.blockingJobs = 0;
    this.blockingGeneration = 0;
    this.blockingChoiceGroups = new Set();
    this.workStartUnlocked = true;
    this.day = 1;
    this.privateUsesToday = 0;
    this.privateTopicIdsUsed = new Set();
    this.privateSession = null;
    this.privateChatActive = false;
    this.workReportActive = false;
    this.privateSessionSequence = 0;
    this.lastCheckinGameTime = 0;
    this.lastCheckinId = null;
    this.checkinPending = false;
    this.reportDiscoverySequence = 0;
    this.completedDays = new Set();
    this.hintDialoguePending = false;
    this.hintDialogueActive = false;
    this.hintDialogueNextId = null;
    this.skipResponseWait = false;
    this.skipTypingEffect = false;
  }

  async loadData() {
    const loadedFiles = await Promise.all(
      DATA_FILES.map(async ([key, url]) => {
        try {
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const data = await response.json();
          if (!isRecord(data) || !Array.isArray(data.dialogues)) {
            throw new TypeError("expected an object with a dialogues array");
          }
          return { key, data };
        } catch (error) {
          console.error(`[Dialogue] Could not load ${url.href}.`, error);
          return { key, data: null };
        }
      }),
    );

    this.dialogues.clear();
    this.reportDefinitions.clear();
    this.storyHooks = [];
    this.privateData = null;
    this.checkinData = null;

    for (const { key, data } of loadedFiles) {
      if (!data) {
        continue;
      }
      for (const entry of data.dialogues) {
        this._addValidatedDialogue(entry, key);
      }
      if (data.storyHooks !== undefined && !Array.isArray(data.storyHooks)) {
        console.error(`[Dialogue] ${key}.json storyHooks must be an array.`);
      }
      if (Array.isArray(data.storyHooks)) {
        for (const hook of data.storyHooks) {
          if (
            !isRecord(hook) ||
            typeof hook.id !== "string" ||
            !Number.isInteger(hook.day) ||
            hook.day < 1 ||
            hook.day > 5 ||
            typeof hook.time !== "string"
          ) {
            console.error(`[Dialogue] Invalid story hook in ${key}.json.`);
            continue;
          }
          this.storyHooks.push(hook);
        }
      }
      if (key === "reports" && data.events !== undefined && !Array.isArray(data.events)) {
        console.error("[Dialogue] reports.json events must be an array.");
      }
      if (key === "reports" && Array.isArray(data.events)) {
        for (const definition of data.events) {
          if (
            !isRecord(definition) ||
            typeof definition.eventId !== "string" ||
            typeof definition.choiceText !== "string" ||
            (definition.reportText !== undefined &&
              typeof definition.reportText !== "string") ||
            (definition.minimumDay !== undefined &&
              (!Number.isInteger(definition.minimumDay) ||
                definition.minimumDay < 1 ||
                definition.minimumDay > 5))
          ) {
            console.error("[Dialogue] Invalid report definition in reports.json.");
            continue;
          }
          if (this.reportDefinitions.has(definition.eventId)) {
            console.error(
              `[Dialogue] Duplicate report event ID "${definition.eventId}".`,
            );
            continue;
          }
          this.reportDefinitions.set(definition.eventId, definition);
        }
      } else if (key === "private") {
        if (!Array.isArray(data.topics)) {
          console.error("[Dialogue] private.json topics must be an array.");
        }
        this.privateData = {
          ...data,
          topics: Array.isArray(data.topics) ? data.topics : [],
        };
      } else if (key === "checkin") {
        if (!Array.isArray(data.messages)) {
          console.error("[Dialogue] checkin.json messages must be an array.");
        }
        this.checkinData = {
          ...data,
          messages: Array.isArray(data.messages) ? data.messages : [],
        };
      }
    }

    this._validateReferences();
    this.loaded = true;
    this._renderChoices();
    this.handlers.onDataLoaded?.(this.getDebugState());
    console.info(`[Dialogue] Loaded ${this.dialogues.size} dialogue nodes.`);
  }

  _addValidatedDialogue(entry, source) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      !Array.isArray(entry.lines) ||
      (entry.choices !== undefined && !Array.isArray(entry.choices))
    ) {
      console.error(`[Dialogue] Invalid dialogue entry in ${source}.`);
      return;
    }
    if (this.dialogues.has(entry.id)) {
      console.error(`[Dialogue] Duplicate dialogue ID "${entry.id}" in ${source}.`);
      return;
    }
    if (
      entry.day !== undefined &&
      (!Number.isInteger(entry.day) || entry.day < 1 || entry.day > 5)
    ) {
      console.error(`[Dialogue] Invalid Day on "${entry.id}".`);
      return;
    }
    const validLines = entry.lines.every(
      (line) =>
        isRecord(line) &&
        VALID_SPEAKERS.has(line.speaker) &&
        typeof line.text === "string",
    );
    const choices = entry.choices ?? [];
    const validChoices = choices.every(
      (choice) =>
        isRecord(choice) &&
        typeof choice.id === "string" &&
        typeof choice.text === "string" &&
        (choice.nextDialogueId === undefined ||
          typeof choice.nextDialogueId === "string") &&
        (choice.affectionDelta === undefined ||
          Number.isFinite(choice.affectionDelta)) &&
        (choice.nextDialogueByAffection === undefined ||
          (Array.isArray(choice.nextDialogueByAffection) &&
            choice.nextDialogueByAffection.every(
              (range) =>
                isRecord(range) &&
                Number.isInteger(range.minimum) &&
                Number.isInteger(range.maximum) &&
                typeof range.dialogueId === "string",
            ))) &&
        (choice.nextDialogueByAffection === undefined ||
          (Array.isArray(choice.nextDialogueByAffection) &&
            choice.nextDialogueByAffection.every(
              (range) =>
                range.minimum >= 0 &&
                range.maximum <= 100 &&
                range.minimum <= range.maximum,
            ))) &&
        (choice.conditions === undefined ||
          isValidConditions(choice.conditions)) &&
        (choice.responseDelay === undefined ||
          typeof choice.responseDelay === "boolean") &&
        (choice.flagsSet === undefined ||
          (Array.isArray(choice.flagsSet) &&
            choice.flagsSet.every((flag) => typeof flag === "string"))) &&
        (choice.event === undefined || typeof choice.event === "string"),
    );
    const validMetadata =
      (entry.type === undefined || typeof entry.type === "string") &&
      (entry.time === undefined || typeof entry.time === "string") &&
      (entry.conditions === undefined ||
        isValidConditions(entry.conditions)) &&
      (entry.endCondition === undefined ||
        isValidConditions(entry.endCondition)) &&
      (entry.priority === undefined || Number.isFinite(entry.priority)) &&
      (entry.end === undefined || typeof entry.end === "boolean") &&
      (entry.nextDialogueId === undefined ||
        typeof entry.nextDialogueId === "string") &&
      (entry.flagsSet === undefined ||
        (Array.isArray(entry.flagsSet) &&
          entry.flagsSet.every((flag) => typeof flag === "string"))) &&
      (entry.event === undefined || typeof entry.event === "string");
    if (!validLines || !validChoices || !validMetadata) {
      console.error(`[Dialogue] Invalid lines or choices on "${entry.id}".`);
      return;
    }
    this.dialogues.set(entry.id, { ...entry, choices, source });
  }

  _validateReferences() {
    for (const dialogue of this.dialogues.values()) {
      const references = [
        dialogue.nextDialogueId,
        ...dialogue.choices.map((choice) => choice.nextDialogueId),
        ...dialogue.choices.flatMap((choice) =>
          (choice.nextDialogueByAffection ?? []).map((range) => range.dialogueId),
        ),
      ].filter(Boolean);
      for (const reference of references) {
        if (!this.dialogues.has(reference)) {
          console.error(
            `[Dialogue] "${dialogue.id}" references missing dialogue "${reference}".`,
          );
        }
      }
    }

    for (const definition of this.reportDefinitions.values()) {
      if (
        definition.replyDialogueId &&
        !this.dialogues.has(definition.replyDialogueId)
      ) {
        console.error(
          `[Dialogue] Report references missing dialogue "${definition.replyDialogueId}".`,
        );
      }
    }
    for (const hook of this.storyHooks) {
      const dialogueId = hook.dialogueId ?? hook.id;
      if (hook.status === "ready" && !this.dialogues.has(dialogueId)) {
        console.error(
          `[Dialogue] Story hook "${hook.id}" references missing dialogue "${dialogueId}".`,
        );
      }
    }
    for (const topic of this.privateData?.topics ?? []) {
      if (!isRecord(topic)) {
        console.error("[Dialogue] Invalid private topic in private.json.");
        continue;
      }
      if (typeof topic.id !== "string") {
        console.error("[Dialogue] Private topic is missing its ID.");
        continue;
      }
      if (typeof topic.firstReplyDialogueId !== "string") {
        console.error(
          `[Dialogue] Private topic "${topic.id}" is missing its first reply ID.`,
        );
      }
      if (
        topic.followUps !== undefined &&
        !Array.isArray(topic.followUps)
      ) {
        console.error(
          `[Dialogue] Private topic "${topic.id ?? "(unknown)"}" followUps must be an array.`,
        );
      }
      const references = [topic.firstReplyDialogueId].filter(Boolean);
      const followUps = Array.isArray(topic.followUps)
        ? topic.followUps.flat()
        : [];
      for (const followUp of followUps) {
        if (!isRecord(followUp)) {
          console.error(
            `[Dialogue] Invalid follow-up in private topic "${topic.id ?? "(unknown)"}".`,
          );
          continue;
        }
        if (typeof followUp.choiceText !== "string") {
          console.error(
            `[Dialogue] Private follow-up in "${topic.id}" is missing choiceText.`,
          );
        }
        if (typeof followUp.replyDialogueId !== "string") {
          console.error(
            `[Dialogue] Private follow-up in "${topic.id}" is missing replyDialogueId.`,
          );
        }
        if (followUp.replyDialogueId) {
          references.push(followUp.replyDialogueId);
        }
      }
      for (const reference of references) {
        if (!this.dialogues.has(reference)) {
          console.error(
            `[Dialogue] Private topic references missing dialogue "${reference}".`,
          );
        }
      }
      for (const lowReply of this.privateData?.lowReplies ?? []) {
        if (
          !isRecord(lowReply) ||
          typeof lowReply.dialogueId !== "string"
        ) {
          console.error("[Dialogue] Invalid low-affection private reply.");
          continue;
        }
        if (!this.dialogues.has(lowReply.dialogueId)) {
          console.error(
            `[Dialogue] Low-affection private reply references missing dialogue "${lowReply.dialogueId}".`,
          );
        }
      }
    }
    for (const message of this.checkinData?.messages ?? []) {
      const dialogueId = typeof message === "string" ? message : message?.dialogueId;
      if (typeof dialogueId !== "string") {
        console.error("[Dialogue] Check-in message is missing its dialogue ID.");
        continue;
      }
      if (dialogueId && !this.dialogues.has(dialogueId)) {
        console.error(
          `[Dialogue] Check-in references missing dialogue "${dialogueId}".`,
        );
      }
      if (
        typeof message === "object" &&
        message?.replyDialogueId &&
        !this.dialogues.has(message.replyDialogueId)
      ) {
        console.error(
          `[Dialogue] Check-in references missing reply "${message.replyDialogueId}".`,
        );
      }
      if (
        typeof message === "object" &&
        Array.isArray(message.replyDialogueIds)
      ) {
        for (const replyId of message.replyDialogueIds) {
          if (typeof replyId !== "string" || !this.dialogues.has(replyId)) {
            console.error(
              `[Dialogue] Check-in references invalid reply "${String(replyId)}".`,
            );
          }
        }
      }
    }
  }

  reloadData() {
    this._cancelAllJobs();
    return this.loadData();
  }

  createCheckpoint() {
    const state = structuredClone({
      flags: this.flags,
      eventStates: this.eventStates,
      completedDays: this.completedDays,
      privateUsesToday: this.privateUsesToday,
      privateTopicIdsUsed: this.privateTopicIdsUsed,
      privateSession: this.privateSession,
      privateChatActive: this.privateChatActive,
      workReportActive: this.workReportActive,
      privateSessionSequence: this.privateSessionSequence,
      lastCheckinGameTime: this.lastCheckinGameTime,
      lastCheckinId: this.lastCheckinId,
      checkinPending: this.checkinPending,
      hintDialoguePending: this.hintDialoguePending,
      hintDialogueActive: this.hintDialogueActive,
      reportDiscoverySequence: this.reportDiscoverySequence,
      hintDialogueNextId: this.hintDialogueNextId,
      choices: this.choices,
      sequence: this.sequence,
    });
    const jobs = [this.currentJob, ...this.queue]
      .filter((job) => job && !job.finished && !job.cancelled)
      .map((job) => ({
        id: job.id,
        kind: job.kind,
        priority: job.priority,
        sequence: job.sequence,
        responseDelayMs: job.started ? 0 : job.responseDelayMs,
        blocksWork: job.blocksWork,
        hintDialogue: job.hintDialogue,
        dayScoped: job.dayScoped,
        started: job.started,
        nextLineIndex: job.nextLineIndex,
        onComplete: job.onComplete,
      }));
    return { state, jobs };
  }

  restoreCheckpoint(checkpoint) {
    this._cancelAllJobs();
    const saved = structuredClone(checkpoint.state);
    this.flags = saved.flags;
    this.eventStates = saved.eventStates;
    this.completedDays = saved.completedDays;
    this.privateUsesToday = saved.privateUsesToday;
    this.privateTopicIdsUsed = saved.privateTopicIdsUsed;
    this.privateSession = saved.privateSession;
    this.privateChatActive = saved.privateChatActive;
    this.workReportActive = saved.workReportActive;
    this.privateSessionSequence = saved.privateSessionSequence;
    this.lastCheckinGameTime = saved.lastCheckinGameTime;
    this.lastCheckinId = saved.lastCheckinId;
    this.checkinPending = saved.checkinPending;
    this.hintDialoguePending = saved.hintDialoguePending;
    this.hintDialogueActive = saved.hintDialogueActive;
    this.reportDiscoverySequence = saved.reportDiscoverySequence;
    this.hintDialogueNextId = saved.hintDialogueNextId;
    this.choices = saved.choices;
    this.sequence = saved.sequence;
    this.queue = checkpoint.jobs.map((job) => ({
      ...job,
      dialogue: this.dialogues.get(job.id),
      resumeStarted: job.started,
      blockingGeneration: this.blockingGeneration,
      resolve: () => {},
      cancelled: false,
      finished: false,
    }));
    this.blockingJobs = this.queue.filter((job) => job.blocksWork).length;
    this._renderChoices();
    this.handlers.onStateChange?.(this.getDebugState());
  }

  stopForDeath() {
    this._cancelAllJobs();
  }

  resumePending() {
    this._drain();
  }

  resetForNewGame() {
    this._cancelAllJobs();
    this.flags.clear();
    this.eventStates.clear();
    this.reportDiscoverySequence = 0;
    this.completedDays.clear();
    this.hintDialogueNextId = null;
    this.privateUsesToday = 0;
    this.privateTopicIdsUsed.clear();
    this.privateSession = null;
    this.privateChatActive = false;
    this.workReportActive = false;
    this.skipResponseWait = false;
    this.skipTypingEffect = false;
    this.lastCheckinGameTime = 0;
    this.lastCheckinId = null;
    this.checkinPending = false;
    this.day = 1;
    this.blockingJobs = 0;
    this.blockingChoiceGroups.clear();
    this.workStartUnlocked = true;
    this.handlers.onStateChange?.(this.getDebugState());
  }

  beginDay(day, timeOfDay = "PM11") {
    this.onDayEnd();
    this.blockingGeneration += 1;
    this.day = day;
    this.privateUsesToday = 0;
    this.privateSession = null;
    this._removeChoicesByKind(
      new Set([
        "private-entry",
        "private-follow-up",
        "checkin-reply",
        "report-confirm",
      ]),
    );

    const context = { ...this.handlers.getContext(), day, timeOfDay };
    const branchDialogueIds = new Set();
    for (const dialogue of this.dialogues.values()) {
      if (typeof dialogue.nextDialogueId === "string") {
        branchDialogueIds.add(dialogue.nextDialogueId);
      }
      for (const choice of dialogue.choices ?? []) {
        if (typeof choice.nextDialogueId === "string") {
          branchDialogueIds.add(choice.nextDialogueId);
        }
        for (const range of choice.nextDialogueByAffection ?? []) {
          if (typeof range?.dialogueId === "string") {
            branchDialogueIds.add(range.dialogueId);
          }
        }
      }
    }
    const storyHookDialogueIds = new Set(
      this.storyHooks
        .filter(
          (hook) =>
            hook.status === "ready" &&
            hook.day === day &&
            hook.time === timeOfDay,
        )
        .map((hook) => hook.dialogueId ?? hook.id),
    );
    const preworkNodes = Array.from(this.dialogues.values())
      .filter(
        (dialogue) =>
          (storyHookDialogueIds.has(dialogue.id) ||
            (["mandatory", "narrative", "prework"].includes(dialogue.type) &&
              dialogue.day === day &&
              dialogue.time === timeOfDay)) &&
          !branchDialogueIds.has(dialogue.id) &&
          matchesConditions(
            dialogue.conditions,
            context,
            this.flags,
            this.eventStates,
          ),
      )
      .sort((left, right) => this._priority(left) - this._priority(right));

    this.blockingJobs = 0;
    this.blockingChoiceGroups.clear();
    this.workStartUnlocked = preworkNodes.length === 0;
    if (this.workStartUnlocked) {
      this.handlers.onWorkStartReady();
      return;
    }
    for (const dialogue of preworkNodes) {
      this._enqueueDialogue(dialogue.id, { blocksWork: true });
    }
  }

  beginWork() {
    this._offerPrivateEntry();
    this._offerNextReportChoice();
  }

  skipPrework() {
    this.blockingGeneration += 1;
    this.blockingJobs = 0;
    this.blockingChoiceGroups.clear();
    this.workStartUnlocked = true;
    this.hintDialogueActive = false;
    this.hintDialogueNextId = null;

    const retained = [];
    for (const job of this.queue) {
      if (job.blocksWork) {
        this._finishJob(job, false);
      } else {
        retained.push(job);
      }
    }
    this.queue = retained;
    if (this.currentJob?.blocksWork) {
      this.currentJob.cancelled = true;
      this._cancelActiveWait(false);
    }
    for (const [id, choice] of this.choices) {
      if (choice.blocksWork) {
        this.choices.delete(id);
      }
    }
    this._renderChoices();
    this._drain();
  }

  onDayEnd() {
    this.hintDialoguePending = false;
    if (this.hintDialogueActive) {
      this.hintDialogueActive = false;
      const retainedJobs = [];
      for (const job of this.queue) {
        if (job.hintDialogue) {
          this._finishJob(job, false);
        } else {
          retainedJobs.push(job);
        }
      }
      this.queue = retainedJobs;
      if (this.currentJob?.hintDialogue) {
        this.currentJob.cancelled = true;
        this._cancelActiveWait(false);
      }
      const hintGroups = new Set();
      for (const [id, choice] of this.choices) {
        if (choice.hintDialogue) {
          hintGroups.add(choice.groupId);
          this.choices.delete(id);
        }
      }
      for (const group of hintGroups) {
        this.blockingChoiceGroups.delete(group);
      }
      this._renderChoices();
    }
    const dayScopedKinds = new Set([
      "private-reply",
      "private-follow-up-reply",
      "report-reply",
      "checkin",
      "checkin-reply",
    ]);
    const retained = [];
    for (const job of this.queue) {
      if ((job.dayScoped || dayScopedKinds.has(job.kind)) && !job.resumeStarted) {
        this._finishJob(job, false);
      } else {
        job.resumeStarted = false;
        retained.push(job);
      }
    }
    this.queue = retained;

    if (
      this.currentJob?.dayScoped &&
      !this.currentJob.started &&
      this.activeWait?.kind === "reply"
    ) {
      this.currentJob.cancelled = true;
      this._cancelActiveWait(false);
    }
    this.privateSession = null;
    this.privateChatActive = false;
    this.workReportActive = false;
    this._removeChoicesByKind(
      new Set([
        "private-entry",
        "private-follow-up",
        "checkin-reply",
        "report-confirm",
      ]),
    );
    this.handlers.onStateChange?.(this.getDebugState());
  }

  onGameTimeTick(gameSecond, totalGameTime) {
    if (
      this.hintDialogueActive ||
      this.checkinPending ||
      this.privateChatActive ||
      this.workReportActive ||
      !this.checkinData ||
      this.checkinData.messages.length === 0
    ) {
      return;
    }
    const context = {
      ...this.handlers.getContext(),
      gameTime: gameSecond,
      totalGameTime,
    };
    if (!Number.isFinite(context.totalGameTime)) {
      console.error(
        "[Dialogue] Check-in requires a finite totalGameTime in its context.",
      );
      return;
    }
    const elapsed = context.totalGameTime - this.lastCheckinGameTime;
    if (elapsed < DIALOGUE_CONFIG.checkin.intervalGameSeconds) {
      return;
    }
    this.forceCheckin(context);
  }

  forceCheckin(context = this.handlers.getContext()) {
    if (
      this.hintDialogueActive ||
      this.checkinPending ||
      this.privateChatActive ||
      this.workReportActive
    ) {
      console.info("[Dialogue] A check-in message is already pending.");
      return false;
    }
    const candidates = (this.checkinData?.messages ?? [])
      .map((entry) =>
        typeof entry === "string"
          ? { dialogueId: entry }
          : entry,
      )
      .filter(
        (entry) =>
          entry &&
          this.dialogues.has(entry.dialogueId) &&
          matchesConditions(
            this.dialogues.get(entry.dialogueId).conditions,
            context,
            this.flags,
            this.eventStates,
          ),
      );
    const nonRepeating = candidates.filter(
      (entry) => entry.dialogueId !== this.lastCheckinId,
    );
    const selectable = nonRepeating.length > 0 ? nonRepeating : candidates;
    if (selectable.length === 0) {
      console.warn("[Dialogue] No eligible check-in dialogue is authored.");
      return false;
    }

    const entry = selectable[
      Math.floor(Math.random() * selectable.length)
    ];
    if (entry.dialogueId === this.lastCheckinId && candidates.length === 1) {
      console.warn("[Dialogue] The only check-in dialogue would repeat.");
      return false;
    }
    if (!Number.isFinite(context.totalGameTime)) {
      console.error(
        "[Dialogue] Check-in requires a finite totalGameTime in its context.",
      );
      return false;
    }
    this.checkinPending = true;
    this._removeChoicesByKind(new Set(["checkin-reply"]));
    const dialogue = this.dialogues.get(entry.dialogueId);
    this._enqueueDialogue(entry.dialogueId, {
      kind: "checkin",
      type: "checkin",
      priority: DIALOGUE_CONFIG.priorities.checkin,
      dayScoped: true,
      onComplete: (completed) => {
        this.checkinPending = false;
        if (!completed) {
          return;
        }
        this.lastCheckinId = entry.dialogueId;
        const deliveredAt = this.handlers.getContext().totalGameTime;
        if (Number.isFinite(deliveredAt)) {
          this.lastCheckinGameTime = deliveredAt;
        }
        const replyText =
          entry.replyChoiceText ??
          dialogue.replyChoiceText ??
          this.checkinData.replyChoiceText;
        if (typeof replyText !== "string") {
          return;
        }
        this._addChoice({
          id: `checkin-reply-${++this.sequence}`,
          groupId: `checkin-reply-${this.sequence}`,
          kind: "checkin-reply",
          text: replyText,
          payload: {
            dialogueId:
              entry.replyDialogueId ??
              dialogue.replyDialogueId ??
              (
                Array.isArray(entry.replyDialogueIds)
                  ? entry.replyDialogueIds[
                      Math.floor(Math.random() * entry.replyDialogueIds.length)
                    ]
                  : undefined
              ),
          },
        });
      },
    });
    return true;
  }

  discoverEvent(eventId, context = this.handlers.getContext()) {
    const definition = this.reportDefinitions.get(eventId);
    if (
      !definition ||
      context.day < (definition.minimumDay ?? 1) ||
      this.eventStates.has(eventId)
    ) {
      return false;
    }

    const state = {
      status: "discovered",
      statusHistory: ["discovered"],
      day: context.day,
      gameTime: context.gameTime,
      discoverySequence: ++this.reportDiscoverySequence,
    };
    this.eventStates.set(eventId, state);
    if (definition.choiceText) {
      state.status = "reportable";
      state.statusHistory.push("reportable");
      this._offerNextReportChoice();
    }
    this.handlers.onStateChange?.(this.getDebugState());
    return true;
  }

  _offerNextReportChoice() {
    this._removeChoicesByKind(new Set(["report"]));
    const hasPendingReport = Array.from(this.eventStates.values()).some(
      (state) =>
        state.status === "reported-awaiting-reply" ||
        state.status === "reply-complete-awaiting-confirmation",
    );
    if (hasPendingReport) {
      return;
    }
    const candidates = Array.from(this.eventStates.entries())
      .filter(([, state]) => state.status === "reportable")
      .sort(
        (left, right) =>
          (left[1].discoverySequence ?? 0) -
          (right[1].discoverySequence ?? 0),
      );
    const first = candidates[0];
    if (!first) {
      return;
    }
    const [eventId] = first;
    this._addChoice({
      id: `report-choice-${++this.sequence}`,
      groupId: `report-choice-${this.sequence}`,
      kind: "report",
      text: "이상현상 보고하기",
      payload: { eventId },
    });
  }

  completeDay(day) {
    if (!Number.isInteger(day) || this.completedDays.has(day)) {
      return false;
    }
    this.completedDays.add(day);
    this.handlers.changeAffection(10);
    console.info(`[Dialogue] Day ${day} completed; affection +10.`);
    this.handlers.onStateChange?.(this.getDebugState());
    return true;
  }

  runDialogue(id, options = {}) {
    return this._enqueueDialogue(id, { ...options, force: true });
  }

  startDay4HintDialogue({ restart = false } = {}) {
    if (this.hintDialogueActive) {
      return false;
    }
    if (restart) {
      this.flags.delete("day4.hint.completed");
      this.hintDialogueNextId = null;
    }
    if (this.flags.has("day4.hint.completed")) {
      return false;
    }
    const dialogueId = this.hintDialogueNextId ?? "day4.hint.start";
    if (!this.dialogues.has(dialogueId)) {
      console.error(`[Dialogue] Hint dialogue "${dialogueId}" is not available.`);
      return false;
    }
    this.hintDialogueActive = true;
    this.hintDialoguePending = false;
    this._renderChoices();
    this._enqueueDialogue(dialogueId, { hintDialogue: true, dayScoped: true });
    return true;
  }

  tryStartDay4HintDialogue() {
    const context = this.handlers.getContext();
    if (
      context.day !== 4 ||
      context.phase !== "playing" ||
      context.affection < 90 ||
      this.flags.has("day4.hint.completed") ||
      this.hintDialogueActive
    ) {
      return false;
    }
    this.hintDialoguePending = true;
    if (
      this.checkinPending ||
      this.privateChatActive ||
      this.workReportActive ||
      this.processing ||
      this.queue.length > 0 ||
      Array.from(this.choices.values()).some((choice) => choice.kind === "checkin-reply")
    ) {
      return false;
    }
    return this.startDay4HintDialogue();
  }

  _enqueueDialogue(id, options = {}) {
    const dialogue = this.dialogues.get(id);
    if (!dialogue) {
      console.warn(`[Dialogue] Dialogue "${id}" is not available.`);
      options.onComplete?.(false);
      return Promise.resolve(false);
    }

    const context = { ...this.handlers.getContext() };
    if (
      !options.force &&
      !matchesConditions(
        dialogue.conditions,
        context,
        this.flags,
        this.eventStates,
      )
    ) {
      options.onComplete?.(false);
      return Promise.resolve(false);
    }

    let responseDelayMs = 0;
    if (
      options.randomResponseDelayMs &&
      Number.isFinite(options.randomResponseDelayMs.minMs) &&
      Number.isFinite(options.randomResponseDelayMs.maxMs)
    ) {
      responseDelayMs = randomInteger(
        Math.max(0, options.randomResponseDelayMs.minMs),
        Math.max(0, options.randomResponseDelayMs.maxMs),
      );
    } else if (options.responseDelay) {
      const range = getReplyDelayRange(context.affection);
      responseDelayMs = randomInteger(range.minMs, range.maxMs);
    }
    const job = {
      id,
      dialogue,
      kind: options.kind ?? dialogue.type,
      priority: options.priority ?? this._priority(dialogue),
      sequence: ++this.sequence,
      responseDelayMs,
      blocksWork: Boolean(options.blocksWork),
      blockingGeneration: this.blockingGeneration,
      hintDialogue: Boolean(options.hintDialogue),
      dayScoped: Boolean(options.dayScoped),
      onComplete: options.onComplete,
      resolve: null,
      cancelled: false,
      started: false,
      nextLineIndex: 0,
      finished: false,
    };

    if (job.hintDialogue) {
      this.hintDialogueNextId = id;
    }
    if (job.blocksWork) {
      this.blockingJobs += 1;
      this.workStartUnlocked = false;
    }
    const promise = new Promise((resolve) => {
      job.resolve = resolve;
    });
    this.queue.push(job);
    this.queue.sort(
      (left, right) =>
        left.priority - right.priority || left.sequence - right.sequence,
    );
    this._drain();
    return promise;
  }

  _priority(dialogue) {
    return (
      dialogue.priority ??
      DIALOGUE_CONFIG.priorities[dialogue.type] ??
      DIALOGUE_CONFIG.priorities.narrative
    );
  }

  async _drain() {
    if (this.processing) {
      return;
    }
    const generation = this.generation;
    this.processing = true;
    try {
      while (generation === this.generation && this.queue.length > 0) {
        const index = this.hintDialogueActive
          ? this.queue.findIndex((entry) => entry.hintDialogue)
          : 0;
        if (index < 0) {
          break;
        }
        const [job] = this.queue.splice(index, 1);
        this.currentJob = job;
        try {
          let completed = true;

          if (job.responseDelayMs > 0) {
            completed = await this._waitWithTyping(
              job.responseDelayMs,
              generation,
              "reply",
            );
          }

          if (job.cancelled || !completed || generation !== this.generation) {
            this._finishJob(job, false);
            continue;
          }

          for (let index = job.nextLineIndex; index < job.dialogue.lines.length; index += 1) {
            const line = job.dialogue.lines[index];
            if (generation !== this.generation || job.cancelled) {
              completed = false;
              break;
            }
            if (line.speaker === "elly") {
              completed = await this._waitWithTyping(
                this._randomMessageInterval(),
                generation,
                "message",
              );
              if (!completed || generation !== this.generation) {
                break;
              }
            }
            const text = resolveText(line.text, this.handlers.getContext(), this.handlers.formatText);
            this.handlers.renderMessage(text, line.speaker);
            job.started = true;
            job.nextLineIndex = index + 1;
          }

          if (!completed || generation !== this.generation) {
            this._finishJob(job, false);
            continue;
          }

          for (const flag of job.dialogue.flagsSet ?? []) {
            this.flags.add(flag);
          }
          if (job.dialogue.event) {
            this.handlers.onGameEvent?.(job.dialogue.event, job.dialogue);
          }

          const shouldEnd =
            job.dialogue.end === true ||
            Boolean(
              job.dialogue.endCondition &&
                matchesConditions(
                  job.dialogue.endCondition,
                  this.handlers.getContext(),
                  this.flags,
                  this.eventStates,
                ),
            );
          const groupId = `dialogue:${job.id}:${job.sequence}`;
          let choiceCount = 0;
          if (!shouldEnd) {
            for (const choice of job.dialogue.choices) {
              if (
                !matchesConditions(
                  choice.conditions,
                  this.handlers.getContext(),
                  this.flags,
                  this.eventStates,
                )
              ) {
                continue;
              }
              this._addChoice({
                id: `${job.id}:${choice.id}:${job.sequence}`,
                groupId,
                kind: "dialogue",
                text: resolveText(choice.text, this.handlers.getContext()),
                payload: choice,
                blocksWork: job.blocksWork,
                hintDialogue: job.hintDialogue,
              });
              choiceCount += 1;
            }
          }
          if (job.blocksWork && choiceCount > 0) {
            this.blockingChoiceGroups.add(groupId);
          }

          if (job.dialogue.nextDialogueId && !shouldEnd) {
            this._enqueueDialogue(job.dialogue.nextDialogueId, {
              blocksWork: job.blocksWork,
              hintDialogue: job.hintDialogue,
            });
          }
          if (job.hintDialogue && shouldEnd) {
            this.hintDialogueActive = false;
            this.hintDialogueNextId = null;
            this.flags.add("day4.hint.completed");
            this._renderChoices();
          }
          job.onComplete?.(true);
          this._finishJob(job, true);
        } catch (error) {
          console.error(`[Dialogue] Failed to execute "${job.id}".`, error);
          this._finishJob(job, false);
        }
      }
    } finally {
      this.currentJob = null;
      this.processing = false;
      this._setTyping(false);
      this._maybeUnlockWorkStart();
      if (this.queue.some((job) => !this.hintDialogueActive || job.hintDialogue)) {
        globalThis.queueMicrotask(() => this._drain());
      }
    }
  }

  _finishJob(job, completed) {
    if (job.finished) {
      return;
    }
    job.finished = true;
    if (job.kind === "checkin" && !completed) {
      this.checkinPending = false;
    }
    if (job.blocksWork && job.blockingGeneration === this.blockingGeneration) {
      this.blockingJobs = Math.max(0, this.blockingJobs - 1);
    }
    job.resolve(completed);
    this.handlers.onStateChange?.(this.getDebugState());
  }

  _wait(milliseconds, generation, kind) {
    if (generation !== this.generation) {
      return Promise.resolve(false);
    }
    if (kind === "reply" && this.skipResponseWait) {
      return Promise.resolve(true);
    }
    if (kind === "message" && this.skipTypingEffect) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const timer = globalThis.setTimeout(() => {
        this.activeWait = null;
        resolve(generation === this.generation);
      }, milliseconds);
      this.activeWait = { timer, resolve, kind };
    });
  }

  _waitWithTyping(milliseconds, generation, kind) {
    if (generation !== this.generation) {
      return Promise.resolve(false);
    }
    if (kind === "reply" && this.skipResponseWait) {
      return Promise.resolve(true);
    }
    if (this.skipTypingEffect) {
      return this._wait(milliseconds, generation, kind);
    }

    const lead =
      DIALOGUE_CONFIG.typingLeadMs.minimum +
      Math.floor(
        Math.random() *
          (
            DIALOGUE_CONFIG.typingLeadMs.maximum -
            DIALOGUE_CONFIG.typingLeadMs.minimum +
            1
          ),
      );
    const leadBeforeMessage = Math.min(milliseconds, lead);
    const typingTimerMs = Math.max(0, milliseconds - leadBeforeMessage);

    return new Promise((resolve) => {
      let completed = false;
      let typingStarted = false;
      let remainingTimer = null;

      const typingTimer = globalThis.setTimeout(() => {
        if (generation !== this.generation) {
          return;
        }
        typingStarted = true;
        this._setTyping(true);
      }, typingTimerMs);

      remainingTimer = globalThis.setTimeout(() => {
        globalThis.clearTimeout(typingTimer);
        if (typingStarted) {
          this._setTyping(false);
        }
        completed = true;
        this.activeWait = null;
        resolve(generation === this.generation);
      }, milliseconds);

      this.activeWait = {
        timer: remainingTimer,
        resolve: (result) => {
          globalThis.clearTimeout(typingTimer);
          globalThis.clearTimeout(remainingTimer);
          if (typingStarted) {
            this._setTyping(false);
          }
          resolve(result);
        },
        kind,
      };
    });
  }

  _cancelActiveWait(result) {
    if (!this.activeWait) {
      return;
    }
    globalThis.clearTimeout(this.activeWait.timer);
    const { resolve } = this.activeWait;
    this.activeWait = null;
    resolve(result);
  }

  _randomMessageInterval() {
    const intervals = DIALOGUE_CONFIG.messageIntervalMs;
    return intervals[Math.floor(Math.random() * intervals.length)];
  }

  _setTyping(typing) {
    this.handlers.setTyping(Boolean(typing));
  }

  _addChoice(choice) {
    if (this.choices.has(choice.id)) {
      return;
    }
    this.choices.set(choice.id, choice);
    this._renderChoices();
  }

  _renderChoices() {
    this.handlers.renderChoices(
      Array.from(this.choices.values())
        .filter((choice) => !this.hintDialogueActive || choice.hintDialogue)
        .map(({ id, text, kind }) => ({
          id,
          text: resolveText(text, this.handlers.getContext(), this.handlers.formatText),
          kind,
        })),
    );
  }

  _removeChoiceGroup(groupId) {
    let removed = false;
    for (const [id, choice] of this.choices) {
      if (choice.groupId === groupId) {
        this.choices.delete(id);
        removed = true;
      }
    }
    this.blockingChoiceGroups.delete(groupId);
    if (removed) {
      this._renderChoices();
    }
  }

  _removeChoicesByKind(kinds) {
    const removedGroups = new Set();
    for (const [id, choice] of this.choices) {
      if (kinds.has(choice.kind)) {
        removedGroups.add(choice.groupId);
        this.choices.delete(id);
      }
    }
    for (const groupId of removedGroups) {
      this.blockingChoiceGroups.delete(groupId);
    }
    if (removedGroups.size > 0) {
      this._renderChoices();
    }
  }

  _maybeUnlockWorkStart() {
    if (
      this.workStartUnlocked ||
      this.blockingJobs > 0 ||
      this.blockingChoiceGroups.size > 0
    ) {
      return;
    }
    this.workStartUnlocked = true;
    this.handlers.onWorkStartReady();
  }

  _appendPlayerMessage(text) {
    this.handlers.renderMessage(
      resolveText(text, this.handlers.getContext(), this.handlers.formatText),
      "player",
    );
  }

  _changeAffection(delta) {
    if (Number.isFinite(delta) && delta !== 0) {
      this.handlers.changeAffection(delta);
    }
  }

  selectChoice(id) {
    const choice = this.choices.get(id);
    if (!choice || (this.hintDialogueActive && !choice.hintDialogue)) {
      return false;
    }
    const { groupId } = choice;

    if (choice.kind === "private-entry") {
      this._selectPrivateEntry(choice);
    } else if (choice.kind === "private-follow-up") {
      this._selectPrivateFollowUp(choice);
    } else if (choice.kind === "private-end") {
      this.privateSession = null;
      this.privateChatActive = false;
      this._removeChoiceGroup(groupId);
      this._offerPrivateEntry();
    } else if (choice.kind === "report") {
      this._selectReport(choice);
    } else if (choice.kind === "report-confirm") {
      this._selectReportConfirmation(choice);
    } else if (choice.kind === "checkin-reply") {
      this._selectCheckinReply(choice);
    } else if (choice.kind === "dialogue") {
      const payload = choice.payload;
      this._removeChoicesByKind(new Set(["checkin-reply"]));
      this._appendPlayerMessage(choice.text);
      this._changeAffection(payload.affectionDelta);
      for (const flag of payload.flagsSet ?? []) {
        this.flags.add(flag);
      }
      if (payload.event) {
        this.handlers.onGameEvent?.(payload.event, payload);
      }
      if (payload.nextDialogueId) {
        this._enqueueDialogue(payload.nextDialogueId, {
          blocksWork: choice.blocksWork,
          responseDelay: payload.responseDelay === true,
          hintDialogue: choice.hintDialogue,
        });
      }
      if (Array.isArray(payload.nextDialogueByAffection)) {
        const affection = this.handlers.getContext().affection;
        const nextRange = payload.nextDialogueByAffection.find(
          (range) =>
            affection >= range.minimum &&
            affection <= range.maximum,
        );
        if (nextRange) {
          this._enqueueDialogue(nextRange.dialogueId, {
            blocksWork: choice.blocksWork,
          });
        }
      }
      this._removeChoiceGroup(groupId);
    }
    this._maybeUnlockWorkStart();
    this.handlers.onStateChange?.(this.getDebugState());
    return true;
  }

  _offerPrivateEntry() {
    const entryPoint = this.privateData?.entryPoint;
    const context = this.handlers.getContext();
    const hasAvailableLowReply =
      context.affection >= 60 &&
      context.affection <= 60 &&
      (this.privateData?.lowReplies ?? []).some(
        (reply) =>
          reply &&
          typeof reply.dialogueId === "string" &&
          this.dialogues.has(reply.dialogueId) &&
          matchesConditions(
            reply.conditions,
            context,
            this.flags,
            this.eventStates,
          ),
      );
    const hasAvailableTopic =
      context.affection >= 61 &&
      (this.privateData?.topics ?? []).some(
        (topic) =>
          topic &&
          typeof topic.id === "string" &&
          typeof topic.firstReplyDialogueId === "string" &&
          this.dialogues.has(topic.firstReplyDialogueId) &&
          !this.privateTopicIdsUsed.has(topic.id) &&
          matchesConditions(
            topic.conditions,
            context,
            this.flags,
            this.eventStates,
          ),
      );
    if (
      !entryPoint ||
      typeof entryPoint.choiceText !== "string" ||
      context.affection < 60 ||
      (!hasAvailableLowReply && !hasAvailableTopic) ||
      this.privateUsesToday >= getPrivateDailyLimit(context.affection) ||
      Array.from(this.choices.values()).some(
        (choice) => choice.kind === "private-entry",
      )
    ) {
      return;
    }
    this._addChoice({
      id: `private-entry-${this.day}-${++this.sequence}`,
      groupId: `private-entry-${this.day}`,
      kind: "private-entry",
      text: entryPoint.choiceText,
    });
  }

  _selectPrivateEntry(choice) {
    const context = this.handlers.getContext();
    const affectionAtStart = context.affection;
    this.privateChatActive = true;
    this._removeChoicesByKind(new Set(["checkin-reply"]));
    const playerText =
      this.privateData?.entryPoint?.playerText ??
      "대리님. 뭐 하고 계세요?";
    this._removeChoiceGroup(choice.groupId);
    this._appendPlayerMessage(playerText);
    if (affectionAtStart <= 60) {
      this.privateUsesToday += 1;
      this._changeAffection(
        getPrivateInitialAffectionDelta(affectionAtStart),
      );
      const candidates = (this.privateData?.lowReplies ?? []).filter(
        (reply) =>
          reply &&
          typeof reply.dialogueId === "string" &&
          matchesConditions(
            reply.conditions,
            { ...context, affection: affectionAtStart },
            this.flags,
            this.eventStates,
          ),
      );
      if (candidates.length === 0) {
        this.privateSession = null;
        this.privateChatActive = false;
        this._offerPrivateEntry();
        return;
      }
      const selected =
        candidates[Math.floor(Math.random() * candidates.length)];
      this._enqueueDialogue(selected.dialogueId, {
        kind: "private-reply",
        type: "private",
        priority: DIALOGUE_CONFIG.priorities.private,
        responseDelay: true,
        dayScoped: true,
        onComplete: () => {
          this.privateChatActive = false;
          this._offerPrivateEntry();
        },
      });
      return;
    }
    const availableTopics = (this.privateData?.topics ?? []).filter(
      (topic) =>
        topic &&
        typeof topic.id === "string" &&
        typeof topic.firstReplyDialogueId === "string" &&
        this.dialogues.has(topic.firstReplyDialogueId) &&
        !this.privateTopicIdsUsed.has(topic.id) &&
        matchesConditions(
          topic.conditions,
          { ...context, affection: affectionAtStart },
          this.flags,
          this.eventStates,
        ),
    );
    if (availableTopics.length === 0) {
      console.warn("[Dialogue] No unused private conversation topic is authored.");
      this.privateChatActive = false;
      return;
    }

    this.privateUsesToday += 1;
    this._changeAffection(
      getPrivateInitialAffectionDelta(affectionAtStart),
    );

    const topic =
      availableTopics[Math.floor(Math.random() * availableTopics.length)];
    this.privateTopicIdsUsed.add(topic.id);
    this.privateSession = {
      id: ++this.privateSessionSequence,
      topic,
      followUpsUsed: 0,
      followUpLimit: getPrivateFollowUpLimit(affectionAtStart),
      remainingFollowUps: Array.isArray(topic.followUps)
        ? topic.followUps
            .flat()
            .filter((option) => isRecord(option) && typeof option.choiceText === "string")
            .map((option) => ({ ...option }))
        : [],
    };
    if (!topic.firstReplyDialogueId) {
      console.warn(
        `[Dialogue] Private topic "${topic.id}" has no first reply yet.`,
      );
      this.privateSession = null;
      this.privateChatActive = false;
      this._offerPrivateEntry();
      return;
    }
    this._enqueueDialogue(topic.firstReplyDialogueId, {
      kind: "private-reply",
      type: "private",
      priority: DIALOGUE_CONFIG.priorities.private,
      responseDelay: true,
      dayScoped: true,
      onComplete: () => this._offerPrivateFollowUps(),
    });
  }

  _offerPrivateFollowUps() {
    const session = this.privateSession;
    if (!session) {
      this.privateChatActive = false;
      this._offerPrivateEntry();
      return;
    }
    if (session.followUpsUsed >= session.followUpLimit) {
      this.privateSession = null;
      this.privateChatActive = false;
      this._offerPrivateEntry();
      return;
    }

    const topicFollowUps = session.topic.followUps;
    let options;
    if (
      Array.isArray(topicFollowUps) &&
      topicFollowUps.every((entry) => isRecord(entry))
    ) {
      options = Array.isArray(session.remainingFollowUps)
        ? session.remainingFollowUps.slice(
            0,
            session.followUpLimit - session.followUpsUsed,
          )
        : [];
    } else {
      const round = topicFollowUps?.[session.followUpsUsed];
      options = Array.isArray(round) ? round : round ? [round] : [];
    }
    if (options.length === 0) {
      this.privateSession = null;
      this.privateChatActive = false;
      this._offerPrivateEntry();
      return;
    }

    const groupId = `private-follow-up-${session.id}-${session.followUpsUsed}`;
    for (const option of options) {
      if (!option || typeof option.choiceText !== "string") {
        continue;
      }
      this._addChoice({
        id: `${groupId}-${option.id ?? this.sequence}`,
        groupId,
        kind: "private-follow-up",
        text: option.choiceText,
        payload: option,
      });
    }
    const endChoiceText = this.privateData?.endConversationChoice;
    if (typeof endChoiceText === "string") {
      this._addChoice({
        id: `${groupId}-end`,
        groupId,
        kind: "private-end",
        text: endChoiceText,
      });
    }
  }

  _selectPrivateFollowUp(choice) {
    const session = this.privateSession;
    const option = choice.payload;
    this._removeChoicesByKind(new Set(["checkin-reply"]));
    this._removeChoiceGroup(choice.groupId);
    this._appendPlayerMessage(choice.text);
    if (!session) {
      return;
    }
    session.followUpsUsed += 1;
    if (Array.isArray(session.remainingFollowUps)) {
      session.remainingFollowUps = session.remainingFollowUps.filter(
        (followUp) =>
          followUp !== option &&
          followUp.id !== option.id,
      );
    }
    if (!option.replyDialogueId) {
      console.warn(
        `[Dialogue] Private follow-up "${option.id ?? choice.id}" has no reply yet.`,
      );
      this._offerPrivateFollowUps();
      return;
    }
    this._enqueueDialogue(option.replyDialogueId, {
      kind: "private-follow-up-reply",
      type: "private",
      priority: DIALOGUE_CONFIG.priorities.private,
      responseDelay: true,
      dayScoped: true,
      onComplete: () => this._offerPrivateFollowUps(),
    });
  }

  _selectReport(choice) {
    const eventId = choice.payload.eventId;
    const state = this.eventStates.get(eventId);
    const definition = this.reportDefinitions.get(eventId);
    if (!state || state.status !== "reportable" || !definition) {
      this._removeChoiceGroup(choice.groupId);
      return;
    }
    state.status = "reported-awaiting-reply";
    this.workReportActive = true;
    state.statusHistory.push("reported-awaiting-reply");
    state.reportedAtDay = this.handlers.getContext().day;
    this._removeChoiceGroup(choice.groupId);
    this._removeChoicesByKind(new Set(["private-entry"]));
    this._removeChoicesByKind(new Set(["checkin-reply"]));
    this._appendPlayerMessage(
      definition.reportText ?? choice.text,
    );

    if (!definition.replyDialogueId) {
      console.warn(
        `[Dialogue] Report "${eventId}" is waiting for its authored reply.`,
      );
      this.workReportActive = false;
      return;
    }
    this._enqueueDialogue(definition.replyDialogueId, {
      kind: "report-reply",
      type: "report",
      priority: DIALOGUE_CONFIG.priorities.report,
      randomResponseDelayMs: {
        minMs: DIALOGUE_CONFIG.workReport.minimumReplyDelayMs,
        maxMs: DIALOGUE_CONFIG.workReport.maximumReplyDelayMs,
      },
      dayScoped: true,
      onComplete: (completed) => {
        if (!completed) {
          return;
        }
        const currentState = this.eventStates.get(eventId);
        if (!currentState) {
          console.error(`[Dialogue] Report state missing after reply: ${eventId}`);
          return;
        }
        currentState.status = "reply-complete-awaiting-confirmation";
        currentState.statusHistory.push("reply-complete-awaiting-confirmation");
        this._changeAffection(1);
        this._addChoice({
          id: `report-confirm-${eventId}-${++this.sequence}`,
          groupId: `report-confirm-${eventId}-${this.sequence}`,
          kind: "report-confirm",
          text: "네, 알겠습니다.",
          payload: { eventId },
        });
      },
    });
  }

  _selectReportConfirmation(choice) {
    const eventId = choice.payload.eventId;
    const state = this.eventStates.get(eventId);
    if (!state || state.status !== "reply-complete-awaiting-confirmation") {
      this._removeChoiceGroup(choice.groupId);
      return;
    }
    this._removeChoiceGroup(choice.groupId);
    this._appendPlayerMessage(choice.text);
    state.status = "replied";
    state.statusHistory.push("replied");
    this.workReportActive = false;
    this._offerNextReportChoice();
  }

  _selectCheckinReply(choice) {
    this._removeChoiceGroup(choice.groupId);
    this._appendPlayerMessage(choice.text);
    this._changeAffection(1);
    if (!choice.payload.dialogueId) {
      console.warn("[Dialogue] Check-in reply has no response dialogue yet.");
      return;
    }
    this._enqueueDialogue(choice.payload.dialogueId, {
      kind: "checkin-reply",
      type: "checkin",
      priority: DIALOGUE_CONFIG.priorities.checkin,
      responseDelay: true,
      dayScoped: true,
    });
  }

  forcePrivateChoice() {
    this._offerPrivateEntry();
  }

  resetPrivateDailyUses() {
    this.privateUsesToday = 0;
    this.privateSession = null;
    this.privateChatActive = false;
    this.workReportActive = false;
    for (const state of this.eventStates.values()) {
      if (
        state.status === "reported-awaiting-reply" ||
        state.status === "reply-complete-awaiting-confirmation"
      ) {
        state.status = "reportable";
        state.statusHistory.push("reportable");
      }
    }
    this.choices.clear();
    this.blockingChoiceGroups.clear();
    this._renderChoices();
    this._removeChoicesByKind(
      new Set(["private-entry", "private-follow-up", "private-end"]),
    );
    this._offerPrivateEntry();
  }

  resetDiscoveryRecords() {
    this.eventStates.clear();
    this._removeChoicesByKind(new Set(["report"]));
    this.handlers.onStateChange?.(this.getDebugState());
  }

  setSkipResponseWait(skip) {
    this.skipResponseWait = Boolean(skip);
    if (
      this.skipResponseWait &&
      this.activeWait?.kind === "reply"
    ) {
      this._cancelActiveWait(true);
    }
  }

  setSkipTypingEffect(skip) {
    this.skipTypingEffect = Boolean(skip);
    if (this.skipTypingEffect) {
      this._setTyping(false);
    }
  }

  _cancelAllJobs() {
    this.generation += 1;
    this._cancelActiveWait(false);
    for (const job of this.queue) {
      job.resolve(false);
    }
    this.queue.length = 0;
    this.currentJob = null;
    this.choices.clear();
    this.blockingJobs = 0;
    this.blockingGeneration += 1;
    this.blockingChoiceGroups.clear();
    this.workStartUnlocked = true;
    this.checkinPending = false;
    this.hintDialoguePending = false;
    this.hintDialogueActive = false;
    this._setTyping(false);
    this._renderChoices();
  }

  getDebugState() {
    return {
      loaded: this.loaded,
      dialogueIds: Array.from(this.dialogues.keys()),
      queuedJobs: this.queue.map(({ id, kind, priority }) => ({
        id,
        kind,
        priority,
      })),
      activeJob: this.currentJob
        ? {
            id: this.currentJob.id,
            kind: this.currentJob.kind,
            priority: this.currentJob.priority,
          }
        : null,
      activeChoices: Array.from(this.choices.values()).map((choice) => ({
        id: choice.id,
        kind: choice.kind,
      })),
      day: this.day,
      privateUsesToday: this.privateUsesToday,
      privateTopicIdsUsed: Array.from(this.privateTopicIdsUsed),
      flags: Array.from(this.flags),
      eventStates: Object.fromEntries(
        Array.from(this.eventStates.entries()).map(([id, state]) => [id, state]),
      ),
      reportStates: Object.fromEntries(
        Array.from(this.reportDefinitions.keys()).map((id) => [
          id,
          this.eventStates.get(id) ?? { status: "not-discovered" },
        ]),
      ),
      skipResponseWait: this.skipResponseWait,
      skipTypingEffect: this.skipTypingEffect,
      checkinPending: this.checkinPending,
      hintDialoguePending: this.hintDialoguePending,
      hintDialogueActive: this.hintDialogueActive,
      privateChatActive: this.privateChatActive,
      workReportActive: this.workReportActive,
    };
  }

  getReportEventIds() {
    return Array.from(this.reportDefinitions.keys());
  }
}
