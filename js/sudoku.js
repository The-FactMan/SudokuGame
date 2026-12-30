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
let checking = false;
let pinMode = false;
let pinned = 0;
let startedAt = null;
let answer;
let layout;
const cells = [];
const moves = [];

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function elapsed() {
  return game.elapsed + (startedAt === null ? 0 : performance.now() - startedAt);
}

let reportedElapsed = 0;
function recordTime() {
  if (!game.started || startedAt === null) return;
  const current = elapsed();
  // 저장 사이에 자정이 지나면 자정 전까지의 실행 시간을 전날에 남긴다.
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const delta = Math.max(0, current - reportedElapsed);
  const todayTime = Math.min(delta, now - midnight);
  if (delta > todayTime) {
    const previous = trackPlay(game, dayKey(new Date(midnight.getTime() - 1)));
    if (previous) previous.time += delta - todayTime;
  }
  const day = trackPlay(game);
  if (day) day.time += todayTime;
  reportedElapsed = current;
}

function stopTimer() {
  recordTime();
  game.elapsed = elapsed();
  startedAt = null;
}

function startTimer() {
  if (startedAt === null && game.phase === "playing" && !dialog.open && !document.hidden)
    startedAt = performance.now();
}

function updateClock() {
  const remaining = timeLimit(game) - elapsed();
  $("time").textContent = formatTime(game.mode === "timed" ?
    Math.max(0, Math.ceil(remaining / 1000) * 1000) : elapsed());
  $("time").classList.toggle("urgent", remaining <= 30000);
}

function expired() {
  if (game.phase !== "playing" || elapsed() < timeLimit(game)) return false;
  stopTimer();
  game.elapsed = timeLimit(game);
  game.phase = "lost";
  render();
  promptGame("시간 종료", "제한 시간이 끝났어요. 같은 문제에 다시 도전할까요?",
    "다시 도전", () => newGame(game.level, true), chooseMode);
  return true;
}

function persist() {
  recordTime();
  saveGame({ ...game, elapsed: elapsed() });
}

function promptGame(title, message, label, action, alternative) {
  if (expired()) return;
  stopTimer();
  persist();
  $("#title").textContent = title;
  $("#message").replaceChildren(message);
  $("#message").scrollTop = 0;
  dialog.classList.toggle("completed", game.phase === "won" && title === "모두 풀었어요!");
  $("#cancel").hidden = !action;
  $("#cancel").textContent = alternative ? "새 게임" : "취소";
  $("#accept").textContent = label;
  dialog.onsubmit = event => {
    event.preventDefault();
    dialog.close();
    if (event.submitter.value === "ok" && action) action();
    if (event.submitter.value === "cancel" && alternative) alternative();
    startTimer();
  };
  dialog.onclose = startTimer;
  dialog.showModal();
}

function openBoard(save = true) {
  reportedElapsed = game.elapsed;
  moves.length = 0;
  checking = false;
  memo = false;
  pinMode = false;
  pinned = 0;
  selected = game.values.indexOf(0);
  if (selected < 0) selected = 0;
  layout = layouts[game.values.length];
  if (cells.length !== game.values.length) {
    board.replaceChildren();
    cells.length = 0;
    board.classList.toggle("mini", layout.size === 6);
    layout.indexes.forEach(addCell);
  }
  answer = game.level === "custom" ? null : solveSudoku(game.clues)[0];
  startedAt = null;
  startTimer();
  render(save);
}

// 저장 공간은 하나뿐이라, 다른 탭이 저장한 뒤 이 탭의 옛 상태로 덮으면 점수와 기록이 사라진다.
function syncGame() {
  const saved = loadGame();
  if (!saved) return;
  // 같은 시도의 늦게 저장된 탭 때문에 시간이 줄어들지 않도록 한다.
  if (saved.attemptId === game.attemptId && saved.phase === "playing")
    saved.elapsed = Math.max(saved.elapsed, elapsed());
  // 열려 있던 확인창은 이전 문제를 기준으로 하므로 닫는다.
  if (dialog.open) dialog.close();
  game = saved;
  // 여기서 다시 저장하면 두 탭이 서로 끝없이 갱신한다.
  openBoard(false);
}

function newGame(level, restart = false, dailyDate = "", mode = "classic", challenge) {
  if (restart) mode = game.mode;
  const oldDaily = !!dailyDate && dailyDate === game?.stats.legacyDaily;
  const clues = restart ? game.clues : challenge?.clues ?? (level === "custom" ?
    Array(81).fill(0) : generatePuzzle(mode === "mini" ? "mini" : level, dailyDate, oldDaily));
  const dailyUsed = dailyDate && game?.stats.lastHintDate === dailyDate ? game.stats.dailyHintsUsed : 0;
  game = {
    historyVersion: 2, mode, duel: game?.duel, slots: game?.slots ?? [], events: [],
    opponent: restart ? game.opponent : challenge?.opponent,
    attemptId: Date.now(),
    dailyDate: restart ? game.dailyDate : dailyDate,
    preferences: game?.preferences ?? { ...preferenceDefaults },
    stats: game?.stats ?? emptyStats(), sound: game?.sound ?? true,
    level, clues, values: clues.slice(), notes: Array(clues.length).fill(""),
    hintsUsed: restart ? game.hintsUsed : dailyUsed,
    openedHints: restart ? game.openedHints : [],
    mistakes: 0, hinted: [],
    phase: "playing", elapsed: 0,
    // 같은 문제를 초기화해도 플레이 판수는 한 번만 센다.
    started: restart && !!game.started,
    reportMonth: restart ? game.reportMonth : undefined,
    assisted: restart ? game.assisted || ["won", "revealed"].includes(game.phase) : dailyUsed > 0,
    dark: game?.dark ?? false, records: game?.records ?? {}
  };
  openBoard();
}

function addCell(i) {
  const cell = document.createElement("button");
  cell.onclick = () => {
    selectCell(i);
    if (pinned && !game.values[i]) enter(pinned);
  };
  board.append(cell);
  cells.push(cell);
}

const keys = digits.map(n => {
  const key = document.createElement("button");
  key.textContent = n;
  key.onclick = () => {
    if (!pinMode) return enter(n);
    pinned = pinned === n ? 0 : n;
    render(false);
  };
  $("#pad").append(key);
  return key;
});

function selectCell(i) {
  selected = i;
  render(false);
  cells[i].focus({ preventScroll: true });
}

function isFixed(i) {
  return !!game.clues[i] || (!!answer && game.values[i] === answer[i]);
}

