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
    earned: [], finished: [], revealed: [], daily: [] };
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

function beginAttempt(game) {
  if (!game.started && game.level !== "custom") {
    // 오늘의 문제는 나갔다가 다시 열어도 같은 문제라 한 판으로 센다.
    if (!game.dailyDate || game.stats.lastPlayDate !== game.dailyDate) game.stats.played++;
    if (game.dailyDate) game.stats.lastPlayDate = game.dailyDate;
    game.started = true;
  }
}

function finishGame(game, today = dayKey()) {
  const { stats, level, clues, dailyDate, assisted, elapsed } = game;
  const id = clues.join("");
  if (level === "custom" || stats.finished.includes(id) || stats.revealed.includes(id)) return null;
  beginAttempt(game);
  stats.finished.push(id);
  stats.wins++;
  stats.total += elapsed;
  if (today !== stats.last) {
    stats.chain = streak(stats, today) + 1;
    stats.last = today;
  }
  const dailyBonus = dailyDate === today && !stats.daily.includes(today);
  if (dailyBonus) stats.daily.push(today);
  const gained = { easy: 10, medium: 20, hard: 30 }[level] + (assisted ? 0 : 5) + (dailyBonus ? 15 : 0);
  stats.points += gained;
  const unlocked = [];
  badges.forEach(([name, , qualifies], i) => {
    if (!stats.earned.includes(i) && qualifies(game)) {
      stats.earned.push(i);
      unlocked.push(name);
    }
  });
  return { gained, unlocked };
}

if (typeof module !== "undefined") module.exports = { beginAttempt, emptyStats, finishGame, streak };
