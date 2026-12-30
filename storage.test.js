const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { generatePuzzle, solveSudoku } = require("./js/puzzle");
const { emptyStats, finishGame, puzzleId } = require("./js/stats");

// 실제 브라우저의 게임 기록 대신 각 검사마다 독립적인 저장소를 사용한다.
function setup() {
  const store = new Map();
  const localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key)
  };
  const context = vm.createContext({ localStorage, performance });
  for (const name of ["stats", "garden", "puzzle", "storage"]) {
    vm.runInContext(fs.readFileSync(require.resolve("./js/" + name), "utf8"), context);
  }
  const dailyDate = "2026-12-29";
  const clues = generatePuzzle("medium", dailyDate, true);
  const game = {
    clues, values: clues.slice(), notes: Array(81).fill(""), level: "medium",
    stats: emptyStats(), dailyDate, phase: "playing", elapsed: 1000, records: {},
    assisted: false, dark: true, sound: false, started: false
  };
  return { context, localStorage, game };
}

test("옛 일일 문제의 기록을 줄인 뒤에도 같은 문제와 보상 상태를 유지한다", () => {
  const { context, game } = setup();
  game.stats.finished.push(game.clues.join(""));
  game.stats.wins = game.stats.played = 1;
  const saved = context.validateSave(game);
  assert.equal(saved.stats.finished[0], puzzleId(saved.clues));
  assert.equal(finishGame(saved), null);
  assert.deepEqual(generatePuzzle("medium", saved.dailyDate, saved.stats.legacyDaily === saved.dailyDate), saved.clues);
});

test("백업을 다시 읽고 잘못된 형식과 정답이 여러 개인 문제를 차단한다", () => {
  const { context, game } = setup();
  context.validateSave(game);
  const text = context.backupFile(game);
  assert.equal(context.backupFile(context.readBackup(text)), text);
  assert.throws(() => context.readBackup("{"));
  assert.throws(() => context.readBackup(text.replace('"version":1', '"version":2')));
  game.clues.fill(0);
  game.values.fill(0);
  assert.throws(() => context.readBackup(context.backupFile(game)));
});

test("정답을 확인한 판도 복원 후 보상이 없다", () => {
  const { context, game } = setup();
  game.values = solveSudoku(game.clues)[0];
  game.stats.revealed.push(game.clues.join(""));
  game.phase = "revealed";
  const restored = context.readBackup(context.backupFile(context.validateSave(game)));
  assert.equal(finishGame(restored), null);
});

test("저장 공간 부족 시 기존 판과 직전 복원 사본을 모두 보존한다", () => {
  const { context, localStorage, game } = setup();
  const previousKey = "sudoku.v1.beforeRestore";
  localStorage.setItem(previousKey, "이전 사본");
  localStorage.setItem("sudoku.v1", "현재 판");
  const set = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key === "sudoku.v1") throw new Error("공간 부족");
    set(key, value);
  };
  assert.throws(() => context.restoreBackup(game, { ...game }), /공간 부족/);
  assert.equal(localStorage.getItem(previousKey), "이전 사본");
  assert.equal(localStorage.getItem("sudoku.v1"), "현재 판");
});

test("과거 일일 기록과 마지막 연속 구간만 달력에 복원하고 이전 업적에 날짜를 만들지 않는다", () => {
  const { context, game } = setup();
  const stats = game.stats;
  delete stats.attendance;
  delete stats.plants;
  delete stats.garden;
  stats.wins = stats.played = 4;
  stats.finished = [1, 2, 3, 4].map(n => String(n).repeat(81));
  stats.chain = 3;
  stats.last = "2027-01-02";
  stats.daily = ["2026-12-12", "2027-01-01"];
  stats.earned = [4];
  stats.points = 650;
  const data = context.validateSave(game);
  assert.equal(data.stats.attendance.join(), "2026-12-12,2026-12-31,2027-01-01,2027-01-02");
  assert.equal(data.stats.plants[16], "이전 기록");
  data.stats.garden = 1;
  assert.equal(context.readBackup(context.backupFile(data)).stats.garden, 1);
  data.stats.garden = 2;
  assert.throws(() => context.readBackup(context.backupFile(data)));
});