function discardEmptyMoves() {
  // 정답 확정으로 후보가 사라지면 이전 메모와 현재 상태가 같아질 수 있다.
  while (moves.length) {
    const previous = moves[moves.length - 1];
    if (layout.indexes.some(i => previous.values[i] !== game.values[i] || previous.notes[i] !== game.notes[i])) break;
    moves.pop();
  }
}

function render(save = true) {
  const { level, values, notes, clues, phase, dark } = game;
  const locked = phase !== "playing";
  const fixed = locked || isFixed(selected);
  const limit = mistakeLimit(game);
  const { size, indexes, digits, peers } = layout;
  const errors = checking ? invalidNotes(values, answer, notes) : [];
  const errorCount = errors.reduce((sum, note) => sum + note.length, 0);
  $("#inspect").setAttribute("aria-pressed", checking);
  $("#review").hidden = $("#review").disabled = !locked || !game.events.length;
  $("#resume").textContent = "이어하기" + (game.slots.length ? " " + game.slots.length : "");
  $("h1").textContent = game.mode === "classic" ? "스도쿠 정원" : modeNames[game.mode];
  const lastChance = !locked && game.mistakes === limit - 1;
  $("#mistakes").hidden = !limit;
  $("#mistakes").textContent = limit === Infinity ? `실수 ${game.mistakes} · 무제한` : limit ? `실수 ${game.mistakes} / ${limit}` : "";
  $("#mistakes").classList.toggle("last", lastChance);
  if (lastChance) $("#mistakes").textContent += " · 주의";
  const prefs = game.preferences;
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.classList.toggle("focused", prefs.focus);
  root.dataset.theme = dark ? "night" : prefs.theme;
  for (const key of ["font", "correct", "hinted", "selection"]) root.dataset[key] = prefs[key];
  $("#focus").textContent = prefs.focus ? "집중 해제" : "집중 모드";
  $("#focus").setAttribute("aria-pressed", prefs.focus);
  $("#theme").innerHTML = icon(dark ? "sun" : "moon");
  $("#theme").setAttribute("aria-pressed", dark);
  levels.forEach(button => button.setAttribute("aria-pressed", !game.dailyDate && !["mini", "expert", "friend"].includes(game.mode) && button.dataset.level === level));
  const levelButton = Array.from(levels).find(button => button.dataset.level === level);
  $("#level-menu").textContent = levelButton.getAttribute("aria-pressed") === "true" ? levelButton.textContent : "난이도";
  $("#daily").setAttribute("aria-pressed", !!game.dailyDate);
  $("#daily").textContent = game.dailyDate && game.dailyDate !== dayKey() ? game.dailyDate.slice(5) + " 문제" : "오늘의 문제";
  $("#sound").textContent = game.sound ? "소리 켬" : "소리 끔";
  $("#sound").setAttribute("aria-pressed", game.sound);
  paintGarden(game.stats);
  updateClock();

  $("#memo").setAttribute("aria-pressed", memo);
  $("#memo").disabled = $("#pause").disabled = $("#show-answer-btn").disabled = locked;
  discardEmptyMoves();
  $("#undo").disabled = locked || !moves.length;
  $("#auto-notes").hidden = game.mode !== "practice";
  $("#auto-notes").disabled = game.mode !== "practice" || locked || !values.includes(0);
  $("#clear-notes").disabled = locked || !notes.some(Boolean);
  $("#pin").disabled = locked;
  const counts = Array(10).fill(0);
  let solved = 0;
  for (const i of indexes) {
    if (answer && values[i] === answer[i]) {
      counts[values[i]]++;
      if (!clues[i]) solved++;
    }
  }
  const total = clues.filter(n => !n).length;
  $("#progress").hidden = !answer || phase === "revealed";
  $("#progress span").textContent = `풀이 ${solved} / ${total}`;
  $("#progress progress").max = total;
  $("#progress progress").value = solved;
  if (locked || (pinned && counts[pinned] === size)) {
    pinMode = false;
    pinned = 0;
  }
  $("#pin").setAttribute("aria-pressed", pinMode);
  $("#pin").textContent = pinned ? pinned + " 고정 중" : pinMode ? "숫자 선택" : "숫자 고정";
  const remaining = hintLimit(game) - game.hintsUsed;
  const reopen = game.openedHints.includes(selected) && !values[selected];
  const usedUp = answer && remaining <= 0;
  $("#hint span").textContent = reopen ? "다시 보기" : usedUp ? (hintLimit(game) ? "힌트 소진" : "힌트 없음") : "힌트";
  $("#hint b").textContent = remaining === Infinity ? "∞" : remaining;
  $("#hint b").hidden = !answer || usedUp || reopen;
  $("#hint").setAttribute("aria-label", !answer ? "힌트" : reopen ? "힌트 다시 보기, 횟수 차감 없음" : remaining === Infinity ? "힌트 무제한" : usedUp ? $("#hint span").textContent : `힌트 ${remaining}회 남음`);
  $("#hint").disabled = fixed || !answer || (remaining <= 0 && !reopen) || !!values[selected];
  $("#erase").disabled = fixed || !(values[selected] || notes[selected]);
  keys.forEach((key, i) => {
    const n = i + 1;
    key.hidden = n > size;
    if (key.hidden) {
      key.disabled = true;
      return;
    }
    const left = size - counts[n];
    key.setAttribute("aria-label", !answer ? String(n) : n + (left ? " " + left + "개 남음" : " 완료"));
    key.disabled = locked || (!pinMode && fixed) || !left;
    key.classList.toggle("done", !left);
    key.classList.toggle("active", (pinned || values[selected]) === n);
  });
  let conflict = false;
  cells.forEach((cell, i) => {
    const n = values[i];
    const invalid = n && (answer ? n !== answer[i] : peers[i].some(j => values[j] === n));
    const correct = answer && !clues[i] && n === answer[i] && phase !== "revealed";
    const hinted = correct && game.hinted.includes(i);
    if (invalid) conflict = true;
    cell.className = "cell";
    cell.classList.toggle("given", !!clues[i]);
    cell.classList.toggle("correct", !!correct);
    cell.classList.toggle("hinted", !!hinted);
    cell.classList.toggle("invalid", !!invalid);
    cell.classList.toggle("selected", selected === i);
    cell.classList.toggle("area", prefs.area && peers[selected].includes(i));
    cell.classList.toggle("match", prefs.same && !!n && n === (pinned || values[selected]));
    cell.tabIndex = selected === i ? 0 : -1;
    const state = clues[i] ? "출제 숫자" : hinted ? "힌트 정답" : correct ? "정답" :
      invalid ? (answer ? "오답" : "중복") : "";
    cell.setAttribute("aria-label", `${1 + Math.floor(i / size)}행 ${i % size + 1}열 ${n || (notes[i] ? "메모 " + notes[i] : "빈칸")} ${state}`);
    cell.textContent = n || "";
    if (!n && notes[i]) {
      cell.innerHTML = '<span class="notes">' + digits.map(d =>
        noteMarkup(d, notes[i], errors[i], prefs.same && (pinned || values[selected]))).join("") + "</span>";
      if (errors[i]) cell.setAttribute("aria-label", cell.getAttribute("aria-label") + " 충돌 " + errors[i]);
    }
  });
  const id = puzzleId(clues);
  $("#status").classList.toggle("error", conflict || !!errorCount);
  $("#status").textContent = phase === "lost" && game.elapsed >= timeLimit(game) ? "시간 종료 · 초기화로 다시 도전할 수 있습니다." :
    phase === "lost" ? "게임 오버 · 초기화로 다시 도전할 수 있습니다." :
    checking ? (errorCount ? `충돌 후보 ${errorCount}개 · 취소선을 확인하세요.` : "확정 숫자와 겹치는 메모가 없어요.") :
    conflict ? (answer ? "빨간 밑줄이 있는 숫자를 고쳐 주세요." : "밑줄 친 숫자가 겹칩니다.") :
    phase === "revealed" ? "정답을 보고 있습니다." : phase === "won" ? "풀이 완료" :
    pinMode ? (pinned ? `빈칸에 숫자 ${pinned} 입력 중 · 숫자 고정 해제 가능` : "고정할 숫자를 선택하세요.") :
    !answer ? "직접 입력에서는 힌트를 쓸 수 없습니다." :
    clues[selected] ? "처음부터 있던 숫자라 힌트를 쓸 수 없습니다." :
    game.stats.finished.includes(id) ? "이미 완료한 문제라 보상과 기록이 없습니다." :
    game.stats.revealed.includes(id) ? "정답을 본 문제라 보상과 기록이 없습니다." :
    fixed ? "정답이 맞아 잠긴 칸입니다." : "";
  if (save) persist();
}

