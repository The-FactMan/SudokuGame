function makeLayout(size) {
  const digits = Array.from({ length: size }, (_, i) => i + 1);
  const indexes = Array.from({ length: size * size }, (_, i) => i);
  const groups = indexes.map(i => [
    Math.floor(i / size), size + i % size,
    2 * size + Math.floor(i / (size * size / 3)) * (size / 3) + Math.floor(i % size / 3)
  ]);
  const peers = groups.map((units, i) =>
    indexes.filter(j => i !== j && groups[j].some(unit => units.includes(unit)))
  );
  return { size, digits, indexes, groups, peers };
}

const layouts = { 36: makeLayout(6), 81: makeLayout(9) };
const { digits, indexes, groups, peers } = layouts[81];

function candidateNotes(values, answer) {
  const { indexes, digits, peers } = layouts[values.length];
  return indexes.map(i => values[i] ? "" : digits.filter(n =>
    !peers[i].some(j => values[j] === n && (!answer || answer[j] === n))
  ).join(""));
}

function invalidNotes(values, answer, notes) {
  const candidates = candidateNotes(values, answer);
  return notes.map((note, i) => [...note].filter(n => !candidates[i].includes(n)).join(""));
}

function explainCell(values, answer, i) {
  const { size, groups, indexes } = layouts[values.length];
  // 잘못 입력된 숫자가 다른 칸의 후보를 가리지 않도록 확정값만 남긴다.
  const confirmed = values.map((n, j) => n === answer[j] ? n : 0);
  const options = candidateNotes(confirmed, answer);
  const cell = `${Math.floor(i / size) + 1}행 ${i % size + 1}열`;
  const names = ["행", "열", "구역"];
  if (options[i].length === 1) {
    const used = groups[i].map((group, k) => {
      const numbers = indexes.filter(j => groups[j].includes(group) && confirmed[j]).map(j => confirmed[j]);
      return names[k] + "에서 제외 · " + (numbers.join(", ") || "없음");
    });
    return `단일 후보 · ${cell}\n\n${used.join("\n")}\n\n1부터 ${size}까지 중 위 숫자를 모두 빼면 하나만 남아요.`;
  }
  const only = groups[i].findIndex(group => !indexes.some(j =>
    j !== i && groups[j].includes(group) && options[j].includes(String(answer[i]))));
  const candidates = [...options[i]].join(", ");
  if (only >= 0)
    return `숨은 단일 후보 · ${cell}\n\n후보는 ${candidates}입니다. 같은 ${names[only]}의 다른 빈칸에 들어갈 수 없는 숫자를 찾아보세요. 그 숫자는 이 칸에만 놓을 수 있어요.`;
  return `후보 비교 · ${cell}\n\n행·열·구역을 확인하면 ${candidates}이 남아요. 이 칸만으로는 바로 결정할 수 없어요. 각 후보를 넣었다고 가정하고 주변 빈칸에 가능한 숫자가 남는지 살펴보세요.`;
}

function completedUnits(values, answer, i) {
  const { indexes, groups } = layouts[values.length];
  return groups[i].map(unit => indexes.filter(j => groups[j].includes(unit)))
    .filter(unit => unit.every(j => values[j] === answer[j]));
}

