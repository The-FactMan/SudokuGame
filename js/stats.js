function dayKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

function streak(stats, today = dayKey()) {
  // 현지 날짜를 날짜 단위로 비교해 서머타임 영향을 피한다.
  const gap = (Date.parse(today) - Date.parse(stats.last)) / 86400000;
  return gap === 0 || gap === 1 ? stats.chain : 0;
}

function emptyStats() {
  return { played: 0, wins: 0, total: 0, points: 0, chain: 0, last: "",
    coins: 0, owned: [], layouts: Array.from({ length: 5 }, () => []),
    days: {}, missionPlants: [], missionCount: 0,
    earned: [], finished: [], revealed: [], daily: [], attendance: [], plants: Array(20).fill(null), garden: null };
}

// 81자리 고정 길이이므로 앞의 0을 생략해도 다른 게임판과 겹치지 않는다.
function puzzleId(clues) {
  const id = clues.join("");
  if (id.length === 36) return "m" + BigInt(id).toString(36);
  return id.length === 81 ? "~" + BigInt(id).toString(36) : id;
}

const badges = [
  ["첫걸음", "첫 게임 완료", () => true],
  ["혼자서도 잘해요", "힌트 없이 완료", g => !g.assisted],
  ["스피드 러너", "3분 이내 완료", g => g.elapsed <= 180000],
  ["고수의 시작", "고급 완료", g => g.level === "hard"],
  ["꾸준한 도전자", "3일 연속 완료", g => g.stats.chain >= 3],
  ["일주일의 기적", "7일 연속 완료", g => g.stats.chain >= 7],
  ["스도쿠 마니아", "50판 완료", g => g.stats.wins >= 50],
  ["스도쿠 마스터", "100판 완료", g => g.stats.wins >= 100]
];

const plants = [
  "민들레", "데이지", "튤립", "팬지", "코스모스", "메리골드",
  "수국", "라벤더", "해바라기", "붓꽃", "작약",
  "벚꽃", "동백꽃", "장미", "목련", "클레마티스",
  "은방울꽃", "난초", "연꽃", "푸른 장미"
];
const plantGroups = [
  { name: "일반", start: 0, end: 6, goal: "문제 완료", qualifies: () => true },
  { name: "희귀", start: 6, end: 11, goal: "중급 이상 완료", qualifies: g => g.level !== "easy" },
  { name: "특별", start: 11, end: 16, goal: "고급 또는 무실수 완료", qualifies: g => g.level === "hard" || g.mistakes === 0 },
  { name: "전설", start: 16, end: 20, badges: [4, 5, 6, 7] }
];

function collectLegendary(stats, date) {
  const group = plantGroups[3];
  group.badges.forEach((badge, i) => {
    if (stats.earned.includes(badge)) stats.plants[group.start + i] ??= date;
  });
}

function collectPlants(game, today) {
  const stats = game.stats;
  const before = stats.plants.slice();
  for (const group of plantGroups) {
    if (group.badges || !group.qualifies(game)) continue;
    const next = stats.plants.indexOf(null, group.start);
    if (next >= 0 && next < group.end) stats.plants[next] = today;
  }
  collectLegendary(stats, today);
  return plants.filter((_, i) => !before[i] && stats.plants[i]);
}

const missionFlowers = ["개양귀비", "물망초", "수선화", "제비꽃", "금낭화", "나팔꽃",
  "참나리", "카라", "등나무", "포인세티아", "아마릴리스", "히말라야 푸른양귀비"];
const streakRewards = { 3: 15, 7: 35, 14: 70, 30: 150 };

function playerLevel(points) {
  const level = Math.floor(points / 100) + 1;
  const title = level >= 50 ? "전설의" : level >= 30 ? "마스터" : level >= 20 ? "전문" :
    level >= 10 ? "숙련" : level >= 5 ? "초보" : "새싹";
  return { level, title: title + " 정원사" };
}

function emptyDay() {
  return { wins: 0, clean: 0, solo: 0, quick: 0, time: 0, solvedTime: 0, points: 0, flowers: 0,
    easy: 0, medium: 0, hard: 0, easyPlayed: 0, mediumPlayed: 0, hardPlayed: 0 };
}

function sumDays(stats, from, until) {
  const sum = emptyDay();
  for (const [date, day] of Object.entries(stats.days)) {
    if (date >= from && date < until)
      for (const key of Object.keys(sum)) sum[key] += day[key];
  }
  return sum;
}