function noteMarkup(d, note, errors, focus) {
  if (!note.includes(String(d))) return "<span>&nbsp;</span>";
  const active = d === focus ? "candidate" : "";
  const invalid = errors?.includes(String(d)) ? "wrong-note" : "";
  return `<span class="${active} ${invalid}">${d}</span>`;
}

function placeNumber(boardState, i, n) {
  boardState.values[i] = n;
  boardState.notes[i] = "";
  if (game.preferences.autoRemove && n && (!answer || n === answer[i])) {
    for (const j of layout.peers[i]) boardState.notes[j] = boardState.notes[j].replace(String(n), "");
  }
}

function enter(n, hint = false) {
  if (game.phase !== "playing" || isFixed(selected)) return;
  const inputTime = elapsed();
  if (inputTime >= timeLimit(game)) return expired();
  if (hint && !hintLimit(game)) return;
  const { values, notes } = game;
  const i = selected;
  const writingNote = memo && n && !hint;
  if (writingNote ? values[i] : values[i] === n && !notes[i]) return;
  beginAttempt(game);
  if (answer && n === answer[i] && !writingNote) {
    // 다른 칸을 되돌려도 확정된 숫자와 그에 따라 지운 후보는 유지한다.
    for (const move of moves) placeNumber(move, i, n);
  } else {
    moves.push({ values: values.slice(), notes: notes.slice(), i });
  }
  if (writingNote) {
    const digit = String(n);
    notes[i] = notes[i].includes(digit) ? notes[i].replace(digit, "") : notes[i] + digit;
  } else {
    if (values[i] !== n) game.events.push([i, n, hint ? "hint" : "input"]);
    placeNumber(game, i, n);
    if (answer && n && n !== answer[i]) game.mistakes++;
  }
  if (hint) game.hinted.push(i);
  if (answer && game.mistakes >= mistakeLimit(game)) {
    stopTimer();
    game.phase = "lost";
    promptGame("게임 오버", `실수 ${game.mistakes}회로 이번 판이 끝났습니다.\n같은 문제에 다시 도전할까요?`,
      "다시 도전", () => newGame(game.level, true), chooseMode);
  } else if (!values.includes(0) && solveSudoku(values).length) {
    stopTimer();
    // 마지막 숫자를 검사하는 시간은 제한 시간에 포함하지 않는다.
    game.elapsed = inputTime;
    game.phase = "won";
    const { level, mode, records, elapsed } = game;
    const recordKey = mode === "classic" ? level : mode === "timed" ? "timed-" + level : mode;
    let message = "풀이 시간 " + formatTime(elapsed);
    const previousGarden = latestGarden(game.stats.points);
    const previousLevel = playerLevel(game.stats.points);
    const reward = finishGame(game);
    let share = false;
    const unlockedGarden = latestGarden(game.stats.points);
    if (reward && !game.assisted) {
      if (records[recordKey] == null || elapsed < records[recordKey]) {
        records[recordKey] = elapsed;
        message += " · 최고 기록 갱신";
      }
    } else if (mode === "friend" && !game.assisted && !game.stats.revealed.includes(puzzleId(game.clues))) {
      const mine = Math.floor(elapsed / 1000) * 1000;
      game.duel = { mine, other: game.opponent ?? null, code: "SG1-" + game.clues.join("") + "-" + mine };
      message = duelResult(game.duel);
      share = true;
    } else message += " · 기록 제외";
    if (reward) {
      message += "\n정원 +" + (reward.gained + reward.bonus) + " P · 코인 +" + reward.coins;
      for (const task of reward.completed) message += `\n${task.name} +${task.points} P`;
      if (reward.fullBonus) message += "\n일일 미션 전체 달성 +20 P";
      if (reward.streakBonus) message += `\n${game.stats.chain}일 연속 +${reward.streakBonus} P`;
      const current = playerLevel(game.stats.points);
      if (current.level > previousLevel.level) message += `\n레벨 상승 · Lv.${current.level} ${current.title}`;
      if (reward.collected.length) message += "\n새 식물 · " + reward.collected.join(", ");
      if (unlockedGarden > previousGarden) {
        message += "\n새 정원이 열렸어요! " + gardens[unlockedGarden].name;
      }
      if (reward.unlocked.length) message += "\n새 업적 · " + reward.unlocked.join(", ");
    }
    promptGame("모두 풀었어요!", message, "확인");
    if (share) addCode($("#message"));
    if (unlockedGarden > previousGarden) {
      const scene = document.createElement("img");
      scene.className = "new-garden";
      scene.src = gardenImage(unlockedGarden, 1);
      scene.alt = gardens[unlockedGarden].name;
      $("#message").prepend(scene);
      if (game.preferences.effects && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        scene.animate([{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1)" }], 800);
    }
    if (game.preferences.effects) celebrate(dialog);
  }
  playEffect(game, game.phase === "won");
  render();
  if (game.preferences.effects && answer && !writingNote && n === answer[i]) highlightUnits(cells, completedUnits(values, answer, i));
}

$("#undo").onclick = () => {
  const move = moves.pop();
  if (game.values[move.i] !== move.values[move.i])
    game.events.push([move.i, move.values[move.i], "undo"]);
  game.values = move.values;
  game.notes = move.notes;
  selectCell(move.i);
  persist();
};
function replaceNotes(notes) {
  if (notes.every((note, i) => note === game.notes[i])) return;
  beginAttempt(game);
  moves.push({ values: game.values.slice(), notes: game.notes.slice(), i: selected });
  game.notes = notes;
  render();
}
$("#auto-notes").onclick = () => {
  if (game.mode === "practice") replaceNotes(candidateNotes(game.values, answer));
};
$("#clear-notes").onclick = () => replaceNotes(Array(game.values.length).fill(""));
$("#pin").onclick = () => {
  pinMode = !pinMode;
  pinned = 0;
  memo = false;
  render(false);
};
$("#memo").onclick = () => {
  memo = !memo;
  pinMode = false;
  pinned = 0;
  render(false);
};
$("#shortcuts").onclick = () => promptGame("단축키",
  "숫자 1~" + layout.size + " · 입력 또는 고정 숫자 선택\n방향키 · 칸 이동\nDelete / Backspace · 지우기\nM · 메모 전환\nH · 힌트\nCtrl + Z / ⌘ + Z · 되돌리기\nP · 일시정지 또는 계속하기\nEsc · 숫자 고정 해제", "닫기");
$("#erase").onclick = () => enter(0);
$("#hint").onclick = () => {
  const reopen = game.openedHints.includes(selected);
  if (!answer || (!reopen && game.hintsUsed >= hintLimit(game))) return;
  const show = () => {
    if (expired()) return;
    // 이미 횟수를 쓴 칸은 풀이 방법을 다시 열어도 차감하지 않는다.
    if (!reopen) {
      beginAttempt(game);
      game.assisted = true;
      game.hintsUsed++;
      game.openedHints.push(selected);
      if (game.dailyDate) {
        game.stats.lastHintDate = game.dailyDate;
        game.stats.dailyHintsUsed = game.hintsUsed;
      }
      render();
    }
    promptGame("풀이 도우미", explainCell(game.values, answer, selected), "이 칸 정답 보기",
      () => enter(answer[selected], true));
    $("#cancel").textContent = "직접 풀어볼게요";
  };
  if (reopen || game.mode === "practice") show();
  else promptGame("힌트를 사용할까요?", "풀이 근거를 열면 힌트 1회를 사용하고 최고 기록에서 제외됩니다. 정답은 직접 입력할 수도 있어요.", "풀이 방법 보기", show);
};
$("#focus").onclick = () => {
  game.preferences.focus = !game.preferences.focus;
  render();
  window.scrollTo(0, 0);
};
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
  promptGame("전체 정답을 볼까요?", answer ? "입력한 숫자를 정답으로 바꾸고 이번 판을 종료합니다." :
    "입력한 숫자를 바탕으로 가능한 풀이 하나를 표시합니다.", "전체 정답 보기", () => {
    if (game.level !== "custom") {
      const id = puzzleId(game.clues);
      if (!game.stats.revealed.includes(id)) game.stats.revealed.push(id);
    }
    game.values = solution.slice();
    game.notes.fill("");
    game.phase = "revealed";
    game.assisted = true;
    render();
  });
};

$("#inspect").onclick = () => {
  checking = !checking;
  render(false);
};

// 그림의 칸: 숫자는 이미 놓인 수, "!"는 근거가 되는 칸, "="는 답이 되는 칸, "x"는 들어갈 수 없는 빈칸이다.
// 후보가 여럿인 칸에서 "-" 뒤의 숫자는 지워지는 후보다.
const tips = [
  { level: "시작", name: "많이 채워진 곳부터", rows: ["4 9 2", "3 =5 7", "8 1 6"],
    rule: "빈칸이 가장 적은 행·열·구역부터 보세요.",
    example: "이 구역에는 1부터 9까지 중 5만 없어요. 그래서 빈칸은 5예요." },
  { level: "시작", name: "한 숫자씩 훑기", rows: ["!7 . . . 3 . x x x", ". . 5 . !7 . x 9 x", ". 2 . . . 8 1 =7 4"],
    rule: "숫자 하나를 정하고, 그 숫자가 이미 있는 행과 열을 지워 보세요.",
    example: "첫 행과 둘째 행에는 7이 이미 있어요. 오른쪽 구역의 7은 셋째 행에 남은 한 칸뿐이에요." },
  { level: "초급", name: "이 칸엔 이것뿐", term: "단일 후보",
    rows: [". . . . !2 . . . .", ". . . . . . . . .", ". . . . !6 . . . .", ". . . !3 . . . . .", "!1 . !4 . =5 . . !8 .",
      ". . . . . !7 . . .", ". . . . . . . . .", ". . . . !9 . . . .", ". . . . . . . . ."],
    rule: "빈칸 하나를 고르고 같은 행·열·구역에 있는 숫자를 모두 빼 보세요.",
    example: "행에 1·4·8, 열에 2·6·9, 구역에 3·7이 있어요. 남는 숫자는 5 하나예요." },
  { level: "중급", name: "이 숫자는 여기뿐", term: "숨은 단일 후보", rows: ["5 =3-14 2 6 14 9 7 8 14"],
    rule: "칸이 아니라 숫자를 기준으로, 들어갈 수 있는 자리를 세어 보세요.",
    example: "첫 빈칸에는 1·3·4가 모두 들어갈 수 있어요. 하지만 다른 두 칸에는 3이 못 들어가니 3은 여기예요." },
  { level: "고급", name: "이거 아니면 이거", term: "후보 쌍", rows: ["1 !25 3 6 !25 7 8 =4-25 9"],
    rule: "같은 행·열·구역의 두 칸에 똑같은 후보 두 개만 남았는지 찾아보세요.",
    example: "두 칸은 2 아니면 5예요. 한쪽이 2면 다른 쪽이 5라서 2와 5는 이 두 칸이 다 써요. 셋째 빈칸에서 2와 5를 지우면 4만 남아요." },
  { level: "고급", name: "한 줄에 몰린 숫자", term: "구역과 줄의 겹침",
    rows: ["!26 !268 3 1 =5-6 9 4 57-6 58", "5 1 9 7 8 4 . . .", "4 7 28 . . . 1 . ."],
    rule: "한 구역에서 어떤 숫자의 자리가 모두 한 줄에 있는지 살펴보세요.",
    example: "왼쪽 구역의 6은 첫 행의 두 칸 중 하나예요. 어느 쪽이든 첫 행의 6은 정해졌으니, 같은 행의 다른 칸에서 6을 지워요. 거꾸로 한 줄의 6이 모두 한 구역 안에 있으면, 그 구역의 다른 칸에서 6을 지워요." },
  { level: "습관", name: "막혔을 때",
    rule: "찍지 말고 위에서부터 차례로 다시 보세요. 이 게임이 내는 9×9 문제는 여기 있는 방법만으로 풀려요.",
    example: "숫자 하나를 넣을 때마다 같은 행·열·구역부터 다시 보세요. 후보가 헷갈리면 메모로 적어 두세요. 쌍을 찾기 쉬워요. 연습 모드에서는 자동 메모도 쓸 수 있어요." }
];

function tipCell(text) {
  const [, mark, shown, removed = ""] = text.match(/^([!=]?)([\dx.]+)(?:-(\d+))?$/);
  const type = { "!": "reason", "=": "answer" }[mark] ?? (shown === "x" ? "blocked" : "");
  const several = shown.length + removed.length > 1;
  const digits = [...shown + removed].sort().map(n => removed.includes(n) ? `<s>${n}</s>` : `<b>${n}</b>`).join("");
  return `<span class="${type} ${several ? "several" : ""}">${shown === "." ? "" : shown === "x" ? "×" : digits}</span>`;
}

// 메뉴에서도 원래 버튼의 활성 상태와 게임 규칙을 그대로 사용한다.
function openControlMenu(title, controls) {
  const menu = document.createElement("div");
  menu.className = "control-menu";
  for (const control of controls) {
    if (control.hidden) continue;
    const button = document.createElement("button");
    button.textContent = control.textContent;
    button.disabled = control.disabled;
    const pressed = control.getAttribute("aria-pressed");
    if (pressed !== null) button.setAttribute("aria-pressed", pressed);
    if (control.id === "pin" && pinMode) button.textContent = "숫자 고정 해제";
    if (control.id === "inspect" && checking) button.textContent = "메모 검사 끄기";
    if (control.id === "show-answer-btn") button.className = "reveal";
    button.onclick = () => {
      dialog.close();
      control.click();
    };
    menu.append(button);
  }
  promptGame(title, menu, "닫기");
}

$("#level-menu").onclick = () => openControlMenu("난이도 선택", levels);
$("#more").onclick = () => openControlMenu("더보기",
  ["guide", "inspect", "pin", "auto-notes", "clear-notes", "resume", "focus", "reset-btn", "show-answer-btn"]
    .map(id => document.getElementById(id)));

$("#guide").onclick = () => {
  const page = document.createElement("div");
  page.className = "lessons";
  page.innerHTML = `<p class="tip-key"><span class="reason">근거</span><span class="answer">답</span><span><s>2</s> 지우는 후보</span></p>` +
    tips.map(({ level, name, term, rows, rule, example }) => `<details name="guide-tip">
      <summary>${level} · ${name}${term ? `<small>${term}</small>` : ""}</summary><p>${rule}</p>
      ${rows ? `<div class="tip-board ${rows[0].split(" ").length > 3 ? "wide" : ""}" aria-hidden="true" style="--columns:${rows[0].split(" ").length};--rows:${rows.length}">${rows.join(" ").split(" ").map(tipCell).join("")}</div>` : ""}
      <p>${example}</p></details>`).join("");
  promptGame("풀이 가이드", page, "닫기");
};

function switchBoard(index) {
  if (expired()) return;
  stopTimer();
  game = resumeBoard(game, index);
  openBoard();
}

$("#resume").onclick = () => {
  const list = document.createElement("div");
  list.className = "saved";
  if (!game.slots.length) list.textContent = "보관한 판이 없어요. 숫자나 메모를 입력한 뒤 다른 게임을 시작하면 여기에 남아요.";
  game.slots.forEach((board, index) => {
    const button = document.createElement("button");
    button.className = "action";
    const level = Array.from(levels).find(item => item.dataset.level === board.level).textContent;
    const name = board.dailyDate ? board.dailyDate + " 오늘의 문제" :
      ["expert", "friend", "mini"].includes(board.mode) ? modeNames[board.mode] : modeNames[board.mode] + " · " + level;
    const solution = board.level === "custom" ? null : solveSudoku(board.clues)[0];
    const filled = board.values.filter((n, i) => n && !board.clues[i] && (!solution || n === solution[i])).length;
    const total = board.clues.filter(n => !n).length;
    const progress = solution && total ? Math.round(100 * filled / total) + "%" : filled + "칸 입력";
    button.innerHTML = `<b>${name}</b><small>${progress} · ${formatTime(board.elapsed)}</small>`;
    button.onclick = () => {
      dialog.close();
      switchBoard(index);
    };
    list.append(button);
  });
  promptGame("이어하기", list, "닫기");
};

$("#review").onclick = () => {
  const page = document.createElement("div");
  page.className = "replay";
  page.innerHTML = `<div class="replay-grid"></div><p aria-live="polite"></p>
    <input type="range" min="1" value="1" aria-label="입력 순서">
    <div class="steps"><button>이전</button><button>다음 실수</button><button>다음</button></div>`;
  const grid = page.querySelector(".replay-grid");
  grid.style.gridTemplateColumns = `repeat(${layout.size}, 1fr)`;
  const slider = page.querySelector("input");
  const blockHeight = layout.size / 3;
  const [back, mistake, next] = page.querySelectorAll("button");
  const { events, clues } = game;
  slider.max = events.length;
  const wrong = ([i, n, type]) => type === "input" && answer && n && n !== answer[i];
  function draw(step) {
    slider.value = step;
    const values = (game.reviewStart ?? clues).slice();
    for (let j = 0; j < step; j++) values[events[j][0]] = events[j][1];
    const event = events[step - 1];
    const [i, n, type] = event;
    const label = type === "undo" ? "되돌리기" : type === "hint" ? "힌트" : wrong(event) ? "실수" : n ? "입력" : "지우기";
    page.querySelector("p").textContent = `${step}/${events.length} · ${Math.floor(i / layout.size) + 1}행 ${i % layout.size + 1}열 · ${label} ${n || ""}`;
    grid.replaceChildren(...values.map((value, index) => {
      const cell = document.createElement("span");
      cell.textContent = value || "";
      if ((index + 1) % 3 === 0 && (index + 1) % layout.size !== 0)
        cell.style.borderRight = "2px solid var(--ink)";
      if (index < values.length - layout.size && (Math.floor(index / layout.size) + 1) % blockHeight === 0)
        cell.style.borderBottom = "2px solid var(--ink)";
      cell.classList.toggle("current", i === index);
      cell.classList.toggle("given", !!clues[index]);
      cell.classList.toggle("wrong", !!(answer && value && value !== answer[index]));
      return cell;
    }));
    back.disabled = step === 1;
    next.disabled = step === events.length;
    const target = events.findIndex((entry, index) => index >= step && wrong(entry));
    mistake.disabled = target < 0;
    mistake.onclick = () => draw(target + 1);
  }
  slider.oninput = () => draw(slider.valueAsNumber);
  back.onclick = () => draw(slider.valueAsNumber - 1);
  next.onclick = () => draw(slider.valueAsNumber + 1);
  draw(1);
  promptGame("풀이 복기", page, "닫기");
};

function changeGame(level, restart = false, date = "", mode = "classic", challenge) {
  if (expired()) return;
  const start = () => newGame(level, restart, date, mode, challenge);
  const daily = date ? game.slots.findIndex(board => board.dailyDate === date) : -1;
  if (daily >= 0) return switchBoard(daily);
  if (!hasProgress(game)) return start();
  if (restart) {
    promptGame("초기화할까요?", "숫자, 메모, 실수와 복기 기록이 초기화됩니다. 사용한 힌트는 유지됩니다.", "초기화", start);
  } else if (game.slots.length === 4) {
    promptGame("5판이 모두 차 있어요", "현재 풀이를 지우고 새 판으로 교체할까요? 다른 4판은 유지됩니다.", "현재 판 교체", start);
  } else {
    stopTimer();
    game.slots.unshift(snapshotBoard(game));
    start();
  }
}
levels.forEach(button => button.onclick = () => {
  const mode = ["timed", "practice"].includes(game.mode) && button.dataset.level !== "custom" ? game.mode : "classic";
  if (game.mode !== mode || game.dailyDate || button.dataset.level !== game.level)
    changeGame(button.dataset.level, false, "", mode);
});
$("#daily").onclick = () => {
  if (game.dailyDate !== dayKey()) changeGame("medium", false, dayKey());
};
$("#sound").onclick = () => {
  game.sound = !game.sound;
  render();
  playEffect(game);
};
function setupPreferences(page) {
  const panel = page.querySelector(".preferences");
  const choices = (key, title, labels) => `<label>${title}<select name="${key}">
    ${preferenceOptions[key].map((value, i) => `<option value="${value}">${labels[i]}</option>`).join("")}
    </select></label>`;
  const toggle = (key, title) => `<label>${title}<input type="checkbox" name="${key}"></label>`;
  panel.innerHTML = `
    <div class="pref-tabs" role="group" aria-label="설정 항목">
      <button>화면</button><button>게임</button><button>소리</button><button>데이터</button>
    </div>
    <div class="pref-group">
      <div class="themes" role="group" aria-label="테마">
        ${["paper", "cherry", "forest", "night"].map((theme, i) =>
          `<button data-book="${theme}">${["수채화", "벚꽃", "숲속", "야간"][i]}</button>`).join("")}
      </div>
      ${choices("font", "숫자 스타일", ["손글씨", "기본체", "굵은 글씨"])}
      ${choices("correct", "직접 맞춘 숫자", ["파랑", "보라", "청록"])}
      ${choices("hinted", "힌트 숫자", ["초록", "주황", "분홍"])}
      ${choices("selection", "선택한 칸", ["노랑", "민트", "하늘색"])}
    </div>
    <div class="pref-group">
      ${toggle("focus", "집중 모드")}
      ${toggle("same", "같은 숫자와 후보 강조")}
      ${toggle("area", "같은 행·열·구역 강조")}
      ${toggle("autoRemove", "숫자 확정 시 주변 메모에서 자동 제거")}
      ${toggle("effects", "구역·게임 완료 애니메이션")}
    </div>
    <div class="pref-group">
      ${toggle("sound", "전체 효과음")}
      <label>음량 <input type="range" min="0" max="100" name="volume"><output></output></label>
      ${toggle("inputSound", "입력음")}
      ${toggle("winSound", "완료음")}
      <button class="action" id="listen">완료음 듣기</button>
    </div>
    <button id="defaults">화면·게임·소리 기본값 복원</button>`;
  const tabs = panel.querySelectorAll(".pref-tabs button");
  const groups = [...panel.querySelectorAll(".pref-group"), page.querySelector(".backups")];
  function selectTab(index) {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", i === index));
    groups.forEach((group, i) => group.hidden = i !== index);
    panel.querySelector("#defaults").hidden = index === 3;
  }
  tabs.forEach((tab, i) => tab.onclick = () => selectTab(i));
  selectTab(0);
  const themes = panel.querySelectorAll("[data-book]");
  const fields = panel.querySelectorAll("[name]");
  const listen = panel.querySelector("#listen");
  function sync() {
    for (const button of themes)
      button.setAttribute("aria-pressed", button.dataset.book === (game.dark ? "night" : game.preferences.theme));
    for (const field of fields) {
      const value = field.name === "sound" ? game.sound : game.preferences[field.name];
      if (field.type === "checkbox") field.checked = value;
      else field.value = value;
    }
    panel.querySelector("output").textContent = game.preferences.volume + "%";
    listen.disabled = !game.sound || !game.preferences.winSound || !game.preferences.volume || !window.AudioContext;
  }
  for (const button of themes) button.onclick = () => {
    game.dark = button.dataset.book === "night";
    if (!game.dark) game.preferences.theme = button.dataset.book;
    sync();
    render();
  };
  for (const field of fields) field.onchange = () => {
    if (field.name === "sound") game.sound = field.checked;
    else game.preferences[field.name] = field.type === "checkbox" ? field.checked :
      field.type === "range" ? field.valueAsNumber : field.value;
    sync();
    render();
    if (["inputSound", "volume", "sound"].includes(field.name)) playEffect(game);
  };
  panel.querySelector("[name=volume]").oninput = event => {
    panel.querySelector("output").textContent = event.target.value + "%";
  };
  listen.onclick = () => playEffect(game, true);
  panel.querySelector("#defaults").onclick = () => {
    game.preferences = { ...preferenceDefaults };
    game.dark = false;
    game.sound = true;
    sync();
    render();
  };
  sync();
}

$("#settings").onclick = $("#journal").onclick = $("#stats").onclick = event => {
  recordTime();
  const s = game.stats;
  const tile = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const page = document.createElement("div");
  page.className = "journal";
  page.innerHTML = `
    <div class="journal-tabs" role="group" aria-label="정원 일지 메뉴">
      ${["정원", "도감", "달력", "통계", "업적", "설정", "미션", "월간"].map(name => "<button>" + name + "</button>").join("")}
    </div>
    <section></section><section></section><section></section>
    <section><h3>기록</h3>
      <dl>${tile("플레이", s.played + "판")}${tile("완료", s.wins + "판")}${tile("완료율", s.played ? Math.round(100 * s.wins / s.played) + "%" : "—")}
        ${tile("평균 시간", s.wins ? formatTime(s.total / s.wins) : "—")}${tile("연속", streak(s) + "일")}${tile("오늘의 문제", s.daily.includes(dayKey()) ? "완료" : "미완료")}</dl>
      <h4>최고 기록</h4>
      <dl>${Array.from(levels).slice(0, 3).map(button => {
        const best = game.records[button.dataset.level];
        return tile(button.textContent, best == null ? "—" : formatTime(best));
      }).join("")}</dl>
      <h4>모드별 최고 기록</h4>
      <dl>${Object.entries({ expert: "전문가", mini: "미니", "timed-easy": "시간 초급", "timed-medium": "시간 중급", "timed-hard": "시간 고급" })
        .map(([key, label]) => tile(label, game.records[key] == null ? "—" : formatTime(game.records[key]))).join("")}</dl>
      <h4>최근 친구 대결</h4>${game.duel ? duelResult(game.duel) : "아직 기록이 없어요."}</section>
    <section><h3>업적<span>${s.earned.length} / ${badges.length}</span></h3>
      <ul>${badges.map(([name, goal], i) => {
        const earned = s.earned.includes(i);
        return `<li class="${earned ? "earned" : ""}">${icon("trophy")}<div><b>${name}</b><small>${goal}</small><small>${earned ? "달성" : "미달성"}</small></div></li>`;
      }).join("")}</ul></section>
    <section class="settings">
      <div class="preferences"></div>
      <div class="backups" hidden>
      <h3>데이터 관리</h3>
      <div><button id="export-game">파일로 백업</button><button id="import-game">백업 불러오기</button></div>
      <input type="file" accept=".json,application/json" hidden>
      <button id="previous-game" hidden>복원 직전 기록 불러오기</button>
      <p class="rule" role="status">현재 판과 보관한 판, 정원, 도감, 출석, 미션과 월간 기록, 설정을 함께 저장합니다.</p>
      </div>
    </section><section class="missions"></section><section class="report"></section>`;
  const panels = page.querySelectorAll("section");
  const tabs = page.querySelectorAll(".journal-tabs button");
  function switchTab(index) {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", i === index));
    panels.forEach((panel, i) => panel.hidden = i !== index);
    if (index === 0) renderGardens(panels[0], s, persist, () => {
      dialog.close();
      promptGame("정원 꾸미기", openWorkshop(s, persist), "닫기");
    });
    if (index === 1) renderPlants(panels[1], s);
    if (index === 2) renderCalendar(panels[2], s);
    if (index === 6) renderMissions(panels[6], s);
    if (index === 7) renderReport(panels[7], s);
    $("#message").scrollTop = 0;
  }
  tabs.forEach((tab, i) => tab.onclick = () => switchTab(i));
  setupPreferences(page);
  switchTab(event.currentTarget.id === "settings" ? 5 : event.currentTarget.id === "stats" ? 3 : 0);
  promptGame("정원 일지", page, "닫기");
  const status = $(".backups p");
  const input = $(".backups input");
  $("#export-game").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([backupFile(game)], { type: "application/json" }));
    link.download = "sudoku-garden-" + dayKey() + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    status.textContent = "브라우저 다운로드 목록에서 백업 파일을 확인해 주세요.";
  };
  function preview(text) {
    let incoming;
    try {
      incoming = readBackup(text);
    } catch {
      status.textContent = "파일이 손상되었거나 지원하지 않는 백업입니다. 현재 기록은 유지됩니다.";
      return;
    }
    const compare = document.createElement("div");
    compare.className = "comparison";
    const summary = data => {
      const name = data.dailyDate ? "오늘의 문제" :
        Array.from(levels).find(button => button.dataset.level === data.level).textContent;
      const filled = data.values.filter((n, i) => n && !data.clues[i]).length;
      return [data.mode === "classic" ? name : modeNames[data.mode] + " " + name, filled + "칸", formatTime(data.elapsed), data.stats.points + " P", data.stats.wins + "판",
        (data.stats.plants.filter(Boolean).length + data.stats.missionPlants.length) + "종", data.stats.attendance.length + "일",
        data.stats.earned.length + "개", data.hintsUsed + "회", data.mistakes + "회", data.slots.length + "판"];
    };
    const before = summary(game);
    const after = summary(incoming);
    const fields = ["문제", "입력", "시간", "정원", "완료", "식물", "출석", "업적", "힌트 사용", "실수", "보관 중"];
    compare.innerHTML = `<table><thead><tr><th>항목</th><th>현재</th><th>복원 후</th></tr></thead>
      <tbody>${fields.map((field, i) => `<tr><th>${field}</th><td>${before[i]}</td><td>${after[i]}</td></tr>`).join("")}</tbody></table>
      <p>보관한 판을 포함해 현재 기록과 설정을 백업으로 교체합니다. 정원 일지에 복원 직전 기록 한 개가 남습니다.</p>`;
    promptGame("복원 미리보기", compare, "복원하기", () => {
      try {
        restoreBackup(game, incoming);
      } catch (error) {
        promptGame("복원하지 못했습니다", error.name === "QuotaExceededError" ?
          "공간이 부족해 현재 기록을 유지했습니다. 저장 공간을 확인해 주세요." :
          "현재 기록을 유지했습니다. 브라우저 저장 권한과 저장 오류를 확인해 주세요.", "확인");
        return;
      }
      game = incoming;
      openBoard(false);
      promptGame("복원 완료", "문제와 정원 기록, 설정을 불러왔습니다.", "확인");
    });
  }
  $("#import-game").onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    if (file.size > 10 * 1024 * 1024) {
      status.textContent = "10MB 이하의 백업 파일을 선택해 주세요.";
      return;
    }
    status.textContent = "백업을 확인하고 있습니다.";
    try {
      const text = await file.text();
      if (page.isConnected && dialog.open) preview(text);
    } catch {
      status.textContent = "파일을 읽지 못했습니다. 다른 파일을 선택해 주세요.";
    }
  };
  try {
    const previous = localStorage.getItem(previousSaveKey);
    $("#previous-game").hidden = !previous;
    $("#previous-game").onclick = () => preview(previous);
  } catch {
    status.textContent = "브라우저 저장 권한이 없어 복원 직전 기록을 확인하지 못했습니다.";
  }
};
$("#recover").onclick = () => {
  const backupKey = backupBrokenSave();
  if (backupKey) promptGame("저장을 다시 시작했습니다",
    "지금 게임부터 저장합니다. 이전 데이터는 이 브라우저의 로컬 저장소에 아래 이름으로 보관했습니다.\n" + backupKey, "확인");
};
function duelResult({ mine, other }) {
  if (other === null) return "내 기록 " + formatTime(mine) + " · 친구에게 코드를 보내세요.";
  const result = mine === other ? "무승부" : mine < other ? "승리" : "패배";
  return `${result} · 나 ${formatTime(mine)} / 친구 ${formatTime(other)}`;
}

