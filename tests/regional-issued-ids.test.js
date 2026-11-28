import test from "node:test";
import assert from "node:assert/strict";

import { assignRegional, assignState, regionalSheet, regionalSheets } from "../preview/src/presets.js";

// Made-up students only. Derek (Nov 28, 2026): signing up for a more rigorous
// division keeps the issued ID; no one may sign up for a lower division.
const ORDER = ["Algebra I", "Geometry", "Algebra II", "Precalculus", "Calculus"];
const rank = (pile) => ORDER.findIndex((n) => pile.startsWith(n + " Individual"));

test("Quick print Regional menus never offer a lower division", () => {
  for (const d of [1, 2, 3, 4, 5]) {
    const r = assignRegional(`9999001${d}0`, [], []);
    for (const pile of r.allowedPiles) {
      const k = rank(pile);
      if (k < 0) continue; // Statistics is open to any level
      // Chart note ***: Geometry and Algebra II students may take either one.
      const floor = d === 3 ? 1 : d - 1;
      assert.ok(k >= floor, `digit ${d} offered ${pile}`);
    }
  }
});

test("Quick print State menus never offer a lower Individual or topic level", () => {
  const level = { theta: 0, alpha: 1, mu: 2 };
  const own = { 2: 0, 3: 0, 4: 1, 5: 2 };
  for (const d of [2, 3, 4, 5]) {
    const s = assignState(`9999001${d}0`, [], []);
    for (const group of Object.keys(s.topicOptions)) {
      for (const id of s.topicOptions[group]) {
        const m = id.match(/-(theta|alpha|mu)-/);
        if (m) assert.ok(level[m[1]] >= own[d], `digit ${d} offered ${id}`);
      }
    }
  }
});

test("Quick print Regional: a student moved up keeps the ID famat.org issued", () => {
  const id = "999901040";
  const row = { ...assignRegional(id, [], []), id };
  for (const pile of row.allowedPiles) {
    const sheet = regionalSheet({ ...row, pile });
    assert.equal(sheet.id, id, `${pile} printed ${sheet.id}`);
  }
  const sheets = regionalSheets({ ...row, pile: "Calculus Individual" });
  assert.ok(sheets.every((s) => s.id === id));
});
