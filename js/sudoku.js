const $ = selector => document.querySelector(selector);
const board = $("#sudoku-board");
const icons = {
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  pause: "M9 6v12M15 6v12",
  trophy: "M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3q0 7 4 7m10-7h4q0 7-4 7m-5 3v5m-5 1h10",
  undo: "M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3",
  erase: "m3 13 10-10q1-1 2 0l6 6q1 1 0 2L11 21H9l-6-6q-1-1 0-2ZM7 9l8 8m-5 4h11",
  memo: "m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1ZM14 5l5 5M4 15l5 5",
  hint: "M9 17c0-4-4-4-4-8a7 7 0 0 1 14 0c0 4-4 4-4 8ZM10 21h4M12 17v-6",
  plus: "M5 12h14M12 5v14",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 1 7",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
}
document.querySelectorAll("[data-icon]").forEach(button =>
  button.insertAdjacentHTML("afterbegin", icon(button.dataset.icon))
);

const levels = document.querySelectorAll("[data-level]");
const dialog = $("dialog");
let game = loadGame();
let selected;
let memo = false;
let startedAt = null;
let answer;
const moves = [];

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function elapsed() {
  return game.elapsed + (startedAt === null ? 0 : performance.now() - startedAt);
}

function stopTimer() {
  game.elapsed = elapsed();
  startedAt = null;
}

function startTimer() {
  if (startedAt === null && game.phase === "playing" && !dialog.open && !document.hidden)
    startedAt = performance.now();
}

function persist() {
  saveGame({ ...game, elapsed: elapsed() });
}

function promptGame(title, message, label, action) {
  stopTimer();
  persist();
  $("#title").textContent = title;
  $("#message").replaceChildren(message);
  $("#message").scrollTop = 0;
  dialog.classList.toggle("completed", game.phase === "won" && title === "모두 풀었어요!");
  $("#cancel").hidden = !action;
  $("#accept").textContent = label;
  dialog.onsubmit = event => {
    event.preventDefault();
    dialog.close();
    if (event.submitter.value === "ok" && action) action();
    startTimer();
  };
  dialog.onclose = startTimer;
  dialog.showModal();
}

function openBoard(save = true) {
  moves.length = 0;
  memo = false;
  selected = game.values.indexOf(0);
  if (selected < 0) selected = 0;
  answer = game.level === "custom" ? null : solveSudoku(game.clues)[0];
  startedAt = null;
  startTimer();
  render(save);
}

// 저장 공간은 하나뿐이라, 다른 탭이 저장한 뒤 이 탭의 옛 상태로 덮으면 점수와 기록이 사라진다.
function syncGame() {
  const saved = loadGame();
  if (!saved) return;
  // 열려 있던 확인창은 이전 문제를 기준으로 하므로 닫는다.
  if (dialog.open) dialog.close();
  game = saved;
  // 여기서 다시 저장하면 두 탭이 서로 끝없이 갱신한다.
  openBoard(false);
}

function newGame(level, restart = false, dailyDate = "") {
  const clues = restart ? game.clues : level === "custom" ? Array(81).fill(0) : generatePuzzle(level, dailyDate);
  const dailyUsed = dailyDate && game?.stats.lastHintDate === dailyDate ? game.stats.dailyHintsUsed : 0;
  game = {
    dailyDate: restart ? game.dailyDate : dailyDate,
    stats: game?.stats ?? emptyStats(), sound: game?.sound ?? true,
    level, clues, values: clues.slice(), notes: Array(81).fill(""),
    hintsUsed: restart ? game.hintsUsed : dailyUsed,
    phase: "playing", elapsed: 0,
    // 같은 문제를 초기화해도 플레이 판수는 한 번만 센다.
    started: restart && !!game.started,
    assisted: restart ? game.assisted || game.phase !== "playing" : dailyUsed > 0,
    dark: game?.dark ?? false, records: game?.records ?? {}
  };
  openBoard();
}

const cells = indexes.map(i => {
  const cell = document.createElement("button");
  cell.onclick = () => selectCell(i);
  board.append(cell);
  return cell;
});

