const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePuzzle, solveSudoku, candidateNotes, completedUnits, ratePuzzle, ratedExamples } = require("./js/puzzle");

test("자동 메모는 같은 행, 열, 구역의 확정 숫자만 제외한다", () => {
  const values = Array(81).fill(0);
  values[3] = 1;
  values[27] = 2;
  values[10] = 3;
  values[45] = 4;
  const answer = values.slice();
  answer[45] = 5;
  assert.equal(candidateNotes(values, answer)[0], "456789");
  assert.equal(candidateNotes(values, answer)[3], "");
  assert.equal(candidateNotes(values, null)[0], "56789");
});

test("완성 효과는 마지막 칸이 속한 구역 중 오답과 빈칸이 없는 곳에만 적용한다", () => {
  const [answer] = solveSudoku(Array(81).fill(0));
  const values = answer.slice();
  assert.equal(completedUnits(values, answer, 0).length, 3);
  values[3] = 0;
  values[27] = answer[27] % 9 + 1;
  assert.deepEqual(completedUnits(values, answer, 0), [[0, 1, 2, 9, 10, 11, 18, 19, 20]]);
});

test("중복과 복수 정답을 구분한다", () => {
  const grid = Array(81).fill(0);
  assert.equal(solveSudoku(grid, 2).length, 2);
  for (const index of [1, 9, 10]) {
    const invalid = grid.slice();
    invalid[0] = invalid[index] = 1;
    assert.deepEqual(solveSudoku(invalid), []);
  }
});

test("제한 시간을 넘기면 답 없음과 다르게 null을 돌려준다", () => {
  // 답이 없지만 제한이 없으면 확인에 몇 분이 걸리는 문제
  const slow = [..."000005080000601043000000000010500000000106000300000005530000061000000004000000000"].map(Number);
  assert.equal(solveSudoku(slow, 1, null, 50), null);
  assert.equal(solveSudoku(Array(81).fill(0), 1, null, 1000).length, 1);
});

test("후보를 하나도 확정할 수 없는 문제를 고급으로 오인하지 않는다", () => {
  assert.equal(ratePuzzle(Array(81).fill(0)), null);
});

for (const level of ["easy", "medium", "hard"]) {
  test(level + " 100판의 난이도와 유일한 정답을 검사한다", () => {
    const example = Array.from(ratedExamples[level], Number);
    assert.equal(ratePuzzle(example), level);
    assert.equal(solveSudoku(example, 2).length, 1);
    for (let trial = 0; trial < 100; trial++) {
      const clues = generatePuzzle(level);
      assert.equal(ratePuzzle(clues), level);
      const answers = solveSudoku(clues, 2);
      assert.equal(answers.length, 1);
      const [grid] = answers;
      assert.ok(clues.every((n, i) => !n || n === grid[i]));
      for (let i = 0; i < 9; i++) {
        for (const start of [
          j => i * 9 + j, j => j * 9 + i,
          j => Math.floor(i / 3) * 27 + i % 3 * 3 + Math.floor(j / 3) * 9 + j % 3
        ]) {
          assert.equal(Array.from({ length: 9 }, (_, j) => grid[start(j)]).sort().join(""), "123456789");
        }
      }
    }
  });
}

test("미니는 2행 3열 구역과 1~6만 사용하고 답이 하나다", () => {
  const grid = Array(36).fill(0);
  grid[0] = 6;
  const notes = candidateNotes(grid);
  assert.equal(notes[8], "12345");
  assert.equal(notes[13], "123456");
  for (let i = 0; i < 10; i++) {
    const clues = generatePuzzle("mini");
    assert.equal(clues.length, 36);
    const answers = solveSudoku(clues, 2);
    assert.equal(answers.length, 1);
    assert.deepEqual(completedUnits(answers[0], answers[0], 0)[2], [0, 1, 2, 6, 7, 8]);
  }
});

test("힌트는 오답을 근거로 쓰지 않고 6×6과 9×9의 남은 후보를 설명한다", () => {
  const { explainCell, invalidNotes } = require("./js/puzzle");
  for (const level of ["mini", "easy", "hard"]) {
    const [answer] = solveSudoku(generatePuzzle(level));
    const values = answer.slice();
    values[0] = 0;
    values[1] = answer[0];
    assert.match(explainCell(values, answer, 0), /단일 후보/);
    const notes = values.map(() => "");
    notes[0] = String(answer[0]) + answer[2];
    assert.equal(invalidNotes(values, answer, notes)[0], String(answer[2]));
  }
});
