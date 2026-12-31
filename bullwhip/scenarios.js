// Three seasons a visitor can play. "crew" is one of Sterman's 1989 teams; the visitor takes one of its seats.
const step = Array.from({ length: 36 }, (_, i) => (i < 4 ? 4 : 8));
export const SCENARIOS = {
  classic: { crew: "Freebeer", demand: step },
  heatwave: { crew: "Grin & Beer It", demand: [4,4,4,4,5,7,10,13,12,8,5,4,4,4,4,4,4,5,4,4,4,4,4,4] },
  ordinary: { crew: "Budweiser", demand: [4,6,3,5,7,4,2,6,8,5,3,6,4,7,5,2,6,5,8,4,3,6,5,4] }
};
