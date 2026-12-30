const saveKey = "sudoku.v1";
const hintLimits = { easy: 5, medium: 3, hard: 1, custom: 0 };
const mistakeLimits = { easy: 5, medium: 3, hard: 2, custom: 0 };
const modeNames = { classic: "클래식", practice: "연습", expert: "전문가", timed: "타임어택", mini: "미니 6×6", friend: "친구 대결" };
const minutes = { easy: 5, medium: 10, hard: 15 };

function hintLimit({ mode, level }) {
  if (mode === "practice") return Infinity;
  return ["expert", "friend"].includes(mode) ? 0 : hintLimits[level];
}

function mistakeLimit({ mode, level }) {
  return mode === "practice" ? Infinity : mistakeLimits[level];
}

function timeLimit(game) {
  return game.mode === "timed" ? minutes[game.level] * 60000 : Infinity;
}

function parseChallenge(code) {
  const match = /^SG1-([0-9]{81})-([0-9]{1,12})$/.exec(code.trim());
  if (!match) return null;
  const clues = [...match[1]].map(Number);
  if (!clues.includes(0) || solveSudoku(clues, 2, null, 500)?.length !== 1 || ratePuzzle(clues) !== "medium") return null;
  return { clues, opponent: Number(match[2]) };
}

let storageBlocked = false;

function showWarning(text, recoverable = false) {
  document.querySelector("#warning span").textContent = text;
  document.querySelector("#warning").hidden = !text;
  document.querySelector("#recover").hidden = !recoverable;
}

function validStats(stats) {
  return stats && ["played", "wins", "total", "points", "chain"].every(key =>
    Number.isFinite(stats[key]) && stats[key] >= 0) &&
    typeof stats.last === "string" &&
    ["finished", "revealed", "daily"].every(key => Array.isArray(stats[key]) &&
      stats[key].every(id => typeof id === "string")) &&
    Array.isArray(stats.earned) && stats.earned.every(i => Number.isInteger(i) && badges[i]);
}