function addCode(container) {
  const field = document.createElement("textarea");
  field.readOnly = true;
  field.value = game.duel.code;
  field.setAttribute("aria-label", "내 대결 코드");
  const copy = document.createElement("button");
  copy.className = "action";
  copy.textContent = "내 대결 코드 복사";
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      copy.textContent = "복사했어요";
    } catch {
      field.select();
      copy.textContent = "선택된 코드를 직접 복사해 주세요";
    }
  };
  container.append(field, copy);
}

function friendMenu() {
  const page = document.createElement("div");
  page.className = "challenge";
  page.innerHTML = `중급 · 힌트 없이 · 실수 3회에 종료
    <button class="action">먼저 풀고 코드 만들기</button>
    <label>친구 코드<textarea maxlength="120" placeholder="SG1-으로 시작하는 코드"></textarea></label>
    <button class="action">친구 문제 시작</button><div role="alert"></div>`;
  const [create, join] = page.querySelectorAll("button");
  create.onclick = () => {
    dialog.close();
    changeGame("medium", false, "", "friend");
  };
  join.onclick = () => {
    const challenge = parseChallenge(page.querySelector("textarea").value);
    const error = page.querySelector("[role=alert]");
    if (!challenge) {
      error.textContent = "유효한 중급 대결 코드인지 확인해 주세요.";
      return;
    }
    if (game.stats.revealed.includes(puzzleId(challenge.clues))) {
      error.textContent = "이미 정답을 본 문제예요. 다른 코드를 입력해 주세요.";
      return;
    }
    dialog.close();
    changeGame("medium", false, "", "friend", challenge);
  };
  if (game.duel) {
    page.append("최근 대결 · " + duelResult(game.duel));
    addCode(page);
  }
  promptGame("친구 대결", page, "닫기");
}