test("시간 종료 직전 저장과 제한 시간 이전의 잘못된 종료 상태를 구별한다", () => {
  const { context, game } = setup();
  Object.assign(game, { dailyDate: "", mode: "timed", elapsed: 600000 });
  assert.equal(context.validateSave(game).phase, "lost");
  assert.equal(context.readBackup(context.backupFile(game)).phase, "lost");
  game.elapsed--;
  assert.throws(() => context.validateSave(game));
});

test("미니 백업에서 7 이상인 메모와 크기가 맞지 않는 게임판을 거부한다", () => {
  const { context, game } = setup();
  const clues = generatePuzzle("mini");
  Object.assign(game, { clues, level: "easy", dailyDate: "", mode: "mini",
    values: clues.slice(), notes: Array(36).fill("") });
  context.validateSave(game);
  assert.equal(context.readBackup(context.backupFile(game)).mode, "mini");
  game.notes[clues.indexOf(0)] = "7";
  assert.throws(() => context.validateSave(game));
  game.notes.fill("");
  game.mode = "classic";
  assert.throws(() => context.validateSave(game));
});

test("친구 코드는 중급 단일 정답과 상대 시간을 확인한다", () => {
  const { context } = setup();
  const clues = generatePuzzle("medium");
  const match = context.parseChallenge("SG1-" + clues.join("") + "-72000");
  assert.equal(match.opponent, 72000);
  assert.equal(match.clues.join(""), clues.join(""));
  assert.equal(context.parseChallenge("SG1-" + "0".repeat(81) + "-72000"), null);
  assert.equal(context.parseChallenge("SG1-" + clues.join("") + "--100"), null);
});

test("보관한 판은 최신 정원과 설정을 공유하고 잘못된 중첩 백업을 거부한다", () => {
  const { context, game } = setup();
  context.validateSave(game);
  const slot = context.snapshotBoard(game);
  assert.equal(slot.stats, undefined);
  game.dailyDate = "";
  game.slots = [slot];
  game.stats.points = 50;
  game.dark = false;
  const saved = context.readBackup(context.backupFile(game));
  const resumed = context.resumeBoard(saved, 0);
  assert.equal(resumed.stats.points, 50);
  assert.equal(resumed.dark, false);
  assert.equal(resumed.dailyDate, slot.dailyDate);
  slot.slots = [context.snapshotBoard(game)];
  assert.throws(() => context.readBackup(context.backupFile(game)));
});

test("이전 판의 숫자를 복기 시작점으로 보존하고 잘못된 입력 기록을 거부한다", () => {
  const { context, game } = setup();
  const i = game.clues.indexOf(0);
  game.values[i] = 5;
  context.validateSave(game);
  game.values[i] = 0;
  assert.equal(game.reviewStart[i], 5);
  game.events.push([i, 0, "input"]);
  assert.equal(context.readBackup(context.backupFile(game)).events.length, 1);
  game.events.push([81, 3, "input"]);
  assert.throws(() => context.readBackup(context.backupFile(game)));
});

test("보관한 판까지 백업 검사를 거치고 같은 날의 문제는 두 번 저장할 수 없다", () => {
  const { context, game } = setup();
  context.validateSave(game);
  const slot = context.snapshotBoard(game);
  game.slots = [slot];
  assert.throws(() => context.readBackup(context.backupFile(game)));
  game.dailyDate = "";
  slot.clues = Array(81).fill(0);
  slot.values = slot.clues.slice();
  assert.throws(() => context.readBackup(context.backupFile(game)));
  game.slots = Array(5).fill(slot);
  assert.throws(() => context.validateSave(game));
});

test("이전 설정을 유지하고 모든 판과 백업에서 최신 화면·소리 설정을 공유한다", () => {
  const { context, game } = setup();
  context.validateSave(game);
  assert.equal(game.dark, true);
  assert.equal(game.sound, false);
  assert.equal(game.preferences.autoRemove, true);
  game.slots = [context.snapshotBoard(game)];
  game.dailyDate = "";
  Object.assign(game.preferences, { theme: "forest", volume: 30, font: "bold", autoRemove: false });
  const saved = context.readBackup(context.backupFile(game));
  assert.equal(saved.slots[0].preferences, undefined);
  const next = context.resumeBoard(saved, 0);
  assert.equal(next.preferences.theme, "forest");
  assert.equal(next.preferences.volume, 30);
  assert.equal(next.preferences.autoRemove, false);
  for (const [key, value] of [["volume", -1], ["volume", 101], ["theme", "unknown"], ["focus", 1], ["correct", "unknown"]]) {
    assert.throws(() => context.validateSave({ ...game, preferences: { ...game.preferences, [key]: value } }));
  }
});