const keys = digits.map(n => {
  const key = document.createElement("button");
  key.textContent = n;
  key.onclick = () => enter(n);
  $("#pad").append(key);
  return key;
});

function selectCell(i) {
  selected = i;
  render();
  cells[i].focus({ preventScroll: true });
}

function render(save = true) {
  const { level, values, notes, clues, phase, dark } = game;
  const locked = phase !== "playing";
  const fixed = locked || !!clues[selected];
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").innerHTML = icon(dark ? "sun" : "moon");
  $("#theme").setAttribute("aria-pressed", dark);
  levels.forEach(button => button.setAttribute("aria-pressed", !game.dailyDate && button.dataset.level === level));
  $("#daily").setAttribute("aria-pressed", !!game.dailyDate);
  $("#daily").textContent = game.dailyDate && game.dailyDate !== dayKey() ? game.dailyDate.slice(5) + " 문제" : "오늘의 문제";
  $("#sound").textContent = game.sound ? "소리 켬" : "소리 끔";
  $("#sound").setAttribute("aria-pressed", game.sound);
  paintGarden(game.stats.points);
  $("time").textContent = formatTime(elapsed());

  $("#memo").setAttribute("aria-pressed", memo);
  $("#memo").disabled = $("#pause").disabled = $("#show-answer-btn").disabled = locked;
  $("#undo").disabled = locked || !moves.length;
  const remaining = hintLimits[level] - game.hintsUsed;
  const usedUp = answer && remaining <= 0;
  $("#hint span").textContent = usedUp ? "다 씀" : "힌트";
  $("#hint b").textContent = remaining;
  $("#hint b").hidden = !answer || usedUp;
  $("#hint").setAttribute("aria-label", !answer ? "힌트" : usedUp ? "힌트 모두 사용" : `힌트 ${remaining}회 남음`);
  // 틀린 숫자일 때만 열어 두면 힌트를 쓰지 않고도 정답 여부를 알 수 있어, 숫자가 있으면 항상 잠근다.
  $("#hint").disabled = fixed || !answer || remaining <= 0 || !!values[selected];
  $("#erase").disabled = fixed || !(values[selected] || notes[selected]);
  keys.forEach((key, i) => {
    key.disabled = fixed;
    key.classList.toggle("active", values[selected] === i + 1);
  });
  let conflict = false;
  cells.forEach((cell, i) => {
    const n = values[i];
    const invalid = n && peers[i].some(j => values[j] === n);
    if (invalid) conflict = true;
    cell.className = "cell";
    cell.classList.toggle("given", !!clues[i]);
    cell.classList.toggle("invalid", !!invalid);
    cell.classList.toggle("selected", selected === i);
    cell.classList.toggle("area", peers[selected].includes(i));
    cell.classList.toggle("match", !!n && n === values[selected]);
    cell.tabIndex = selected === i ? 0 : -1;
    cell.setAttribute("aria-label", `${1 + Math.floor(i / 9)}행 ${i % 9 + 1}열 ${n || (notes[i] ? "메모 " + notes[i] : "빈칸")}${clues[i] ? " 고정" : ""}${invalid ? " 중복" : ""}`);
    cell.textContent = n || "";
    if (!n && notes[i]) {
      cell.innerHTML = '<span class="notes">' + digits.map(d =>
        "<span>" + (notes[i].includes(String(d)) ? d : "&nbsp;") + "</span>").join("") + "</span>";
    }
  });
  const id = clues.join("");
  $("#status").classList.toggle("error", conflict);
  $("#status").textContent = conflict ? "밑줄 친 숫자가 겹칩니다." :
    phase === "revealed" ? "정답을 보고 있습니다." : phase === "won" ? "풀이 완료" :
    !answer ? "직접 입력에서는 힌트를 쓸 수 없습니다." :
    clues[selected] ? "처음부터 있던 숫자라 힌트를 쓸 수 없습니다." :
    game.stats.finished.includes(id) ? "이미 완료한 문제라 보상과 기록이 없습니다." :
    game.stats.revealed.includes(id) ? "정답을 본 문제라 보상과 기록이 없습니다." :
    values[selected] && !usedUp ? "숫자를 지우면 힌트를 쓸 수 있습니다." : "";
  if (save) persist();
}

