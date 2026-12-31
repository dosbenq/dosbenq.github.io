// The Beer Distribution Game, following the board protocol in Sterman (1989).
// Each week: 1 receive and advance shipments, 2 fill orders, 3 count stock,
// 4 advance order slips, 5 place new orders.
export const SEATS = ["Retailer", "Wholesaler", "Distributor", "Factory"];
export const HOLD = 0.5, SHORT = 1;

export function newGame(demand) {
  const four = v => [v, v, v, v];
  return {
    week: 0, demand, open: false,
    inv: four(12), back: four(0), cost: four(0),
    near: four(4), far: four(4),        // arriving next week, the week after
    slip: four(4),                      // orders placed last week, not yet seen upstream
    inbox: four(4),                     // order each seat must fill this week
    got: four(4), sent: four(4), orders: four(4), log: []
  };
}

// Steps 1 to 4. Afterwards every seat can see its own desk and must order.
export function openWeek(g) {
  if (g.open) throw new Error("week already open");
  g.week++; g.open = true;
  g.inbox[0] = g.demand[g.week - 1];
  const sent = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    g.got[i] = g.near[i]; g.near[i] = g.far[i]; g.far[i] = 0;
    const have = g.inv[i] + g.got[i], owe = g.back[i] + g.inbox[i];
    sent[i] = Math.min(have, owe);
    g.inv[i] = have - sent[i]; g.back[i] = owe - sent[i];
    g.cost[i] += HOLD * g.inv[i] + SHORT * g.back[i];
  }
  g.sent = sent;
  for (let i = 0; i < 3; i++) g.far[i] = sent[i + 1];
  g.seen = g.inbox.slice();
  for (let i = 1; i < 4; i++) g.inbox[i] = g.slip[i - 1];
  g.far[3] = g.slip[3];                 // the factory brews last week's request
  return g;
}

// Everything seat i has ordered but not received.
export function onOrder(g, i) {
  const road = g.near[i] + g.far[i];
  return i === 3 ? road : road + g.inbox[i + 1] + g.back[i + 1];
}

// Step 5.
export function closeWeek(g, orders) {
  if (!g.open) throw new Error("week not open");
  g.orders = orders.map(o => Math.max(0, Math.round(o)));
  g.slip = g.orders.slice(); g.open = false;
  g.log.push({ week: g.week, inv: g.inv.slice(), back: g.back.slice(), seen: g.seen.slice(),
    got: g.got.slice(), sent: g.sent.slice(), orders: g.orders.slice(), cost: g.cost.slice() });
  return g;
}

// Sterman's ordering rule: forecast + alpha * (S' - stock - beta * on order).
export function rule(p) {
  let expect = 4;
  return (g, i) => {
    expect = p.theta * g.seen[i] + (1 - p.theta) * expect;
    if (!p.alpha) return Math.max(0, Math.round(expect));
    return Math.max(0, Math.round(expect + p.alpha * (p.s - (g.inv[i] - g.back[i]) - p.beta * onOrder(g, i))));
  };
}

export function play(demand, players, weeks = demand.length) {
  const g = newGame(demand);
  for (let w = 0; w < weeks; w++) { openWeek(g); closeWeek(g, players.map((f, i) => f(g, i))); }
  return g;
}
export const total = g => g.cost.reduce((a, b) => a + b, 0);
