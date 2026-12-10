export const DIALOGUE_CONFIG = {
  affection: {
    initial: 50,
    minimum: 0,
    maximum: 100,
    relationships: [
      { minimum: 0, maximum: 19, id: "distant", label: "사무적이고 거리감 있음" },
      { minimum: 20, maximum: 39, id: "work-focused", label: "업무 중심" },
      { minimum: 40, maximum: 60, id: "friendly", label: "친절하지만 사적 대화는 거절" },
      { minimum: 61, maximum: 69, id: "open", label: "사적 대화 가능" },
      { minimum: 70, maximum: 79, id: "close", label: "일상적인 친밀감" },
      { minimum: 80, maximum: 100, id: "intimate", label: "특별한 친밀감" },
    ],
  },
  replyDelays: [
    { minimum: 0, maximum: 19, minMs: 20000, maxMs: 35000 },
    { minimum: 20, maximum: 39, minMs: 12000, maxMs: 20000 },
    { minimum: 40, maximum: 60, minMs: 7000, maxMs: 12000 },
    { minimum: 61, maximum: 79, minMs: 3000, maxMs: 7000 },
    { minimum: 80, maximum: 100, minMs: 1000, maxMs: 3000 },
  ],
  messageIntervalMs: [1000, 1500, 2000],
  typingLeadMs: {
    minimum: 1500,
    maximum: 3000,
  },
  priorities: {
    mandatory: 1,
    narrative: 1,
    prework: 2,
    report: 3,
    private: 4,
    checkin: 5,
  },
  workReport: {
    minimumReplyDelayMs: 1000,
    maximumReplyDelayMs: 5000,
  },
  privateConversation: {
    entryPointId: "private.start",
    maximumDailyUses: [
      { minimum: 0, maximum: 69, uses: 1 },
      { minimum: 70, maximum: 100, uses: 2 },
    ],
    initialAffectionDelta: [
      { minimum: 0, maximum: 60, delta: -1 },
      { minimum: 61, maximum: 100, delta: 0 },
    ],
    followUpLimits: [
      { minimum: 0, maximum: 60, count: 0 },
      { minimum: 61, maximum: 69, count: 1 },
      { minimum: 70, maximum: 79, count: 2 },
      { minimum: 80, maximum: 100, count: 3 },
    ],
  },
  checkin: {
    intervalGameSeconds: 200,
  },
};

function findRange(ranges, affection) {
  const clampedAffection = Math.max(
    DIALOGUE_CONFIG.affection.minimum,
    Math.min(DIALOGUE_CONFIG.affection.maximum, Number(affection) || 0),
  );
  return ranges.find(
    (range) =>
      clampedAffection >= range.minimum &&
      clampedAffection <= range.maximum,
  );
}

export function getRelationship(affection) {
  return findRange(DIALOGUE_CONFIG.affection.relationships, affection);
}

export function getReplyDelayRange(affection) {
  const { minMs, maxMs } = findRange(
    DIALOGUE_CONFIG.replyDelays,
    affection,
  );
  return { minMs, maxMs };
}

export function getPrivateDailyLimit(affection) {
  return findRange(
    DIALOGUE_CONFIG.privateConversation.maximumDailyUses,
    affection,
  ).uses;
}

export function getPrivateInitialAffectionDelta(affection) {
  return findRange(
    DIALOGUE_CONFIG.privateConversation.initialAffectionDelta,
    affection,
  ).delta;
}

export function getPrivateFollowUpLimit(affection) {
  return findRange(
    DIALOGUE_CONFIG.privateConversation.followUpLimits,
    affection,
  ).count;
}

export function clampAffection(value) {
  return Math.max(
    DIALOGUE_CONFIG.affection.minimum,
    Math.min(DIALOGUE_CONFIG.affection.maximum, value),
  );
}

export function randomInteger(minimum, maximum, random = Math.random) {
  return minimum + Math.floor(random() * (maximum - minimum + 1));
}