function enter(n, hint = false) {
  if (game.phase !== "playing" || game.clues[selected]) return;
  if (hint && game.hintsUsed >= hintLimits[game.level]) return;
  const { values, notes } = game;
  const i = selected;
  const writingNote = memo && n && !hint;
  if (writingNote ? values[i] : values[i] === n && !notes[i]) return;
  beginAttempt(game);
  moves.push({ values: values.slice(), notes: notes.slice(), i });
  if (writingNote) {
    const digit = String(n);
    notes[i] = notes[i].includes(digit) ? notes[i].replace(digit, "") : notes[i] + digit;
  } else {
    values[i] = n;
    notes[i] = "";
    if (n) for (const j of peers[i]) notes[j] = notes[j].replace(String(n), "");
  }
  // 힌트로 확인한 답은 되돌리더라도 기록에서 제외한다.
  if (hint) {
    game.assisted = true;
    game.hintsUsed++;
    if (game.dailyDate) {
      game.stats.lastHintDate = game.dailyDate;
      game.stats.dailyHintsUsed = game.hintsUsed;
    }
  }
  if (!values.includes(0) && solveSudoku(values).length) {
    stopTimer();
    game.phase = "won";
    const { level, records, elapsed } = game;
    let message = "풀이 시간 " + formatTime(elapsed);
    const reward = finishGame(game);
    if (reward && !game.assisted) {
      if (records[level] == null || elapsed < records[level]) {
        records[level] = elapsed;
        message += " · 최고 기록 갱신";
      }
    } else message += " · 기록 제외";
    if (reward) {
      message += "\n정원 +" + reward.gained + " P";
      if (reward.unlocked.length) message += "\n새 업적 · " + reward.unlocked.join(", ");
    }
    promptGame("모두 풀었어요!", message, "확인");
    celebrate(dialog);
  }
  playEffect(game.sound, game.phase === "won");
  render();
}

$("#undo").onclick = () => {
  const move = moves.pop();
  game.values = move.values;
  game.notes = move.notes;
  selectCell(move.i);
};
$("#memo").onclick = () => { memo = !memo; render(); };
$("#erase").onclick = () => enter(0);
$("#hint").onclick = () => enter(answer[selected], true);
$("#theme").onclick = () => { game.dark = !game.dark; render(); };
$("#pause").onclick = () => promptGame("일시정지", "풀이 시간 " + formatTime(elapsed()), "계속하기");
$("#show-answer-btn").onclick = () => {
  // 답이 없는 문제는 확인에 몇 분씩 걸릴 수 있어 화면이 멈추지 않게 3초로 끊는다.
  const found = answer ? [answer] : solveSudoku(game.values, 1, null, 3000);
  if (!found) {
    promptGame("답을 찾지 못했습니다", "3초 안에 풀지 못했습니다. 답이 없는 문제일 수 있으니 옮겨 적은 숫자를 확인해 주세요.", "확인");
    return;
  }
  const solution = found[0];
  if (!solution || (!answer && !game.values.some(Boolean))) {
    promptGame("입력 확인", "풀 수 있는 문제인지 입력한 숫자를 확인해 주세요.", "확인");
    return;
  }
  promptGame("정답을 볼까요?", answer ? "입력한 숫자를 정답으로 바꾸고 이번 판을 종료합니다." :
    "입력한 숫자를 바탕으로 가능한 풀이 하나를 표시합니다.", "정답 보기", () => {
    if (game.level !== "custom") {
      const id = game.clues.join("");
      if (!game.stats.revealed.includes(id)) game.stats.revealed.push(id);
    }
    game.values = solution.slice();
    game.phase = "revealed";
    game.assisted = true;
    render();
  });
};

