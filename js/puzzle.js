const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const indexes = Array.from({ length: 81 }, (_, i) => i);
const groups = indexes.map(i => [
  Math.floor(i / 9), 9 + i % 9, 18 + Math.floor(i / 27) * 3 + Math.floor(i % 9 / 3)
]);
const peers = groups.map((units, i) =>
  indexes.filter(j => i !== j && groups[j].some(unit => units.includes(unit)))
);

function shuffle(array, rng = Math.random) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// 제한 시간(ms) 안에 끝내지 못하면 "답 없음"과 구분되도록 null을 돌려준다.
function solveSudoku(values, limit = 1, random = null, timeLimit = Infinity) {
  const deadline = performance.now() + timeLimit;
  let timedOut = false;
  const grid = values.slice();
  const used = Array.from({ length: 27 }, () => new Set());
  const answers = [];
  for (const i of indexes) {
    if (!grid[i]) continue;
    for (const unit of groups[i]) {
      if (used[unit].has(grid[i])) return [];
      used[unit].add(grid[i]);
    }
  }

  function search() {
    if (performance.now() > deadline) {
      timedOut = true;
      return;
    }
    // 후보가 적은 칸부터 채워서 불가능한 경우를 일찍 걸러낸다.
    let target = -1;
    let choices;
    for (const i of indexes) {
      if (grid[i]) continue;
      const options = digits.filter(n => groups[i].every(unit => !used[unit].has(n)));
      if (!options.length) return;
      if (!choices || options.length < choices.length) {
        target = i;
        choices = options;
        if (choices.length === 1) break;
      }
    }
    if (target === -1) {
      answers.push(grid.slice());
      return;
    }
    for (const n of random ? shuffle(choices, random) : choices) {
      grid[target] = n;
      for (const unit of groups[target]) used[unit].add(n);
      search();
      for (const unit of groups[target]) used[unit].delete(n);
      grid[target] = 0;
      if (timedOut || answers.length >= limit) return;
    }
  }
  search();
  return timedOut ? null : answers;
}

function generatePuzzle(level, date = "") {
  // 같은 날짜에는 완성판과 단서 제거 순서 모두 같은 난수열을 쓴다.
  let seed = Number(date.replaceAll("-", ""));
  const rng = date ? () => {
    seed = seed * 48271 % 2147483647;
    return seed / 2147483647;
  } : Math.random;
  const [answer] = solveSudoku(Array(81).fill(0), 1, rng);
  const clues = answer.slice();
  let remaining = 81;
  for (const i of shuffle(indexes.slice(), rng)) {
    clues[i] = 0;
    // 두 번째 해가 발견되면 이 단서는 지울 수 없다.
    if (solveSudoku(clues, 2).length > 1) clues[i] = answer[i];
    else remaining--;
    if (remaining <= { easy: 40, medium: 33, hard: 26 }[level]) break;
  }
  return clues;
}

if (typeof module !== "undefined") module.exports = { generatePuzzle, solveSudoku };