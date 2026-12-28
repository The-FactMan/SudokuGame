const saveKey = "sudoku.v1";
const hintLimits = { easy: 5, medium: 3, hard: 1, custom: 0 };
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

function loadGame() {
  let raw;
  try {
    raw = localStorage.getItem(saveKey);
    if (raw === null) return null;
    const data = JSON.parse(raw);
    const gridValid = list => Array.isArray(list) && list.length === 81 &&
      list.every(n => Number.isInteger(n) && n >= 0 && n <= 9);
    if (!["easy", "medium", "hard", "custom"].includes(data.level) ||
        !gridValid(data.clues) || !gridValid(data.values) ||
        data.clues.some((n, i) => n && n !== data.values[i]) ||
        !Array.isArray(data.notes) || data.notes.length !== 81 ||
        !data.notes.every(note => typeof note === "string" && /^[1-9]{0,9}$/.test(note)) ||
        !Number.isFinite(data.elapsed) || data.elapsed < 0 ||
        !["playing", "won", "revealed"].includes(data.phase) ||
        typeof data.assisted !== "boolean" || typeof data.dark !== "boolean" ||
        !data.records || typeof data.records !== "object" || Array.isArray(data.records) ||
        !Object.values(data.records).every(n => Number.isFinite(n) && n >= 0)) {
      throw new Error("저장 형식 오류");
    }
    if (data.stats === undefined) {
      data.stats = emptyStats();
      if (data.phase !== "playing") data.stats.revealed.push(data.clues.join(""));
    }
    if (!validStats(data.stats)) throw new Error("통계 형식 오류");
    // 이전 버전은 횟수 없이 사용 여부만 남겼으므로 최소 1회로 환산한다.
    data.stats.dailyHintsUsed ??= data.stats.lastHintDate ? 1 : 0;
    data.hintsUsed ??= data.assisted && data.level !== "custom" &&
      data.phase !== "revealed" && !data.stats.revealed.includes(data.clues.join("")) ? 1 : 0;
    if (!Number.isInteger(data.hintsUsed) || data.hintsUsed < 0 ||
        data.hintsUsed > hintLimits[data.level] ||
        !Number.isInteger(data.stats.dailyHintsUsed) || data.stats.dailyHintsUsed < 0 ||
        data.stats.dailyHintsUsed > hintLimits.medium) throw new Error("힌트 횟수 오류");
    data.sound ??= true;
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
  if (storageBlocked) return;
  try {
    localStorage.setItem(saveKey, JSON.stringify(data));
    showWarning("");
  } catch {
    showWarning("저장하지 못했습니다. 브라우저 저장 공간과 권한을 확인한 뒤 다시 입력해 주세요.");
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
