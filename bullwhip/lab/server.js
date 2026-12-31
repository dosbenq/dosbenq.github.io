// Runs games for AI players. Every seat has a private key. Orders are appended to lab/runs/moves.jsonl
// and replayed on restart. Usage: node lab/server.js lab/runs/plan.json
import http from "node:http";
import fs from "node:fs";
import { newGame, openWeek, closeWeek, rule, onOrder, SEATS } from "../engine.js";
import { TEAMS } from "../teams.js";
import { SCENARIOS } from "../scenarios.js";

const planFile = process.argv[2], LOG = "lab/runs/moves.jsonl";
const games = new Map(), keys = new Map();

function load() {
  for (const p of JSON.parse(fs.readFileSync(planFile))) {
    if (games.has(p.id)) continue;
    const sc = SCENARIOS[p.scenario], team = TEAMS.find(t => t.name === sc.crew);
    const G = { ...p, g: newGame(sc.demand), hands: {}, bots: team.players.map(rule) };
    openWeek(G.g); games.set(p.id, G);
    p.seats.forEach(s => keys.set(p.keys[s], { G, s }));
  }
}
const ended = G => G.g.log.length >= G.weeks;

function place(G, s, order) {
  G.hands[s] = order;
  if (G.seats.some(x => G.hands[x] == null)) return;
  // Rule players decide only when the week closes, so their forecasts advance once a week.
  const all = SEATS.map((_, i) => G.seats.includes(i) ? G.hands[i] : G.bots[i](G.g, i));
  closeWeek(G.g, all); G.hands = {};
  if (!ended(G)) openWeek(G.g);
}

function desk(G, s) {
  const g = G.g, L = g.log;
  if (ended(G)) return `THE GAME IS OVER after week ${G.weeks}. Your total cost: $${g.cost[s].toFixed(2)}.\n`;
  const from = s ? SEATS[s - 1].toLowerCase() : "customers";
  const hist = L.slice(-8).map(l => `  ${l.week} | ${l.seen[s]} | ${l.got[s]} | ${l.inv[s]} | ${l.back[s]} | ${l.orders[s]}`);
  const up = s === 3 ? "Being made" : "On trucks to you";
  const tally = G.tally ? `Total you have ordered but not yet received: ${onOrder(g, s)}\n` : "";
  return `WEEK ${g.week}. You are the ${SEATS[s].toLowerCase()}.
Order received from the ${from} this week: ${g.seen[s]}
Delivery received this week: ${g.got[s]}
Stock on hand now: ${g.inv[s]}   Owed to the ${from} (backlog): ${g.back[s]}
${up}: ${g.near[s]} arriving next week, ${g.far[s]} arriving the week after
${tally}Your cost so far: $${g.cost[s].toFixed(2)}
Your last ${hist.length} weeks (week | order received | delivery received | stock | owed | you ordered)
${hist.join("\n") || "  none yet"}
How much do you order this week?
`;
}

load();
if (fs.existsSync(LOG)) {
  for (const line of fs.readFileSync(LOG, "utf8").split("\n")) {
    if (!line) continue;
    const r = JSON.parse(line), G = games.get(r.id);
    if (G) place(G, r.seat, r.order);
  }
}
const nap = ms => new Promise(r => setTimeout(r, ms));

http.createServer(async (q, a) => {
  const send = t => a.end(t), u = new URL(q.url, "http://x");
  if (u.pathname === "/load") { load(); return send("ok\n"); }
  if (u.pathname === "/status") {
    return send([...games.values()].map(G => `${G.id} ${G.g.log.length}/${G.weeks} ${G.g.cost.map(Math.round)}`).join("\n") + "\n");
  }
  const k = keys.get(u.searchParams.get("key"));
  if (!k) return send("Unknown key.\n");
  const { G, s } = k, raw = u.searchParams.get("order");
  if (raw && !ended(G) && G.hands[s] == null) {
    if (!/^\d{1,4}$/.test(raw)) return send("The order must be a whole number, 0 or more. Nothing was placed.\n");
    const note = (u.searchParams.get("note") || "").trim().slice(0, 200);
    if (!note) return send("Add a short note saying why. Nothing was placed.\n");
    fs.appendFileSync(LOG, JSON.stringify({ id: G.id, seat: s, week: G.g.week, order: +raw, note, t: Date.now() }) + "\n");
    place(G, s, +raw);
  }
  for (let i = 0; G.hands[s] != null && i < 200; i++) await nap(500);
  send(G.hands[s] != null ? "The other stages have not ordered yet. Run the command with only your key to check again.\n" : desk(G, s));
}).listen(8123, "127.0.0.1");
