import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, parseQuickRoster, buildRows, STATE_TEST_BY_ID, stateSheets } from "../preview/src/presets.js";
import { STATE_TEST_CATALOG } from "../preview/src/catalog.js";
import { idForTest, issuedIdForTest } from "../src/eligibility.js";
import { buildPacket } from "../src/model.js";

// Made-up students in the famat.org roster layout.
const ROSTER = [
  "Roster: Sample High School #9999",
  "Gray, Gus Chi 9999 007 91 9999 007 92 9999 007 90",
  "Hale, Hal Precalculus 9999 008 41 9999 008 42 9999 008 40",
  "Ives, Ivy Statistics 9999 009 61 9999 009 62 9999 009 60",
  "Jett, Jo Geometry 9999 010 21 9999 010 22 9999 010 20",
  "Jett, Jo Statistics 9999 010 61 9999 010 62 9999 010 60",
].join("\n");
const p = PRESETS["state-convention"];
const rows = () => buildRows(p, parseQuickRoster(ROSTER, { teamDigit: p.teamDigit }).students);
const row = (rs, name) => rs.find((r) => r.name === name);
const individual = (division) => STATE_TEST_CATALOG.find((t) => t.group === "individual" && t.division === division);
const ids = (r) => new Set(stateSheets(r).map((s) => s.id));

test("Chi student: Chi Individual, Theta topics to start, any topic offered (Radleigh)", () => {
  const gus = row(rows(), "Gray, Gus");
  assert.match(gus.pile, /Chi/);
  for (const g of ["round_1", "round_2"]) {
    assert.equal(STATE_TEST_BY_ID.get(gus.topicDefaults[g]).division, "theta");
    const d = new Set(gus.topicOptions[g].map((id) => STATE_TEST_BY_ID.get(id).division));
    for (const x of ["theta", "alpha", "mu", "open"]) assert.ok(d.has(x), `${g} offers ${x}`);
  }
  assert.ok(stateSheets(gus).every((s) => s.id[7] === "9"), "Chi digit on all sheets");
});

test("State: changing the Individual never rewrites an ID (Derek, Nov 28)", () => {
  const rs = rows();
  const hal = row(rs, "Hale, Hal");
  hal.pile = individual("mu").name;
  assert.deepEqual([...ids(hal)], [hal.id], "Alpha ID stays as issued on Calculus");
  const ivy = row(rs, "Ives, Ivy");
  for (const d of ["theta", "mu", "statistics"]) {
    ivy.pile = individual(d).name;
    assert.deepEqual([...ids(ivy)], [ivy.id], `Statistics ID stays as issued on ${d}`);
  }
  // Registered in two divisions: each prints its own issued ID.
  const jo = row(rs, "Jett, Jo");
  assert.match(jo.pile, /Statistics/);
  const t = jo.id[8];
  assert.deepEqual([...ids(jo)], [`99990106${t}`]);
  jo.pile = individual("theta").name;
  assert.deepEqual([...ids(jo)], [`99990102${t}`], "their own Geometry ID on Theta");
  jo.pile = individual("alpha").name;
  assert.deepEqual([...ids(jo)], [`99990106${t}`], "no Alpha ID: their usual ID unchanged");
});

test("builder prints the issued ID at State", () => {
  assert.equal(idForTest("999900460", individual("mu"), "state"), "999900460");
  assert.equal(idForTest("999900441", individual("mu"), "state"), "999900441");
  assert.equal(issuedIdForTest(["999900460", "999900450"], individual("mu"), "999900460"), "999900450");
  assert.equal(issuedIdForTest(["999900460"], individual("mu"), "999900460"), "999900460");
  const packet = buildPacket({
    schoolName: "Sample High School",
    records: [{ schoolName: "Sample High School", studentName: "Dunn, Dee", stateId: "999900460",
      registeredIds: ["999900460", "999900450"], tests: ["mu-individual", "round-1-mu-calculus-applications", "round-2-probability"] }],
    profile: "state",
  });
  assert.ok(packet.jobs.length >= 1, JSON.stringify(packet.errors));
  assert.ok(packet.jobs.every((j) => j.stateId === "999900450"), "their issued Calculus ID on every sheet");
});