function missions(stats, today = dayKey()) {
  const day = stats.days[today] ?? emptyDay();
  // 현지 날짜 문자열을 기준으로 월요일부터 일요일까지 합산한다.
  const ordinal = Date.parse(today) / 86400000;
  const monday = ordinal - (new Date(today).getUTCDay() + 6) % 7;
  const dateAt = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const week = sumDays(stats, dateAt(monday), dateAt(monday + 7));
  const task = (name, value, goal, points) => ({ name, value, goal, points });
  const pool = [
    task("힌트 없이 완료", day.solo, 1, 15),
    task("실수 없이 완료", day.clean, 1, 15),
    task("중급 이상 완료", day.medium + day.hard, 1, 15),
    task("5분 안에 완료", day.quick, 1, 15)
  ];
  const daily = [task("새 문제 완료", day.wins, 2, 10), pool[ordinal % 4], pool[(ordinal + 1) % 4]];
  const weekly = [task("새 문제 완료", week.wins, 7, 35), task("힌트 없이 완료", week.solo, 4, 25),
    task("실수 없이 완료", week.clean, 3, 25)];
  return { daily, weekly, monday: dateAt(monday), sunday: dateAt(monday + 6) };
}

function trackPlay(game, today = dayKey()) {
  if (game.level === "custom" || ["practice", "friend"].includes(game.mode)) return;
  const month = today.slice(0, 7);
  const day = game.stats.days[today] ??= emptyDay();
  if (game.reportMonth !== month) {
    day[game.level + "Played"]++;
    game.reportMonth = month;
  }
  return day;
}

function beginAttempt(game, today = dayKey()) {
  if (["practice", "friend"].includes(game.mode)) return;
  if (!game.started && game.level !== "custom") {
    // 오늘의 문제는 나갔다가 다시 열어도 같은 문제라 한 판으로 센다.
    if (!game.dailyDate || game.stats.lastPlayDate !== game.dailyDate) {
      game.stats.played++;
      trackPlay(game, today);
    } else game.reportMonth = today.slice(0, 7);
    if (game.dailyDate) game.stats.lastPlayDate = game.dailyDate;
    game.started = true;
  }
}

function finishGame(game, today = dayKey()) {
  if (game.phase === "lost" || ["practice", "friend"].includes(game.mode)) return null;
  const { stats, level, clues, dailyDate, assisted, elapsed } = game;
  const id = puzzleId(clues);
  if (level === "custom" || stats.finished.includes(id) || stats.revealed.includes(id)) return null;
  const before = missions(stats, today);
  const firstToday = !stats.attendance.includes(today);
  beginAttempt(game, today);
  stats.finished.push(id);
  stats.wins++;
  stats.total += elapsed;
  if (!stats.attendance.includes(today)) stats.attendance.push(today);
  if (today !== stats.last) {
    stats.chain = streak(stats, today) + 1;
    stats.last = today;
  }
  const dailyBonus = dailyDate === today && !stats.daily.includes(today);
  if (dailyBonus) stats.daily.push(today);
  const base = { easy: 10, medium: 20, hard: 30 }[level];
  const gained = game.mode === "mini" ? 5 : game.mode === "expert" ? 50 :
    game.mode === "timed" ? base + 15 : base + (assisted ? 0 : 5) + (dailyBonus ? 15 : 0);
  const day = trackPlay(game, today);
  day.wins++;
  day[level]++;
  day.solvedTime += elapsed;
  if (!assisted) day.solo++;
  if (game.mistakes === 0) day.clean++;
  if (elapsed <= 300000) day.quick++;
  const after = missions(stats, today);
  const cleared = task => task.value >= task.goal;
  const completed = [];
  for (const key of ["daily", "weekly"]) {
    after[key].forEach((task, i) => {
      if (cleared(task) && !cleared(before[key][i]))
        completed.push({ ...task, coins: key === "daily" ? 10 : 30, name: (key === "daily" ? "일일 " : "주간 ") + task.name });
    });
  }
  stats.missionCount += completed.length;
  const fullBonus = after.daily.every(cleared) && !before.daily.every(cleared) ? 20 : 0;
  const streakBonus = firstToday ? streakRewards[stats.chain] ?? 0 : 0;
  const bonus = completed.reduce((sum, task) => sum + task.points, fullBonus + streakBonus);
  day.points += gained + bonus;
  stats.points += gained + bonus;
  const coins = completed.reduce((sum, task) => sum + task.coins,
    game.mode === "mini" ? 5 : game.mode === "expert" ? 50 : base);
  stats.coins += coins;
  const unlocked = [];
  badges.forEach(([name, , qualifies], i) => {
    if (!stats.earned.includes(i) && qualifies(game)) {
      stats.earned.push(i);
      unlocked.push(name);
    }
  });
  const collected = collectPlants(game, today);
  while (stats.missionPlants.length < Math.min(missionFlowers.length, Math.floor(stats.missionCount / 3))) {
    collected.push(missionFlowers[stats.missionPlants.length]);
    stats.missionPlants.push(today);
  }
  day.flowers += collected.length;
  return { gained, coins, bonus, completed, fullBonus, streakBonus, unlocked, collected };
}

if (typeof module !== "undefined") module.exports = { missions, sumDays, playerLevel, beginAttempt, emptyStats, finishGame, streak, puzzleId };