function shuffle(array, rng = Math.random) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// 제한 시간(ms) 안에 끝내지 못하면 "답 없음"과 구분되도록 null을 돌려준다.
function solveSudoku(values, limit = 1, random = null, timeLimit = Infinity) {
  const { indexes, digits, groups } = layouts[values.length];
  const deadline = performance.now() + timeLimit;
  let timedOut = false;
  const grid = values.slice();
  const used = Array.from({ length: 27 }, () => new Set());
  const answers = [];
  for (const i of indexes) {
    if (!grid[i]) continue;
    if (!digits.includes(grid[i])) return [];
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

const units = Array.from({ length: 27 }, (_, unit) => indexes.filter(i => groups[i].includes(unit)));

// 한 칸의 후보와 한 구역의 유일한 위치를 먼저 소진한 뒤에만 후보 조합을 쓴다.
function ratePuzzle(clues) {
  const options = candidateNotes(clues, null);
  let remaining = clues.filter(n => !n).length;
  let level = "easy";
  while (remaining) {
    let target = options.findIndex(s => s.length === 1);
    let digit = options[target];
    if (target < 0) {
      search: for (const unit of units) {
        for (const n of digits) {
          const positions = unit.filter(i => options[i].includes(n));
          if (positions.length !== 1) continue;
          target = positions[0];
          digit = String(n);
          if (level === "easy") level = "medium";
          break search;
        }
      }
    }
    if (target >= 0) {
      options[target] = "";
      for (const j of peers[target]) options[j] = options[j].replace(digit, "");
      remaining--;
    } else {
      if (!reduceCandidates(options)) return null;
      level = "hard";
    }
  }
  return level;
}

function reduceCandidates(options) {
  let changed = false;
  function remove(i, digit) {
    if (!options[i].includes(digit)) return;
    options[i] = options[i].replace(digit, "");
    changed = true;
  }
  for (const unit of units) {
    // 두 칸이 같은 두 후보만 가지면 나머지 칸에서 두 숫자를 지운다.
    for (const i of unit) {
      const pair = options[i];
      if (pair.length !== 2 || unit.filter(j => options[j] === pair).length !== 2) continue;
      for (const j of unit) {
        if (options[j] !== pair) for (const digit of pair) remove(j, digit);
      }
    }
    // 한 숫자의 모든 후보가 다른 구역과 겹치면 그 구역의 바깥 후보를 지운다.
    for (const digit of digits) {
      const positions = unit.filter(i => options[i].includes(digit));
      if (positions.length < 2) continue;
      for (const group of groups[positions[0]]) {
        if (units[group] === unit || !positions.every(i => groups[i].includes(group))) continue;
        for (const j of units[group]) if (!unit.includes(j)) remove(j, digit);
      }
    }
  }
  return changed;
}

// 생성 시도가 길어질 때는 같은 풀이 기준을 통과한 자체 생성 문제의 숫자를 치환한다.
const ratedExamples = {
  easy: "760020409025400080419700352207054000143800295006093000671000908000038700004070000",
  medium: "000000006005796028008003090980007400000300000273000501019004007006072003807030014",
  hard: "000700000090200061040060700700901005800002000010007200000100004070000009530096007"
};

function generatePuzzle(level, date = "", previousDaily = false) {
  // 같은 날짜에는 완성판과 단서 제거 순서 모두 같은 난수열을 쓴다.
  let seed = Number(date.replaceAll("-", ""));
  const rng = date ? () => {
    seed = seed * 48271 % 2147483647;
    return seed / 2147483647;
  } : Math.random;
  const layout = layouts[level === "mini" ? 36 : 81];
  for (let attempt = 0; attempt < 10; attempt++) {
    const [answer] = solveSudoku(Array(layout.indexes.length).fill(0), 1, rng);
    const clues = answer.slice();
    let remaining = clues.length;
    for (const i of shuffle(layout.indexes.slice(), rng)) {
      clues[i] = 0;
      if (solveSudoku(clues, 2).length > 1) {
        clues[i] = answer[i];
        continue;
      }
      remaining--;
      if (level === "mini") {
        if (remaining === 16) return clues;
        continue;
      }
      if (previousDaily) {
        if (remaining === 33) return clues;
        continue;
      }
      if (remaining <= { easy: 40, medium: 33, hard: 31 }[level] &&
          ratePuzzle(clues) === level) return clues;
      if (remaining <= 26) break;
    }
    if (previousDaily || level === "mini") return clues;
  }
  const map = [0, ...shuffle(digits.slice(), rng)];
  // 행과 열도 같은 3칸 묶음 안에서 바꿔 예비 문제의 빈칸 위치까지 달라지게 한다.
  const order = () => [0, 3, 6].flatMap(start => shuffle([start, start + 1, start + 2], rng));
  const columns = order();
  return order().flatMap(row => columns.map(col => map[ratedExamples[level][row * 9 + col]]));
}

if (typeof module !== "undefined") module.exports = { explainCell, invalidNotes, generatePuzzle, solveSudoku, candidateNotes, completedUnits, ratePuzzle, ratedExamples };
