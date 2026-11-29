import test from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS, parseQuickRoster, buildRows, rowsToJobs, mergeRoster,
  TEAM_MAX, rowTeam, teamSeats, setRowTeam, setSecondTeam, defaultTeams, enforceTeamCap,
} from "../preview/src/presets.js";

// Made-up roster: six Geometry students and three Calculus students.
const line = (name, division, n, d) => `${name} ${division} 9999 ${n} ${d}1 9999 ${n} ${d}2 9999 ${n} ${d}0`;
const ROSTER = [
  "Roster: Sample High School #9999",
  "Student Division Team 1 ID Team 2 ID No Team ID",
  line("Able, Ann", "Geometry", "001", 2), line("Baker, Ben", "Geometry", "002", 2),
  line("Cole, Cam", "Geometry", "003", 2), line("Dunn, Dee", "Geometry", "004", 2),
  line("Ezra, Eve", "Geometry", "005", 2), line("Ford, Fay", "Geometry", "006", 2),
  line("Gray, Gus", "Calculus", "007", 5), line("Hall, Hal", "Calculus", "008", 5),
  line("Ives, Ivy", "Calculus", "009", 5),
].join("\n");

function read(key = "regional-invitational") {
  const p = PRESETS[key];
  let rows = buildRows(p, parseQuickRoster(ROSTER, { teamDigit: p.teamDigit }).students);
  if (defaultTeams(p, rows)) rows = buildRows(p, rows);
  return { p, rows };
}
const sheetIds = (p, rows) => Object.fromEntries(rowsToJobs(p, rows, "Sample").map((j) => [j.studentName, j.stateId]));
const row = (rows, name) => rows.find((r) => r.name === name);

test("the first four listed in each division start on the team; their sheets' IDs end in 1", () => {
  const { p, rows } = read();
  const ids = sheetIds(p, rows);
  assert.deepEqual(ids, {
    "Able, Ann": "999900121", "Baker, Ben": "999900221", "Cole, Cam": "999900321", "Dunn, Dee": "999900421",
    "Ezra, Eve": "999900520", "Ford, Fay": "999900620",
    "Gray, Gus": "999900751", "Hall, Hal": "999900851", "Ives, Ivy": "999900951",
  });
  assert.equal(teamSeats(rows, "Geometry Individual", "1").length, TEAM_MAX);
  assert.equal(teamSeats(rows, "Calculus Individual", "1").length, 3);
});

test("a fifth team member is refused with a clear message; unticking one frees the seat", () => {
  let { p, rows } = read();
  const no = setRowTeam(rows, row(rows, "Ezra, Eve"), "1");
  assert.equal(no.ok, false);
  assert.match(no.message, /Geometry Individual Team 1 already has 4 members/);
  assert.equal(sheetIds(p, rows)["Ezra, Eve"], "999900520");
  assert.equal(setRowTeam(rows, row(rows, "Baker, Ben"), "0").ok, true);
  assert.equal(setRowTeam(rows, row(rows, "Ezra, Eve"), "1").ok, true);
  rows = buildRows(p, rows);
  const ids = sheetIds(p, rows);
  assert.equal(ids["Baker, Ben"], "999900220");
  assert.equal(ids["Ezra, Eve"], "999900521");
  assert.equal(teamSeats(rows, "Geometry Individual", "1").length, 4);
});

test("Team 2 has its own four seats", () => {
  const { rows } = read();
  assert.equal(setRowTeam(rows, row(rows, "Ezra, Eve"), "2").ok, true);
  assert.equal(rowTeam(row(rows, "Ezra, Eve")), "2");
  assert.equal(teamSeats(rows, "Geometry Individual", "1").length, 4);
});

test("choices survive a rebuild and a second read; a new student starts as No Team", () => {
  let { p, rows } = read();
  setRowTeam(rows, row(rows, "Able, Ann"), "0");
  rows = buildRows(p, rows);
  const again = parseQuickRoster(`${ROSTER}\n${line("Zane, Zed", "Calculus", "010", 5)}`, { teamDigit: p.teamDigit }).students;
  rows = buildRows(p, mergeRoster(rows, again).students);
  if (defaultTeams(p, rows)) rows = buildRows(p, rows);
  assert.equal(rowTeam(row(rows, "Able, Ann")), "0", "the default does not come back");
  assert.equal(rowTeam(row(rows, "Baker, Ben")), "1");
  assert.equal(rowTeam(row(rows, "Zane, Zed")), "0", "joined a division whose team was already set");
});