function changeGame(level, restart = false, date = "") {
  if (game.phase === "playing" && (game.values.some((n, i) => n !== game.clues[i]) || game.notes.some(Boolean))) {
    promptGame(restart ? "초기화할까요?" : "새로 시작할까요?",
      "지금 입력한 숫자와 메모가 사라집니다.", "시작", () => newGame(level, restart, date));
  } else newGame(level, restart, date);
}
levels.forEach(button => button.onclick = () => {
  if (game.dailyDate || button.dataset.level !== game.level) changeGame(button.dataset.level);
});
$("#daily").onclick = () => {
  if (game.dailyDate !== dayKey()) changeGame("medium", false, dayKey());
};
$("#sound").onclick = () => {
  game.sound = !game.sound;
  render();
  playEffect(game.sound);
};
$("#journal").onclick = $("#stats").onclick = () => {
  const s = game.stats;
  const stage = gardenStage(s.points);
  const next = stages[stage];
  const tile = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const page = document.createElement("div");
  page.className = "journal";
  page.innerHTML = `
    <section><h3>정원<span>${s.points} P</span></h3>
      <p><b>${stage}단계 · ${stages[stage - 1][1]}</b><br>${next ? `다음 단계 '${next[1]}'까지 ${next[0] - s.points} P` : "정원이 모두 자랐습니다."}</p>
      <p class="rule">초급 10 · 중급 20 · 고급 30 P<br>힌트 없이 풀면 +5 · 오늘의 문제 +15 P</p></section>
    <section><h3>기록</h3>
      <dl>${tile("플레이", s.played + "판")}${tile("완료", s.wins + "판")}${tile("완료율", s.played ? Math.round(100 * s.wins / s.played) + "%" : "—")}
        ${tile("평균 시간", s.wins ? formatTime(s.total / s.wins) : "—")}${tile("연속", streak(s) + "일")}${tile("오늘의 문제", s.daily.includes(dayKey()) ? "완료" : "미완료")}</dl>
      <h4>최고 기록</h4>
      <dl>${Array.from(levels).slice(0, 3).map(button => {
        const best = game.records[button.dataset.level];
        return tile(button.textContent, best == null ? "—" : formatTime(best));
      }).join("")}</dl></section>
    <section><h3>업적<span>${s.earned.length} / ${badges.length}</span></h3>
      <ul>${badges.map(([name, goal], i) => {
        const earned = s.earned.includes(i);
        return `<li class="${earned ? "earned" : ""}">${icon("trophy")}<div><b>${name}</b><small>${goal}</small><small>${earned ? "달성" : "미달성"}</small></div></li>`;
      }).join("")}</ul></section>`;
  promptGame("정원 일지", page, "닫기");
};
$("#recover").onclick = () => {
  const backupKey = backupBrokenSave();
  if (backupKey) promptGame("저장을 다시 시작했습니다",
    "지금 게임부터 저장합니다. 이전 데이터는 이 브라우저의 로컬 저장소에 아래 이름으로 보관했습니다.\n" + backupKey, "확인");
};
$("#new").onclick = () => changeGame(game.level);
$("#reset-btn").onclick = () => changeGame(game.level, true);

document.addEventListener("keydown", event => {
  if (dialog.open || event.altKey || event.metaKey || event.ctrlKey) return;
  if (/^[1-9]$/.test(event.key)) enter(Number(event.key));
  else if (["Backspace", "Delete"].includes(event.key)) enter(0);
  else if (event.key.startsWith("Arrow")) {
    const offset = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const next = selected + offset;
    if (cells[next] && (Math.abs(offset) === 9 || Math.floor(next / 9) === Math.floor(selected / 9)))
      selectCell(next);
  } else return;
  event.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { stopTimer(); persist(); }
  else startTimer();
});
window.addEventListener("pagehide", persist);
window.addEventListener("storage", event => {
  if (event.key === saveKey && event.newValue) syncGame();
});
// 뒤로 가기로 되살아난 화면은 그사이의 storage 이벤트를 받지 못한다.
window.addEventListener("pageshow", event => { if (event.persisted) syncGame(); });
if (game) openBoard();
else newGame("easy");
setInterval(() => {
  if (startedAt !== null) $("time").textContent = formatTime(elapsed());
}, 1000);

if (location.protocol !== "file:" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    $("#offline").textContent = "오프라인 준비 실패. 연결을 확인하고 새로고침해 주세요.";
  });
}
