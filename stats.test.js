const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePuzzle, solveSudoku } = require("./js/puzzle");
const { beginAttempt, emptyStats, finishGame, streak } = require("./js/stats");
const { gardenStage } = require("./js/garden");

test("오늘의 문제는 날짜별로 고정되고 답이 하나다", () => {
  const puzzle = generatePuzzle("medium", "2026-12-28");
  assert.deepEqual(puzzle, generatePuzzle("medium", "2026-12-28"));
  assert.notDeepEqual(puzzle, generatePuzzle("medium", "2026-12-29"));
  assert.equal(solveSudoku(puzzle, 2).length, 1);
});

test("단계별 경계와 최대 단계", () => {
  assert.deepEqual([0,29,30,99,100,249,250,499,500,700].map(gardenStage),
    [1,1,2,2,3,3,4,4,5,5]);
});

test("날짜 변경, 힌트, 반복 완료와 정답 공개를 구분한다", () => {
  const stats = emptyStats();
  const game = { stats, dailyDate: "2026-12-31", level: "medium", clues: [1], elapsed: 190000 };
  assert.equal(finishGame(game, game.dailyDate).gained, 40);
  assert.equal(finishGame(game, game.dailyDate), null);
  assert.equal(finishGame({ ...game, clues: [2], assisted: true }, game.dailyDate).gained, 20);
  assert.equal(stats.chain, 1);
  stats.revealed.push("3");
  assert.equal(finishGame({ ...game, clues: [3] }, "2027-01-01"), null);
  assert.equal(finishGame({ ...game, level: "custom" }, "2027-01-01"), null);
  finishGame({ ...game, clues: [4] }, "2027-01-01");
  assert.equal(stats.chain, 2);
  assert.equal(streak(stats, "2027-01-03"), 0);
  finishGame({ ...game, clues: [5] }, "2027-01-03");
  assert.equal(stats.chain, 1);
});

test("오늘의 문제를 다시 열어도 한 판으로 센다", () => {
  const stats = emptyStats();
  const play = (dailyDate, id) => beginAttempt({ stats, dailyDate, level: "medium", clues: [id] });
  play("2026-12-28", 1);
  play("2026-12-28", 1);
  assert.equal(stats.played, 1);
  play("2026-12-29", 2);
  play("", 3);
  play("", 4);
  assert.equal(stats.played, 4);
});

test("100회 완료 시 업적 8개를 각각 한 번 지급한다", () => {
  const stats = emptyStats();
  for (let i = 0; i < 100; i++) {
    const date = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10);
    finishGame({ stats, clues: [i], level: "hard", elapsed: 180000 }, date);
  }
  assert.equal(stats.points, 3500);
  assert.equal(stats.earned.length, 8);
  assert.equal(new Set(stats.earned).size, 8);
  assert.equal(stats.played, 100);
});