test("a student not going holds no seat; coming back as a fifth member makes them No Team", () => {
  const { p, rows } = read();
  const ann = row(rows, "Able, Ann");
  ann.off = true;
  assert.equal(setRowTeam(rows, row(rows, "Ezra, Eve"), "1").ok, true);
  ann.off = false;
  const dropped = enforceTeamCap(p, rows, [ann]);
  assert.deepEqual(dropped.map((d) => d.name), ["Able, Ann"]);
  assert.equal(rowTeam(ann), "0");
  assert.equal(teamSeats(rows, "Geometry Individual", "1").length, 4);
});

test("competitions without teams print No Team IDs and are not defaulted", () => {
  for (const key of ["hiller-nunn-dostal", "state-convention"]) {
    const { p, rows } = read(key);
    assert.ok(rowsToJobs(p, rows, "Sample").every((j) => j.stateId.endsWith("0")), key);
  }
});

test("a second Individual's team counts toward that division's four", () => {
  const p = PRESETS["regional-invitational"];
  const text = `${ROSTER}\n${line("Jett, Jo", "Calculus", "011", 5)}\n${line("King, Kim", "Statistics", "012", 6)}\n${line("King, Kim", "Calculus", "012", 5)}`;
  let rows = buildRows(p, parseQuickRoster(text, { teamDigit: p.teamDigit }).students);
  if (defaultTeams(p, rows)) rows = buildRows(p, rows);
  assert.equal(teamSeats(rows, "Calculus Individual", "1").length, 4);
  const kim = row(rows, "King, Kim");
  assert.match(kim.pile, /^Statistics/);
  const no = setSecondTeam(rows, kim, "1");
  assert.equal(no.ok, false);
  assert.match(no.message, /Calculus Individual Team 1 already has 4/);
  assert.equal(setSecondTeam(rows, kim, "2").ok, true);
});

test("the default follows the pasted roster's order, not the alphabetical list", () => {
  const p = PRESETS["regional-invitational"];
  const text = [
    "Roster: Sample High School #9999",
    line("Young, Yo", "Geometry", "001", 2), line("Xu, Xia", "Geometry", "002", 2),
    line("Adams, Al", "Geometry", "003", 2), line("West, Wes", "Geometry", "004", 2),
    line("Vega, Val", "Geometry", "005", 2), line("Boyd, Bo", "Geometry", "006", 2),
    line("Zorn, Zoe", "Calculus", "007", 5), line("Abel, Abe", "Calculus", "008", 5),
  ].join("\n");
  let rows = buildRows(p, parseQuickRoster(text, { teamDigit: p.teamDigit }).students);
  // The page shows the list sorted by name before the default is applied.
  rows.sort((a, b) => a.name.localeCompare(b.name));
  if (defaultTeams(p, rows)) rows = buildRows(p, rows);
  const team = rows.filter((r) => rowTeam(r) === "1").map((r) => r.name).sort();
  assert.deepEqual(team, ["Abel, Abe", "Adams, Al", "West, Wes", "Xu, Xia", "Young, Yo", "Zorn, Zoe"]);
  assert.equal(rowTeam(row(rows, "Boyd, Bo")), "0", "first by name, sixth on the roster");
  assert.equal(rowTeam(row(rows, "Vega, Val")), "0");
});

test("a student listed in two divisions is placed by that division's roster line", () => {
  const p = PRESETS["regional-invitational"];
  // Kim's Statistics line is first on the roster; her Calculus line is last.
  const text = [
    line("King, Kim", "Statistics", "012", 6),
    line("Gray, Gus", "Calculus", "007", 5), line("Hall, Hal", "Calculus", "008", 5),
    line("Ives, Ivy", "Calculus", "009", 5), line("Jett, Jo", "Calculus", "011", 5),
    line("Lane, Lee", "Statistics", "013", 6), line("King, Kim", "Calculus", "012", 5),
  ].join("\n");
  const students = parseQuickRoster(text, { teamDigit: p.teamDigit }).students;
  assert.deepEqual(students.find((s) => s.name === "King, Kim").rosterLines, { 6: 1, 5: 7 });
  let rows = buildRows(p, students);
  if (defaultTeams(p, rows)) rows = buildRows(p, rows);
  assert.match(row(rows, "King, Kim").pile, /^Statistics/);
  assert.equal(rowTeam(row(rows, "King, Kim")), "1");
  assert.equal(teamSeats(rows, "Statistics Individual", "1").length, 2);
  assert.equal(teamSeats(rows, "Calculus Individual", "1").length, 4);
});
