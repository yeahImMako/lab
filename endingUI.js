import { DialogueSystem } from "./dialogue/dialogueSystem.js";

export function createNarrativeEnding(sourceDialogue, onComplete, formatText) {
  const overlay = document.querySelector("#narrative-ending");
  const chat = document.querySelector("#ending-chat");
  const messages = document.querySelector("#ending-messages");
  const list = document.querySelector("#ending-message-list");
  const typing = document.querySelector("#ending-typing");
  const form = document.querySelector("#ending-reply-form");
  const reply = document.querySelector("#ending-reply");
  const send = document.querySelector("#ending-send");
  const gameOver = document.querySelector("#ending-game-over");
  const timers = new Set();
  let generation = 0;
  let active = false;
  let submitted = false;
  let composing = false;

  function appendMessage(text, sender) {
    const message = document.createElement("p");
    message.className = `radio-message radio-message--${sender}`;
    message.textContent = text;
    list.insertBefore(message, typing);
    messages.scrollTop = messages.scrollHeight;
  }

  const runner = new DialogueSystem({
    getContext: () => ({}),
    formatText,
    renderMessage: appendMessage,
    renderChoices: () => {},
    setTyping: (visible) => {
      typing.hidden = !visible;
      messages.scrollTop = messages.scrollHeight;
    },
    changeAffection: () => {},
    onWorkStartReady: () => {},
  });

  function later(callback, milliseconds, token) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (token === generation) {
        callback();
      }
    }, milliseconds);
    timers.add(timer);
  }

  function endChat(waitMs, fadeMs, token) {
    later(() => {
      chat.style.setProperty("--ending-fade-duration", `${fadeMs}ms`);
      chat.classList.add("is-fading");
      later(() => {
        chat.hidden = true;
        gameOver.hidden = false;
        requestAnimationFrame(() => {
          if (token === generation) {
            gameOver.classList.add("is-visible");
          }
        });
        later(onComplete, 1000, token);
      }, fadeMs, token);
    }, waitMs, token);
  }

  function start(kind, day) {
    if (active) {
      return false;
    }
    const id = kind === "normal"
      ? "ending.normal"
      : day === 4 ? "ending.hidden.last-day" : "ending.hidden.remaining";
    if (!sourceDialogue.dialogues.has(id)) {
      console.error(`[Ending] Missing dialogue: ${id}`);
      return false;
    }
    active = true;
    submitted = false;
    const token = ++generation;
    runner.dialogues = sourceDialogue.dialogues;
    list.replaceChildren(typing);
    typing.hidden = true;
    reply.value = "";
    send.disabled = true;
    form.hidden = true;
    chat.hidden = true;
    chat.classList.remove("is-fading");
    gameOver.hidden = true;
    gameOver.classList.remove("is-visible");
    overlay.hidden = false;
    requestAnimationFrame(() => {
      if (token === generation) {
        overlay.classList.add("is-visible");
      }
    });
    later(() => {
      chat.hidden = false;
      runner.runDialogue(id).then((completed) => {
        if (!completed || token !== generation) {
          return;
        }
        if (kind === "normal") {
          appendMessage("대화가 종료되었습니다.", "system");
          endChat(4000, 3000, token);
        } else {
          form.hidden = false;
          reply.focus();
        }
      });
    }, 1000, token);
    return true;
  }

  function reset() {
    generation += 1;
    for (const timer of timers) {
      window.clearTimeout(timer);
    }
    timers.clear();
    runner.stopForDeath();
    active = false;
    submitted = false;
    composing = false;
    overlay.classList.remove("is-visible");
    overlay.hidden = true;
    chat.hidden = true;
    form.hidden = true;
    gameOver.hidden = true;
  }

  reply.addEventListener("input", () => {
    send.disabled = !reply.value.trim();
  });
  reply.addEventListener("compositionstart", () => { composing = true; });
  reply.addEventListener("compositionend", () => { composing = false; });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = reply.value.trim();
    if (!active || submitted || composing || !text) {
      return;
    }
    submitted = true;
    appendMessage(text, "player");
    form.hidden = true;
    endChat(3000, 2000, generation);
  });
  document.addEventListener("keydown", (event) => {
    if (!active) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (event.key === "Tab") {
      if (form.hidden) {
        event.preventDefault();
      } else if (event.shiftKey && document.activeElement === reply) {
        event.preventDefault();
        (send.disabled ? reply : send).focus();
      } else if (!event.shiftKey && document.activeElement === send) {
        event.preventDefault();
        reply.focus();
      }
    }
  });

  return { start, reset };
}