test("이전 백업은 일별 내역을 만들지 않으며 미션 보상과 날짜 오류를 검사한다", () => {
  const { context, game } = setup();
  context.validateSave(game);
  delete game.stats.days;
  delete game.stats.missionPlants;
  delete game.stats.missionCount;
  const restored = context.readBackup(context.backupFile(game));
  assert.equal(Object.keys(restored.stats.days).length, 0);
  assert.equal(restored.stats.missionCount, 0);
  restored.stats.missionCount = 3;
  assert.throws(() => context.readBackup(context.backupFile(restored)));
  restored.stats.missionCount = 0;
  restored.stats.days["2027-02-29"] = context.emptyDay();
  assert.throws(() => context.readBackup(context.backupFile(restored)));
});

test("이전 정원 백업을 유지하고 코인 부족과 중복 구매, 미소유 배치를 차단한다", () => {
  const { context, game } = setup();
  const s = game.stats;
  delete s.coins;
  delete s.owned;
  delete s.layouts;
  context.validateSave(game);
  assert.equal(s.coins, 0);
  assert.equal(context.buyDecoration(s, 0), false);
  s.coins = 100;
  assert.ok(context.buyDecoration(s, 0));
  const balance = s.coins;
  assert.ok(balance < 100);
  assert.equal(context.buyDecoration(s, 0), false);
  assert.equal(s.coins, balance);
  assert.equal(s.points, 0);
  const item = { id: 32, x: 0.4, y: 0.6 };
  s.layouts[0].push(item);
  assert.equal(context.readBackup(context.backupFile(game)).stats.layouts[0][0].id, 32);
  for (const invalid of [{ id: 0 }, { id: 33 }, { x: -1 }, { y: 2 }]) {
    s.layouts[0] = [{ ...item, ...invalid }];
    assert.throws(() => context.readBackup(context.backupFile(game)));
  }
  s.layouts[0] = [item, item];
  assert.throws(() => context.readBackup(context.backupFile(game)));
});

test("어디에 놓아도 식물과 장식품이 정원 밖으로 나가지 않고 저장된다", () => {
  const { context, game } = setup();
  const s = game.stats;
  context.validateSave(game);
  s.coins = 1000;
  for (let i = 0; i < 15; i++) assert.ok(context.buyDecoration(s, i));
  s.finished.push(puzzleId(game.clues));
  s.wins = s.played = 1;
  s.plants[0] = "2026-12-29";
  s.attendance.push("2026-12-29");
  for (const [x, y] of [[-5, -5], [5, 5], [0.5, 0.5]]) {
    s.layouts[0] = [0, ...Array.from({ length: 15 }, (_, i) => i + 32)].map(id => {
      const item = { id };
      context.placeItem(item, x, y);
      const size = context.itemSize(id);
      assert.ok(item.x - size / 2 >= -0.001 && item.x + size / 2 <= 1.001);
      assert.ok(item.y - size * 1.5 >= -0.001 && item.y <= 1);
      return item;
    });
    assert.equal(context.readBackup(context.backupFile(game)).stats.layouts[0].length, 16);
  }
});

test("연못과 돌길은 다른 물건보다 뒤에, 나머지는 아래에 놓은 것이 앞에 그려진다", () => {
  const { context } = setup();
  const depth = (id, y) => context.itemDepth({ id, y });
  assert.ok(depth(39, 1) < depth(32, 0.3));
  assert.ok(depth(40, 1) < depth(0, 0.3));
  assert.ok(depth(32, 0.5) < depth(33, 0.6));
});

test("힌트를 연 칸을 저장하고 이전 저장판과 잘못된 칸 번호를 구분한다", () => {
  const { context, game } = setup();
  const old = context.validateSave(game);
  assert.equal(old.openedHints.length, 0);
  const blank = old.clues.indexOf(0);
  Object.assign(old, { hintsUsed: 1, assisted: true, openedHints: [blank] });
  const text = context.backupFile(old);
  assert.equal(context.readBackup(text).openedHints[0], blank);
  const broken = openedHints => context.backupFile({ ...old, openedHints });
  assert.throws(() => context.readBackup(broken([old.clues.findIndex(Boolean)])));
  assert.throws(() => context.readBackup(broken([81])));
  assert.throws(() => context.readBackup(broken([blank, old.clues.lastIndexOf(0)])));
});
