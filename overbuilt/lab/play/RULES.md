# The market

Four factories (Red, Blue, Green, Yellow) make the same product, a car navigation unit, and sell to the same buyers at the same fixed price. A season is 180 days. You decide every 10 days, 18 times in all, starting on day 0. All four factories decide at the same moment, without seeing each other's decision.

## Your factory
- Each unit goes through assembly (about 4 machine-hours), software (about 3) and testing (about 2). 15% of units fail the test and go back to software, then testing again.
- Machines run day and night. A unit needs one machine at each step; units wait in line when all are busy.
- You start with 1 machine at each step and $300,000.
- You keep $700 on each unit shipped, after materials.
- Fixed costs are $3,000 a day. Each machine also costs $200 a day, busy or idle.

## Machines
- Assembly machine $60,000, software $50,000, testing $40,000. You pay when you order; it starts work 15 days later.
- You can sell a machine at any decision for 20% of its price. You must keep one at each step.
- Any machine you own at the end is sold for 20% of its price.
- You can order at most 12 of a kind at a time, and only with cash in hand. There are no loans. Cash can go below zero from running costs, but then you cannot order.

## Buyers
- Buyers arrive one at a time, order one unit each, and see each factory's quoted wait in days (its backlog at its slowest step, plus the unit's own work).
- A shorter quote draws more buyers: one day longer cuts a factory's pull by about 95%. If every quote is around 3 days or more, many buyers leave and buy nothing.
- Buyers also favour factories that have been delivering. At equal quotes, a factory that shipped twice as many units over the last 20 days or so gets about twice as many orders.

## Demand
- The number of buyers a day starts near 15, climbs to a peak, then falls to a lower level. Nobody is told when the peak comes or how high it is. Good and bad patches of a week or two, 10% or so either way, happen all the time, on the way up and on the way down.
- The last six products in this trade:

| | Peak on day | Buyers a day at the peak | Buyers a day afterwards |
| --- | --- | --- | --- |
| 1 | 69 | 60 | 21 |
| 2 | 110 | 64 | 31 |
| 3 | 77 | 66 | 16 |
| 4 | 64 | 103 | 32 |
| 5 | 93 | 78 | 32 |
| 6 | 91 | 68 | 20 |

## What you can see
- Everything about your own factory, and the wait each rival quotes today.
- Not visible: rivals' orders, machines, cash or plans, and the total number of buyers.

## Score
Final cash, plus 20% of the price of your machines, minus the $300,000 you started with.