function validDay(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

// 판을 바꿀 때 정원과 최고 기록, 설정은 항상 가장 최근 값을 사용한다.
function snapshotBoard(data) {
  const { stats, records, dark, sound, preferences, duel, slots, ...board } = data;
  return board;
}

function withProfile(data, board) {
  const { stats, records, dark, sound, preferences, duel } = data;
  return { ...board, stats, records, dark, sound, preferences, duel };
}

function hasProgress(data) {
  return data.phase === "playing" && (data.started || data.mistakes || data.hintsUsed ||
    data.values.some((n, i) => n !== data.clues[i]) || data.notes.some(Boolean));
}

function resumeBoard(data, index) {
  const slots = data.slots.slice();
  const [next] = slots.splice(index, 1);
  if (hasProgress(data)) slots.unshift(snapshotBoard(data));
  return { ...withProfile(data, next), slots };
}

const preferenceDefaults = {
  theme: "paper", font: "hand", correct: "blue", hinted: "green", selection: "yellow",
  focus: false, same: true, area: true, autoRemove: true, effects: true,
  volume: 80, inputSound: true, winSound: true
};
const preferenceOptions = {
  theme: ["paper", "cherry", "forest"], font: ["hand", "plain", "bold"],
  correct: ["blue", "purple", "teal"], hinted: ["green", "orange", "pink"],
  selection: ["yellow", "mint", "sky"]
};

function validateSave(data) {
  if (data.mode === undefined) data.mode = "classic";
  const mini = data.mode === "mini";
  const size = mini ? 6 : 9;
  const validTime = n => Number.isSafeInteger(n) && n >= 0 && n < 1e12;
  if (typeof data.mode !== "string" || !Object.hasOwn(modeNames, data.mode) ||
      (data.mode !== "classic" && (data.dailyDate || data.level === "custom")) ||
      (mini && data.level !== "easy") || (data.mode === "expert" && data.level !== "hard") ||
      (data.mode === "friend" && data.level !== "medium") ||
      (data.opponent != null && (data.mode !== "friend" || !validTime(data.opponent))) ||
      (data.duel !== undefined && (!data.duel || !validTime(data.duel.mine) ||
        (data.duel.other !== null && !validTime(data.duel.other)) ||
        typeof data.duel.code !== "string" || !/^SG1-\d{81}-\d{1,12}$/.test(data.duel.code))))
    throw new Error("게임 모드 오류");
  const gridValid = list => Array.isArray(list) && list.length === size * size &&
    list.every(n => Number.isInteger(n) && n >= 0 && n <= size);
  if (!["easy", "medium", "hard", "custom"].includes(data.level) ||
      !gridValid(data.clues) || !gridValid(data.values) ||
      data.clues.some((n, i) => n && n !== data.values[i]) ||
      !Array.isArray(data.notes) || data.notes.length !== size * size ||
      !data.notes.every(note => typeof note === "string" && (mini ? /^[1-6]{0,6}$/ : /^[1-9]{0,9}$/).test(note)) ||
      !Number.isFinite(data.elapsed) || data.elapsed < 0 ||
      !["playing", "won", "revealed", "lost"].includes(data.phase) ||
      typeof data.assisted !== "boolean" || typeof data.dark !== "boolean" ||
      !data.records || typeof data.records !== "object" || Array.isArray(data.records) ||
      !Object.values(data.records).every(n => Number.isFinite(n) && n >= 0)) {
    throw new Error("저장 형식 오류");
  }
  // 예전 정답 보기에는 가려진 메모가 남아 있을 수 있다.
  if (data.phase === "revealed" && data.historyVersion === undefined) data.notes.fill("");
  if (data.stats === undefined) {
    data.stats = emptyStats();
    if (data.phase !== "playing") data.stats.revealed.push(data.clues.join(""));
  }
  const stats = data.stats;
  if (!validStats(stats)) throw new Error("통계 형식 오류");
  if (data.historyVersion === undefined) {
    // 업데이트 당일 이미 풀기 시작한 일일 문제는 기존 출제 순서를 유지한다.
    stats.legacyDaily = data.dailyDate || stats.lastPlayDate || "";
    for (const key of ["finished", "revealed"]) {
      stats[key] = stats[key].map(id => {
        if (!/^\d{81}$/.test(id)) throw new Error("이전 문제 기록 오류");
        return puzzleId([...id]);
      });
    }
    data.historyVersion = 2;
  }
  if (data.historyVersion !== 2 ||
      !["finished", "revealed"].every(key => stats[key].every(id => /^(~[0-9a-z]{1,53}|m[0-9a-z]{1,24})$/.test(id))) ||
      !stats.daily.every(validDay) ||
      ![stats.last, stats.legacyDaily, stats.lastPlayDate, stats.lastHintDate, data.dailyDate]
        .every(value => value === undefined || value === "" || validDay(value)) ||
      !["played", "wins", "chain", "points"].every(key => Number.isSafeInteger(stats[key])) ||
      stats.wins !== stats.finished.length || stats.wins > stats.played ||
      (data.dailyDate && data.level !== "medium")) throw new Error("기록 형식 오류");
  if (stats.attendance === undefined && stats.plants === undefined && stats.garden === undefined) {
    // 이전 판에서 날짜를 확인할 수 있는 기록은 오늘의 문제와 마지막 연속 완료 구간뿐이다.
    const days = new Set(stats.daily);
    if (stats.chain > stats.wins || (stats.chain && !stats.last)) throw new Error("연속 기록 오류");
    for (let i = 0; i < stats.chain; i++) {
      days.add(new Date(Date.parse(stats.last) - i * 86400000).toISOString().slice(0, 10));
    }
    stats.attendance = [...days].sort();
    stats.plants = Array(plants.length).fill(null);
    collectLegendary(stats, "이전 기록");
    stats.garden = null;
  }
  const attendance = new Set(Array.isArray(stats.attendance) ? stats.attendance : []);
  if (!Array.isArray(stats.attendance) || !stats.attendance.every(validDay) ||
      stats.attendance.length > stats.wins || attendance.size !== stats.attendance.length ||
      !stats.daily.every(date => attendance.has(date)) ||
      !Array.isArray(stats.plants) || stats.plants.length !== plants.length ||
      !stats.plants.every((date, i) => date === null || attendance.has(date) ||
        (date === "이전 기록" && i >= plantGroups[3].start)) ||
      (stats.garden !== null && (!Number.isInteger(stats.garden) || stats.garden < 0 ||
        stats.garden > latestGarden(stats.points)))) throw new Error("정원 기록 오류");
  // 과거 합계에서 일별 내역을 추측하지 않는다.
  if (stats.days === undefined && stats.missionPlants === undefined && stats.missionCount === undefined) {
    stats.days = {};
    stats.missionPlants = [];
    stats.missionCount = 0;
  }
  if (!stats.days || typeof stats.days !== "object" || Array.isArray(stats.days) ||
      !Number.isSafeInteger(stats.missionCount) || stats.missionCount < 0 ||
      !Array.isArray(stats.missionPlants) ||
      stats.missionPlants.length !== Math.min(missionFlowers.length, Math.floor(stats.missionCount / 3)) ||
      !stats.missionPlants.every(date => attendance.has(date)) ||
      (data.reportMonth !== undefined && (typeof data.reportMonth !== "string" || !validDay(data.reportMonth + "-01"))))
    throw new Error("미션 기록 오류");
  for (const [date, day] of Object.entries(stats.days)) {
    if (!validDay(date) || !day || !Object.keys(emptyDay()).every(key =>
      day[key] >= 0 && (["time", "solvedTime"].includes(key) ? Number.isFinite(day[key]) : Number.isSafeInteger(day[key]))) ||
      day.wins !== day.easy + day.medium + day.hard || Math.max(day.clean, day.solo, day.quick) > day.wins ||
      (day.wins && !attendance.has(date))) throw new Error("월간 기록 오류");
  }
  if (stats.coins === undefined && stats.owned === undefined && stats.layouts === undefined) {
    stats.coins = 0;
    stats.owned = [];
    stats.layouts = gardens.map(() => []);
  }
  if (!Number.isSafeInteger(stats.coins) || stats.coins < 0 ||
      !Array.isArray(stats.owned) || !stats.owned.every(i => Number.isInteger(i) && decorations[i]) ||
      new Set(stats.owned).size !== stats.owned.length ||
      !Array.isArray(stats.layouts) || stats.layouts.length !== gardens.length ||
      !stats.layouts.every((items, i) => Array.isArray(items) && (!items.length || i <= latestGarden(stats.points)) &&
        items.every(item => item && ownsItem(stats, item.id) &&
          [item.x, item.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) &&
        new Set(items.map(item => item.id)).size === items.length))
    throw new Error("코인 또는 정원 배치 오류");
  // 이전 버전은 횟수 없이 사용 여부만 남겼으므로 최소 1회로 환산한다.
  data.stats.dailyHintsUsed ??= data.stats.lastHintDate ? 1 : 0;
  data.hintsUsed ??= data.assisted && data.level !== "custom" &&
    data.phase !== "revealed" && !stats.revealed.includes(puzzleId(data.clues)) ? 1 : 0;
  if (!Number.isInteger(data.hintsUsed) || data.hintsUsed < 0 ||
      data.hintsUsed > hintLimit(data) ||
      !Number.isInteger(data.stats.dailyHintsUsed) || data.stats.dailyHintsUsed < 0 ||
      data.stats.dailyHintsUsed > hintLimits.medium) throw new Error("힌트 횟수 오류");
  data.mistakes ??= 0;
  data.hinted ??= [];
  // 이전 저장판에는 어느 칸의 힌트를 열었는지 남아 있지 않다.
  data.openedHints ??= [];
  const limit = mistakeLimit(data);
  // 종료 직전에 탭을 닫으면 마지막 시계 갱신보다 저장이 먼저 일어날 수 있다.
  const timedOut = data.elapsed >= timeLimit(data);
  if (timedOut && data.phase === "playing") data.phase = "lost";
  if (!Number.isInteger(data.mistakes) || data.mistakes < 0 || data.mistakes > limit ||
      (data.phase === "lost") !== ((limit > 0 && data.mistakes === limit) || timedOut) ||
      !Array.isArray(data.hinted) || data.hinted.length > data.hintsUsed ||
      !data.hinted.every(i => Number.isInteger(i) && !data.clues[i] && data.values[i]) ||
      !Array.isArray(data.openedHints) || data.openedHints.length > data.hintsUsed ||
      new Set(data.openedHints).size !== data.openedHints.length ||
      !data.openedHints.every(i => Number.isInteger(i) && data.clues[i] === 0)) {
    throw new Error("실수 횟수 또는 힌트 위치 오류");
  }
  data.sound ??= true;
  if (data.preferences === undefined) data.preferences = { ...preferenceDefaults };
  const prefs = data.preferences;
  if (!prefs || !Object.keys(preferenceDefaults).every(key => {
    if (key === "volume") return Number.isInteger(prefs.volume) && prefs.volume >= 0 && prefs.volume <= 100;
    if (preferenceOptions[key]) return preferenceOptions[key].includes(prefs[key]);
    return typeof prefs[key] === "boolean";
  })) throw new Error("화면 또는 소리 설정 오류");
  data.started ??= false;
  data.dailyDate ??= "";
  if (typeof data.sound !== "boolean" || typeof data.started !== "boolean") throw new Error("설정 오류");
  if (data.events === undefined) {
    // 이전 저장판에는 입력 순서가 없어 현재 숫자부터 복기를 시작한다.
    data.events = [];
    if (data.phase === "playing") data.reviewStart = data.values.slice();
  }
  if (data.reviewStart !== undefined && (!gridValid(data.reviewStart) ||
      data.clues.some((n, i) => n && data.reviewStart[i] !== n))) throw new Error("복기 시작판 오류");
  if (!Array.isArray(data.events) || !data.events.every(event =>
    Array.isArray(event) && event.length === 3 && Number.isInteger(event[0]) &&
    event[0] >= 0 && event[0] < size * size && !data.clues[event[0]] &&
    Number.isInteger(event[1]) && event[1] >= 0 && event[1] <= size &&
    ["input", "hint", "undo"].includes(event[2]))) throw new Error("복기 기록 오류");
  if (data.slots === undefined) data.slots = [];
  if (!Array.isArray(data.slots) || data.slots.length > 4) throw new Error("이어하기 개수 오류");
  const dates = new Set(data.dailyDate ? [data.dailyDate] : []);
  data.slots = data.slots.map(board => {
    if (!board || board.slots !== undefined || board.historyVersion !== 2 ||
        (board.dailyDate && dates.has(board.dailyDate))) throw new Error("이어하기 형식 오류");
    const saved = validateSave(withProfile(data, board));
    if (saved.phase !== "playing") throw new Error("종료된 저장판");
    if (saved.dailyDate) dates.add(saved.dailyDate);
    return snapshotBoard(saved);
  });
  return data;
}

function loadGame() {
  let raw;
  try {
    raw = localStorage.getItem(saveKey);
    if (raw === null) return null;
    const data = validateSave(JSON.parse(raw));
    storageBlocked = false;
    showWarning("");
    return data;
  } catch {
    // 읽지 못한 이전 판을 새 판으로 덮어쓰지 않는다.
    storageBlocked = true;
    if (raw === undefined) showWarning("브라우저 저장 공간을 쓸 수 없어 자동 저장을 중단했습니다. 저장 권한을 확인한 뒤 새로고침해 주세요.");
    else showWarning("저장된 게임이 손상되어 자동 저장을 중단했습니다. 지금 게임을 저장하려면 이전 데이터를 백업하세요.", true);
    return null;
  }
}

function saveGame(data) {
  if (storageBlocked) return false;
  try {
    localStorage.setItem(saveKey, JSON.stringify(data));
    showWarning("");
    return true;
  } catch (error) {
    showWarning(error.name === "QuotaExceededError" ?
      "저장 공간이 부족합니다. 정원 일지에서 파일로 백업한 뒤 공간을 확보해 주세요." :
      "저장하지 못했습니다. 브라우저 저장 공간과 권한을 확인한 뒤 다시 입력해 주세요.");
    return false;
  }
}

const previousSaveKey = saveKey + ".beforeRestore";

function backupFile(data) {
  return JSON.stringify({ app: "sudoku-garden", version: 1, date: dayKey(), data });
}

function readBackup(text) {
  const file = JSON.parse(text);
  if (file.app !== "sudoku-garden" || file.version !== 1 || !validDay(file.date) ||
      file.data?.historyVersion !== 2 || !file.data.stats ||
      !["hintsUsed", "hinted", "mistakes", "sound", "started", "dailyDate"].every(key => Object.hasOwn(file.data, key)))
    throw new Error("백업 형식 오류");
  const data = validateSave(file.data);
  for (const board of data.slots) verifyBoard(withProfile(data, board));
  verifyBoard(data);
  return data;
}

function verifyBoard(data) {
  const { clues, values, notes, stats, phase, level, hinted } = data;
  if (["finished", "revealed", "daily", "earned"].some(key => new Set(stats[key]).size !== stats[key].length) ||
      !Object.keys(data.records).every(key => ["easy", "medium", "hard", "expert", "mini", "timed-easy", "timed-medium", "timed-hard"].includes(key)) ||
      notes.some((note, i) => (values[i] && note) || new Set(note).size !== note.length) ||
      new Set(hinted).size !== hinted.length || (data.hintsUsed && !data.assisted) ||
      stats.chain > stats.wins || stats.daily.length > stats.wins ||
      (phase === "playing" && !values.includes(0) && solveSudoku(values).length))
    throw new Error("백업 기록 오류");
  if (level === "custom") {
    if (clues.some(Boolean)) throw new Error("직접 입력 오류");
  } else {
    const answers = solveSudoku(clues, 2, null, 1000);
    if (answers?.length !== 1 || hinted.some(i => values[i] !== answers[0][i]) ||
        (phase === "revealed" && !stats.revealed.includes(puzzleId(clues))) ||
        (phase === "won" && !["friend", "practice"].includes(data.mode) && !stats.finished.includes(puzzleId(clues)) && !stats.revealed.includes(puzzleId(clues))))
      throw new Error("문제 검증 실패");
  }
  if (["won", "revealed"].includes(phase) && (values.includes(0) || !solveSudoku(values).length))
    throw new Error("완료 상태 오류");
}

function restoreBackup(current, incoming) {
  // 복원 직전 사본을 보관하지 못하면 현재 저장값을 교체하지 않는다.
  if (storageBlocked) throw new Error("저장 오류를 먼저 해결해 주세요.");
  incoming.attemptId = Date.now();
  const previous = localStorage.getItem(previousSaveKey);
  localStorage.setItem(previousSaveKey, backupFile(current));
  try {
    localStorage.setItem(saveKey, JSON.stringify(incoming));
  } catch (error) {
    if (previous === null) localStorage.removeItem(previousSaveKey);
    else localStorage.setItem(previousSaveKey, previous);
    throw error;
  }
}

// 손상된 원본을 다른 이름으로 옮겨 둔 뒤에만 저장을 다시 허용한다.
function backupBrokenSave() {
  const backupKey = saveKey + ".backup-" + Date.now();
  try {
    localStorage.setItem(backupKey, localStorage.getItem(saveKey) ?? "");
  } catch {
    showWarning("백업하지 못해 저장을 다시 시작하지 않았습니다. 브라우저 저장 공간을 확인해 주세요.", true);
    return null;
  }
  storageBlocked = false;
  return backupKey;
}
