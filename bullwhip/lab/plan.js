// Adds games to lab/runs/plan.json.
// node lab/plan.js solo <model> <scenario> <seat> <copies>
// node lab/plan.js chain <model> <plain|tally> <copies>
import fs from "node:fs";
import crypto from "node:crypto";

const FILE = "lab/runs/plan.json";
const plan = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : [];
const [kind, model, a, b, c] = process.argv.slice(2);

function add(id, o) {
  if (plan.some(p => p.id === id)) return;
  const keys = {};
  for (const s of o.seats) keys[s] = crypto.randomBytes(4).toString("hex");
  plan.push({ id, kind, model, ...o, keys });
  for (const s of o.seats) console.log(id, s, keys[s]);
}
if (kind === "solo") {
  for (let n = 1; n <= +c; n++) add(`solo-${model}-${a}-${b}-${n}`, { scenario: a, seats: [+b], weeks: 24, tally: false });
}
if (kind === "chain") {
  for (let n = 1; n <= +b; n++) add(`chain-${model}-${a}-${n}`, { scenario: "classic", seats: [0, 1, 2, 3], weeks: 36, tally: a === "tally" });
}
fs.writeFileSync(FILE, JSON.stringify(plan, null, 1));
