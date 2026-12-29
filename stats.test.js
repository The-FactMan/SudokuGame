const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePuzzle, solveSudoku, ratePuzzle } = require("./js/puzzle");
const { beginAttempt, emptyStats, finishGame, streak, puzzleId } = require("./js/stats");
const { gardenStage, gardens, latestGarden, themeStage } = require("./js/garden");

test("실수 한도에 도달한 판에는 완료 보상과 업적이 없다", () => {
  const stats = emptyStats();
  const game = { stats, level: "hard", clues: [1], phase: "lost", elapsed: 1000 };
  beginAttempt(game);
  assert.equal(finishGame(game), null);
  assert.equal(stats.played, 1);
  assert.equal(stats.wins, 0);
  assert.equal(stats.points, 0);
  assert.deepEqual(stats.earned, []);
  assert.equal(stats.missionCount, 0);
});

test("오늘의 문제는 날짜별로 고정되고 답이 하나다", () => {
  const puzzle = generatePuzzle("medium", "2026-12-28");
  assert.equal(ratePuzzle(puzzle), "medium");
  assert.deepEqual(puzzle, generatePuzzle("medium", "2026-12-28"));
  assert.notDeepEqual(puzzle, generatePuzzle("medium", "2026-12-29"));
  assert.equal(solveSudoku(puzzle, 2).length, 1);
});

test("앞자리가 0인 문제도 줄인 기록으로 중복 보상을 막는다", () => {
  const stats = emptyStats();
  const clues = [0, ...Array(79).fill(1), 2];
  const id = puzzleId(clues);
  assert.ok(id.length <= 54);
  assert.notEqual(id, puzzleId([...clues.slice(0, 80), 3]));
  stats.finished.push(id);
  assert.equal(finishGame({ stats, level: "easy", clues }), null);
});

test("단계별 경계와 최대 단계", () => {
  assert.deepEqual([0,29,30,99,100,249,250,499,500,700].map(gardenStage),
    [1,1,2,2,3,3,4,4,5,5]);
});

test("정원 5종의 25단계와 해금 직전, 직후를 확인한다", () => {
  assert.deepEqual(gardens.map(g => g.points[0]), [0, 501, 1501, 3001, 5001]);
  gardens.forEach((garden, index) => {
    assert.equal(garden.points.length, 5);
    garden.points.forEach((points, stage) => {
      assert.equal(themeStage(points - 1, index), stage);
      assert.equal(themeStage(points, index), stage + 1);
      assert.equal(latestGarden(points), index);
    });
  });
});

test("같은 날 일반과 일일 문제를 풀어도 출석은 하루이고 재완료로 식물을 더 주지 않는다", () => {
  const stats = emptyStats();
  const today = "2028-02-29";
  const game = { level: "easy", clues: [1], stats, mistakes: 1, elapsed: 10000 };
  assert.deepEqual(finishGame(game, today).collected, ["민들레"]);
  assert.equal(finishGame(game, today), null);
  const daily = { ...game, started: false, level: "medium", dailyDate: today, clues: [2], mistakes: 0 };
  assert.deepEqual(finishGame(daily, today).collected.slice(0, 3), ["데이지", "수국", "벚꽃"]);
  assert.deepEqual(stats.attendance, [today]);
  assert.deepEqual(stats.daily, [today]);
  assert.equal(stats.plants.filter(Boolean).length, 4);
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
  // 기본 3,500점에 일일 150건, 주간 7판 13회와 무힌트 15회, 연속 4회가 더해진다.
  assert.equal(stats.points, 3500 + 150 * 15 + 13 * 35 + 15 * 25 + 270);
  assert.equal(Object.values(stats.days).reduce((sum, day) => sum + day.points, 0), stats.points);
  assert.equal(stats.missionPlants.length, 12);
  assert.equal(stats.earned.length, 8);
  assert.equal(new Set(stats.earned).size, 8);
  assert.equal(stats.played, 100);
  assert.equal(stats.plants.filter(Boolean).length, 20);
  assert.equal(stats.attendance.length, 100);
  assert.equal(stats.plants[19], "2026-04-10");
});

