const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePuzzle, solveSudoku } = require("./js/puzzle");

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

for (const level of ["easy", "medium", "hard"]) {
  test(level + " 30판의 단서와 유일한 정답을 검사한다", () => {
    for (let trial = 0; trial < 30; trial++) {
      const clues = generatePuzzle(level);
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