function chooseMode() {
  const menu = $("#mode-menu").content.firstElementChild.cloneNode(true);
  for (const button of menu.querySelectorAll("button")) {
    const mode = button.dataset.mode;
    button.onclick = () => {
      dialog.close();
      if (mode === "friend") return friendMenu();
      if (mode === "mini" || mode === "expert")
        return changeGame(mode === "mini" ? "easy" : "hard", false, "", mode);
      const list = document.createElement("div");
      list.className = "difficulty";
      for (const level of Array.from(levels).slice(0, 3)) {
        const item = document.createElement("button");
        const key = level.dataset.level;
        item.className = "action";
        item.textContent = level.textContent + (mode === "timed" ? " · " + minutes[key] + "분" : "");
        item.onclick = () => {
          dialog.close();
          changeGame(key, false, "", mode);
        };
        list.append(item);
      }
      promptGame(modeNames[mode] + " 난이도", list, "닫기");
    };
  }
  promptGame("새 게임", menu, "닫기");
}
$("#new").onclick = chooseMode;
$("#reset-btn").onclick = () => changeGame(game.level, true);

document.addEventListener("keydown", event => {
  if (event.altKey || event.shiftKey || event.isComposing) return;
  if (dialog.open) {
    if (event.code === "KeyP" && !event.repeat && !event.ctrlKey && !event.metaKey &&
        $("#title").textContent === "일시정지") dialog.close();
    return;
  }
  if (event.metaKey || event.ctrlKey) {
    if (event.code !== "KeyZ") return;
    $("#undo").click();
  } else if (["KeyM", "KeyH", "KeyP"].includes(event.code)) {
    if (!event.repeat) $({ KeyM: "#memo", KeyH: "#hint", KeyP: "#pause" }[event.code]).click();
  } else if (event.key === "Escape" && pinMode) $("#pin").click();
  else if (/^[1-9]$/.test(event.key)) {
    if (!event.repeat) keys[Number(event.key) - 1].click();
  }
  else if (["Backspace", "Delete"].includes(event.key)) enter(0);
  else if (event.key.startsWith("Arrow")) {
    const { size } = layout;
    const offset = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const next = selected + offset;
    if (cells[next] && (Math.abs(offset) === size || Math.floor(next / size) === Math.floor(selected / size)))
      selectCell(next);
  } else return;
  event.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { stopTimer(); persist(); }
  else startTimer();
});
window.addEventListener("pagehide", () => { stopTimer(); persist(); });
window.addEventListener("storage", event => {
  if (event.key === saveKey && event.newValue) syncGame();
});
// 뒤로 가기로 되살아난 화면은 그사이의 storage 이벤트를 받지 못한다.
window.addEventListener("pageshow", event => { if (event.persisted) syncGame(); });
// 새 탭은 지난 저장 시간을 덮어쓰지 않고, 실행 중인 탭에서 현재 시간을 받는다.
const clockChannel = "BroadcastChannel" in window ? new BroadcastChannel("sudoku-clock") : null;
if (clockChannel) clockChannel.onmessage = ({ data }) => {
  if (data.id !== game.attemptId || game.phase !== "playing") return;
  if (data.request) clockChannel.postMessage({ id: data.id, elapsed: elapsed() });
  else if (data.elapsed > elapsed()) {
    game.elapsed = data.elapsed;
    reportedElapsed = data.elapsed;
    if (startedAt !== null) startedAt = performance.now();
    updateClock();
  }
};
if (game) {
  openBoard(false);
  clockChannel?.postMessage({ id: game.attemptId, request: true });
}
else newGame("easy");
let displayedDay = dayKey();
setInterval(() => {
  const today = dayKey();
  if (today !== displayedDay) {
    displayedDay = today;
    const panel = $(".missions:not([hidden])");
    if (dialog.open && panel) renderMissions(panel, game.stats);
    if (startedAt !== null) recordTime();
  }
  if (startedAt !== null && !expired()) updateClock();
}, 250);

if (location.protocol !== "file:" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    $("#offline").textContent = "오프라인 준비 실패. 연결을 확인하고 새로고침해 주세요.";
  });
}