test("특별 모드 보상과 중복 완료 제한", () => {
  for (const [mode, points] of [["practice", 0], ["friend", 0], ["mini", 5], ["expert", 50], ["timed", 45]]) {
    const game = { mode, level: "hard", stats: emptyStats(), clues: generatePuzzle("hard"), elapsed: 100 };
    beginAttempt(game);
    const result = finishGame(game);
    assert.equal(game.stats.points, points + (result?.bonus ?? 0));
    assert.equal(result?.gained ?? 0, points);
    assert.equal(game.stats.played, points ? 1 : 0);
    assert.equal(finishGame(game), null);
  }
});

test("일일·주간 보상은 목표를 넘을 때만 지급되고 월요일과 새해를 구별한다", () => {
  const { missions, playerLevel } = require("./js/stats");
  const stats = emptyStats();
  const solve = (id, date) => finishGame({ stats, clues: [id], level: "medium", elapsed: 30000, mistakes: 0 }, date);
  for (let i = 1; i <= 8; i++) solve(i, "2027-01-03");
  const before = stats.points;
  assert.equal(solve(8, "2027-01-03"), null);
  solve(9, "2027-01-03");
  assert.equal(stats.points, before + 25);
  assert.ok(missions(stats, "2027-01-03").weekly.every(m => m.value >= m.goal));
  assert.ok(missions(stats, "2027-01-04").weekly.every(m => !m.value));
  assert.ok(stats.missionPlants[0]);
  assert.equal(playerLevel(4900).title, "전설의 정원사");
  assert.equal(playerLevel(399).level, 4);
  assert.equal(stats.days["2027-01-03"].wins, 9);
});

test("연속 보상은 같은 날 중복되지 않고 연습과 친구 대결은 통계에서 빠진다", () => {
  const stats = emptyStats();
  const solve = (id, date, mode) => finishGame({ stats, clues: [id], level: "easy", elapsed: 1200, mistakes: 0, mode }, date);
  solve(1, "2026-12-30");
  solve(2, "2026-12-31");
  assert.equal(solve(3, "2027-01-01").streakBonus, 15);
  assert.equal(solve(4, "2027-01-01").streakBonus, 0);
  for (const mode of ["friend", "practice"]) solve(5, "2027-01-01", mode);
  assert.equal(stats.days["2027-01-01"].wins, 2);
});

test("월간 집계는 월 경계에서 이어 푼 판을 포함하고 일일 전체 보너스는 한 번만 준다", () => {
  const { sumDays } = require("./js/stats");
  const stats = emptyStats();
  const game = { stats, level: "medium", elapsed: 20000, mistakes: 0, clues: [1] };
  beginAttempt(game, "2028-02-29");
  finishGame(game, "2028-03-01");
  const second = finishGame({ ...game, started: false, reportMonth: undefined, clues: [2] }, "2028-03-01");
  const third = finishGame({ ...game, started: false, reportMonth: undefined, clues: [3] }, "2028-03-01");
  assert.equal(second.fullBonus, 20);
  assert.equal(third.fullBonus, 0);
  const feb = sumDays(stats, "2028-02-01", "2028-03-01");
  const march = sumDays(stats, "2028-03-01", "2028-04-01");
  assert.equal(feb.mediumPlayed, 1);
  assert.equal(feb.wins, 0);
  assert.equal(march.mediumPlayed, 3);
  assert.equal(march.wins, 3);
  assert.equal(march.solvedTime, 60000);
  assert.equal(march.points, stats.points);
});

test("새 문제와 미션에서만 코인을 받고 같은 판을 다시 풀어도 늘지 않는다", () => {
  for (const [mode, base] of [["classic", 20], ["mini", 5], ["expert", 50], ["timed", 20]]) {
    const stats = emptyStats();
    const game = { stats, mode, level: "medium", elapsed: 400000, clues: [1], mistakes: 1 };
    const result = finishGame(game, "2027-01-01");
    assert.equal(stats.coins, base + result.completed.length * 10);
    assert.equal(finishGame(game), null);
    assert.equal(stats.coins, result.coins);
    for (let i = 2; i <= 7; i++) {
      const reward = finishGame({ ...game, clues: [i] }, "2027-01-01");
      if (i === 7) assert.equal(reward.coins, base + 30);
    }
  }
});
