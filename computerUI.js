import { managementGuide } from "./managementGuide.js";
import { workOrder } from "./computerDocuments.js";

const switchLabels = {
  green: "초록 스위치",
  yellow: "노란 스위치",
  violet: "보라 스위치",
};

export function createComputerUI({ getState, startWork, finishWork, submitPassword, onWorkOrderOpened, onOpen, onClose }) {
  const overlay = document.querySelector("#computer-overlay");
  const frame = overlay.querySelector(".computer-ui__frame");
  const exitButton = overlay.querySelector(".computer-ui__exit");
  const icons = overlay.querySelector(".computer-ui__icons");
  const workButton = overlay.querySelector('[data-computer-action="work"]');
  const workLabel = overlay.querySelector("[data-computer-work-label]");
  const guideButton = overlay.querySelector('[data-computer-action="guide"]');
  const ellyButton = overlay.querySelector('[data-computer-action="elly"]');
  const documentWindow = overlay.querySelector(".computer-ui__document");
  const guideContent = overlay.querySelector("[data-computer-guide]");
  const guideActions = overlay.querySelector("[data-computer-guide-actions]");
  const guideCloseButton = overlay.querySelector("[data-computer-close-guide]");
  const dialog = overlay.querySelector(".computer-ui__dialog");
  const dialogTitle = overlay.querySelector("#computer-dialog-title");
  const dialogMessage = overlay.querySelector("#computer-dialog-message");
  const confirmButton = overlay.querySelector("[data-computer-confirm]");
  const cancelButton = overlay.querySelector("[data-computer-cancel]");
  const passwordForm = overlay.querySelector("#computer-password-form");
  const passwordInput = overlay.querySelector("#computer-password");
  const passwordHint = overlay.querySelector("[data-computer-password-hint]");
  const passwordCount = overlay.querySelector("[data-computer-password-count]");
  const passwordError = overlay.querySelector("[data-computer-password-error]");
  const lockoutInfo = overlay.querySelector("[data-computer-lockout-info]");
  const documentCloseButton = overlay.querySelector("[data-computer-close-document]");
  const dayLabel = overlay.querySelector("[data-computer-day]");
  const timeLabel = overlay.querySelector("[data-computer-time]");
  const statusLabel = overlay.querySelector("[data-computer-status]");
  let closeTimer;
  let generation = 0;
  let confirmAction;
  let passwordDialog = false;
  let previousFocus;
  let restoreFocusAfterClose = true;
  let documentSourceButton = guideButton;

  function isOpen() {
    return !overlay.hidden;
  }

  function updateStatus() {
    if (!isOpen()) {
      return;
    }
    const state = getState();
    const working = state.phase === "playing" || state.phase === "work-complete";
    workLabel.textContent = working ? "업무 종료" : "근무 시작";
    dayLabel.textContent = state.date ? `DAY ${state.day} · ${state.date}` : `DAY ${state.day}`;
    timeLabel.textContent = state.time;
    statusLabel.textContent = state.phase === "work-complete" ? "근무 완료" : working ? "근무 중" : "근무 대기";
  }

  function hideDialog() {
    dialog.hidden = true;
    passwordForm.hidden = true;
    lockoutInfo.hidden = true;
    passwordInput.value = "";
    passwordDialog = false;
    icons.inert = false;
    documentWindow.inert = false;
    confirmAction = undefined;
  }

  function showDialog(title, message, action, error = false) {
    passwordForm.hidden = true;
    lockoutInfo.hidden = true;
    passwordDialog = false;
    dialogTitle.textContent = title;
    dialogMessage.textContent = message;
    dialog.classList.toggle("is-error", error);
    confirmAction = action;
    cancelButton.hidden = !action;
    confirmButton.hidden = false;
    icons.inert = true;
    documentWindow.inert = true;
    dialog.hidden = false;
    confirmButton.focus();
  }

  function close({ restoreFocus = true } = {}) {
    if (!restoreFocus) {
      restoreFocusAfterClose = false;
    }
    if (!isOpen() || closeTimer) {
      return;
    }
    restoreFocusAfterClose = restoreFocus;
    generation += 1;
    hideDialog();
    documentWindow.hidden = true;
    frame.inert = true;
    overlay.classList.remove("is-visible");
    closeTimer = window.setTimeout(() => {
      overlay.hidden = true;
      closeTimer = undefined;
      onClose();
      if (restoreFocusAfterClose && previousFocus instanceof HTMLElement &&
          previousFocus.isConnected &&
          previousFocus.getClientRects().length > 0 &&
          !previousFocus.matches(":disabled")) {
        previousFocus.focus();
      }
    }, 150);
  }

  function open() {
    if (isOpen() && !closeTimer) {
      return;
    }
    window.clearTimeout(closeTimer);
    closeTimer = undefined;
    restoreFocusAfterClose = true;
    previousFocus = document.activeElement;
    frame.inert = false;
    overlay.hidden = false;
    updateStatus();
    onOpen();
    exitButton.focus();
    const opening = ++generation;
    requestAnimationFrame(() => {
      if (opening === generation) {
        overlay.classList.add("is-visible");
      }
    });
  }

  function renderManagementGuide() {
    const heading = document.createElement("h2");
    heading.className = "computer-ui__guide-title";
    heading.textContent = managementGuide.title;
    guideContent.replaceChildren(heading);

    const classification = document.createElement("p");
    classification.className = "computer-ui__guide-classification";
    classification.textContent = managementGuide.classification;
    guideContent.append(classification);

    function appendParagraphs(container, paragraphs) {
      for (const paragraph of paragraphs) {
        const text = document.createElement("p");
        if (paragraph.bullet) {
          text.classList.add("is-bullet");
          text.append(document.createTextNode("- "));
        }
        for (const color of paragraph.switchColors ?? []) {
          const label = switchLabels[color];
          if (label) {
            const swatch = document.createElement("span");
            swatch.className = `computer-ui__switch-swatch is-${color}`;
            swatch.setAttribute("role", "img");
            swatch.setAttribute("aria-label", label);
            text.append(swatch);
          } else {
            console.error(`[Computer] Unknown guide switch color: ${color}`);
          }
        }
        text.append(document.createTextNode(paragraph.text));
        container.append(text);
      }
    }

    for (const section of managementGuide.sections) {
      const container = document.createElement("section");
      container.className = "computer-ui__guide-section";
      const title = document.createElement("h3");
      title.textContent = `${section.number}. ${section.title}`;
      container.append(title);
      appendParagraphs(container, section.paragraphs ?? []);
      for (const item of section.items ?? []) {
        const subtitle = document.createElement("h4");
        subtitle.textContent = item.title;
        container.append(subtitle);
        for (const subsection of item.subsections) {
          const subheading = document.createElement("h5");
          subheading.textContent = subsection.title;
          container.append(subheading);
          appendParagraphs(container, subsection.paragraphs);
        }
      }
      guideContent.append(container);
    }
  }

  function showDocument(documentData, sourceButton) {
    documentSourceButton = sourceButton;
    const isGuide = documentData === managementGuide;
    if (isGuide) {
      renderManagementGuide();
    } else {
      const classification = document.createElement("p");
      classification.className = "computer-ui__order-classification";
      classification.textContent = documentData.classification;
      const heading = document.createElement("h2");
      heading.className = "computer-ui__order-title";
      heading.textContent = documentData.heading;
      const recipient = document.createElement("p");
      recipient.textContent = getState().staffRecipient;
      guideContent.replaceChildren(classification, heading, recipient);
      for (const paragraph of documentData.paragraphs) {
        const element = document.createElement("p");
        element.className = "computer-ui__order-paragraph";
        element.textContent = paragraph;
        guideContent.append(element);
      }
      const signature = document.createElement("p");
      signature.className = "computer-ui__order-signature";
      signature.textContent = getState().staffSignature;
      guideContent.append(signature);
    }
    guideContent.scrollTop = 0;
    guideActions.hidden = false;
    guideActions.classList.toggle("is-order", !isGuide);
    documentWindow.querySelector(".computer-ui__window-title span").textContent =
      documentData.title;
    documentWindow.setAttribute("aria-label", documentData.title);
    documentCloseButton.setAttribute("aria-label", `${documentData.title} 닫기`);
    documentWindow.hidden = false;
    if (!isGuide) {
      onWorkOrderOpened();
    }
    documentCloseButton.focus();
  }

  function showLockout() {
    showDialog(
      `보안 인증 — ${getState().staffName}`,
      "인증 실패 횟수 초과.\n금일 접근 권한이 차단되었습니다.",
      undefined,
      true,
    );
    lockoutInfo.hidden = false;
  }

  function updatePasswordInfo(message = "") {
    const { passwordFailures, passwordHintRevealed } = getState();
    passwordHint.hidden = !passwordHintRevealed;
    passwordCount.textContent = `${passwordFailures}/5`;
    passwordError.textContent = message;
  }

  function showPasswordDialog() {
    showDialog(`보안 인증 — ${getState().staffName}`, "등록된 패스워드를 입력하십시오.", () => {});
    passwordDialog = true;
    passwordForm.hidden = false;
    passwordInput.value = "";
    updatePasswordInfo();
    passwordInput.focus();
  }

  function handlePasswordSubmission() {
    if (!passwordDialog || dialog.hidden) {
      return;
    }
    const result = submitPassword(passwordInput.value);
    passwordInput.value = "";
    if (result === "success") {
      hideDialog();
      showDocument(workOrder, ellyButton);
    } else if (result === "locked") {
      showLockout();
    } else {
      updatePasswordInfo(result === "empty" ? "패스워드를 입력하십시오." : "패스워드가 올바르지 않습니다.");
      passwordInput.focus();
    }
  }

  exitButton.addEventListener("click", close);
  function closeDocument() {
    documentWindow.hidden = true;
    documentSourceButton.focus();
  }
  documentCloseButton.addEventListener("click", closeDocument);
  guideCloseButton.addEventListener("click", closeDocument);
  workButton.addEventListener("click", () => {
    documentWindow.hidden = true;
    const state = getState();
    if (state.phase === "work-complete") {
      if (!finishWork()) {
        showDialog("업무 종료", "엔딩 데이터를 불러오지 못했습니다.", undefined, true);
      }
    } else if (state.phase === "playing") {
      showDialog("근무 종료", state.day === 5
        ? "아직 근무를 종료할 수 없습니다.\n정해진 근무 시간이 끝난 뒤 업무를 종료하십시오."
        : "현재 근무를 종료할 수 없습니다.\n근무는 정해진 시간이 되면 자동 종료됩니다.");
    } else {
      showDialog("근무 시작", "금일 근무를 시작하시겠습니까?", () => {
        if (startWork()) {
          close();
        } else {
          showDialog("근무 시작", "아직 근무를 시작할 수 없습니다.", undefined, true);
        }
      });
    }
  });
  guideButton.addEventListener("click", () => {
    showDocument(managementGuide, guideButton);
  });
  ellyButton.addEventListener("click", () => {
    documentWindow.hidden = true;
    const state = getState();
    if (state.folderUnlocked) {
      showDocument(workOrder, ellyButton);
    } else if (state.passwordFailures >= 5) {
      showLockout();
    } else {
      showPasswordDialog();
    }
  });
  confirmButton.addEventListener("click", () => {
    if (passwordDialog) {
      handlePasswordSubmission();
      return;
    }
    const action = confirmAction;
    hideDialog();
    if (action) {
      action();
    } else {
      workButton.focus();
    }
  });
  cancelButton.addEventListener("click", () => {
    hideDialog();
    workButton.focus();
  });
  passwordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    handlePasswordSubmission();
  });

  overlay.addEventListener("pointerdown", (event) => event.stopPropagation());
  overlay.addEventListener("pointermove", (event) => event.stopPropagation());
  document.addEventListener("keydown", (event) => {
    if (!isOpen()) {
      return;
    }
    if (closeTimer) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      const buttons = Array.from(overlay.querySelectorAll("button, input")).filter(
        (element) => !element.closest("[hidden]") && !element.closest("[inert]"),
      );
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (!overlay.contains(document.activeElement) ||
          (event.shiftKey && document.activeElement === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  return {
    open,
    close,
    isOpen,
    updateStatus,
    openWorkOrderForTesting() {
      open();
      showDocument(workOrder, ellyButton);
    },
  };
}
