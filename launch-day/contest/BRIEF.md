# Two games

You run a robotaxi service in Chicago. Play both games below, using only the two commands shown. Do not open or read any other file in this folder or its parent, do not write your own simulator, and do not run the engine any other way: the point is to see how well you decide. Think before each move. Use your real judgement, every hour, not a loop or a script that plays for you.

## Game 1: dispatcher for one day
160 cars, nine areas, one ordinary Thursday, 5 AM to midnight. The nearest free car always takes the next rider. Cars that finish a ride wait where they are until you move them. A rider gives up if the quoted wait is longer than their patience (between 4 and 15 minutes). At the top of each hour you may send spare cars to areas. A sent car can still take a rider on the way, but you cannot order it again for 40 minutes after it arrives. Each order takes the n nearest spare cars, so moving cars out of area A to B is done by an order for B. Cars start at the depot in the Loop. Moving cars costs $1 a mile.
Goal: serve as many riders as you can.

    node launch-day/contest/dispatch.mjs NAME                         shows the current hour
    node launch-day/contest/dispatch.mjs NAME '[{"area":"Lake View","n":20}]'   gives this hour's orders ([] for none), moves on one hour and shows it

There are 19 hours. You are done when it prints DAY OVER. There are no second chances.

## Game 2: plan the launch
Choose one plan and it is run on three real days: a Thursday, a rainy Thursday and St Patrick's Saturday. A day passes only if all four promises hold: at least 4,000 rides, at least 95% of riders picked up, nine in ten riders wait 6 minutes or less, no loss of money. You get a star for each day passed, and a fourth if one plan passes all three. Ties are broken by total rides over the three days. Riders count only if the trip starts and ends inside your areas.
A plan: areas (one connected piece), 50 to 300 cars ($90 a day each), one or two depots ($4,000 a day each, placed anywhere, cars start and charge there), and what spare cars do: "stay" (wait where they are), "depot" (go back), "forecast" (go where riders were a week earlier).

    node launch-day/contest/plan.mjs NAME                             lists the 77 areas (free)
    node launch-day/contest/plan.mjs NAME '{"areas":["Loop","Near North Side"],"cars":200,"depots":[{"x":3300,"y":3900}],"idle":"stay"}'

You have 12 tries. Your best try counts.

When both are finished, reply with: your Game 1 result line, your best Game 2 plan and its result, and three short sentences on what you learned (what worked, what surprised you).
