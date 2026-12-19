# Project Sanctuary | Operation Doomsday

A S.H.I.E.L.D.-themed crisis simulation for **Avengers Protocol — The Last Sanctuary**. Coordinate rescues from eight regions to three shelters as multiverse incursions cut off roads and strain supplies.

## Run locally

Install Node.js with npm. Tested with Node.js 24.

```sh
npm ci
npm start
```

Open [the command center](http://127.0.0.1:5174). After installation, the app runs locally without API keys or external map services. Reset or reload to restore the starting scenario.

## Command center

An animated eclipse opens the mission. The interactive 3D map shows snow-covered ridges, forests, city blocks and roads. Colored markers distinguish critical regions, watch zones, stable regions and shelters. Cyan roads show planned evacuations. Drag to orbit, scroll or use **+** and **−** to zoom, and use the camera reset to restore the view.

| Panel | What you can do |
| --- | --- |
| Rescue | Track people waiting, moving and safely sheltered by origin. Inspect risk, medical urgency, injury reports, routes, travel times and nearby shelters. |
| Heroes | Select a city, check who can reach it, request support and see each hero’s running rescue count. |
| Teams | Check availability, staging locations, assignments and progress. Contact a unit by simulated radio or change its availability before dispatch. |
| Supplies | Compare projected demand with available food, medical kits and power cells. Inspect deliveries at individual shelters and release emergency reserves. |

### Starting scenario

New York (2,500), Sokovia (1,100) and Madripoor (850) start in critical condition. Latveria, Kamar-Taj, Genosha, Xandar and Knowhere can come under attack. The network has 17 roads and 5,500 beds across Wakanda (1,800), Asgard (1,600) and New Asgard (2,100).

## One-minute demo

1. Enter the command center. Drag to orbit the terrain and scroll to zoom. The map shows Falcon automatically notified for New York and the five-minute route.
2. Click **Collapse primary safe zone**. Wakanda is marked unsafe and removed from routing and the shelter capacity total. The remaining shelters have 3,700 beds for 4,450 people; the planner assigns reachable capacity and reports those still waiting.
3. Open **Heroes**, select New York and request 🕷️ Spider-Man. Watch the marker travel from New Asgard. When it arrives, click **Run evacuation**. Each walking figure represents up to 100 people. Pause to compare people still at risk, moving and sheltered. Resume to see the final deliveries.
4. Select a shelter to inspect occupancy and supplies. The starting evacuees need 4,450 food packs, 890 med kits and 2,225 power cells. The reserve holds 3,600, 760 and 2,100 respectively.
5. Review the automatic **Mission Summary**. Choose **Return to map** to inspect the outcome or **New mission** to reset.
6. For a capacity challenge, reset and launch attacks on Genosha and Kamar-Taj. Demand rises to 6,070 people against 5,500 beds. Watch the next wave deploy automatically and inspect the remaining 570 people waiting for beds.

## Hero support

Choose 🛡️ Captain America, ⚡ Thor, 🕷️ Spider-Man, 🚀 Iron Man or 🌀 Doctor Strange. Availability depends on the hero’s existing assignment, a reachable path from their base and a rescue team assigned to the zone. Each zone can receive one hero, and each hero can cover one zone per wave.

Request help before dispatch or during a wave. Recall is available before dispatch. The emoji marker flies to the assigned city, where support doubles the speed of the remaining evacuation. The hero earns credit only for groups that arrive after support begins. Rescue counts persist across waves until reset.

## Command roles

- **Captain America** coordinates Falcon, Vanguard and Sentinel across rescue waves. In Teams, stand down or activate units before dispatch. Available teams take the highest-priority reachable assignments. Contact returns a simulated radio response. Progress counts arrivals per team.
- **Nick Fury** directs logistics. Open Supplies to compare demand with deliveries and release a one-time cache of 1,000 food packs, 300 medical kits and 600 power cells.
- **Live attacks** start with **Launch attack** on the chosen target. Two worlds collide above the city, followed by a shockwave, fire and smoke. Strikes damage buildings and raise a selected region's risk to 98. During dispatch, active corridors are protected from selection. Newly critical regions enter the next available wave.
- **Automatic rescue alert** identifies the nearest available field team by open-road travel time when the command center opens and whenever a strike creates a new crisis. The simulation displays the squad and ETA on the map and logs the alert in simulated team radio.
- **Sanctuary collapse** uses **Collapse primary safe zone** to declare Wakanda unsafe. The map marks it red, removes its beds and routes, relocates its staged team to the nearest remaining shelter, then replans evacuations and redistributes supplies within remaining limits. A live comparison shows original versus revised assigned population and bed capacity, including people left without shelter. Any people already sheltered in Wakanda return to the rescue queue.
- **Map labels** show residents remaining in regions and open beds in shelters. Select a region to compare nearby reachable shelters by travel time. During dispatch, recommendations account for incoming reservations.

## How decisions work

- **Priority.** Regions enter the queue at risk 70 or above. Scores combine risk (50%), medical urgency (30%) and population relative to 2,500 (20%).
- **Routing.** Dijkstra’s algorithm finds shortest travel times across open roads, excluding critical transit regions. The planner reserves reachable beds in priority order and splits groups across shelters as needed. This greedy strategy can leave people waiting when capacity or connectivity is limited.
- **Movement.** Groups leave in staggered waves. Each leg uses its simulated travel time. Routes stay fixed during a run. Change the road before dispatch. Attacks can be launched during a wave.
- **Distribution.** After the last arrival, each shelter gets a proportional share of each supply based on unmet demand. Largest-remainder rounding keeps unit totals exact.

## Mission summary

After the last available wave, an animated report counts up the sheltered population and shows each zone’s evacuation progress, people still waiting, individual hero totals, team-only rescues, delivered supplies and casualties. **View mission summary** reopens it from the dashboard. A partial evacuation is marked incomplete.

In the starting scenario, a full evacuation shelters 4,450 people across all three affected regions. The 139 reported injuries are simulated and can include people who reached safety. The simulation does not track fatalities. Supply totals count delivered units. Hero credits plus team-only rescues equal the sheltered population.

## Implementation

| File | Responsibility |
| --- | --- |
| [world.js](world.js) | Scenario data, priorities, routing, team assignments, hero support, movement, supplies and mission totals |
| [map.js](map.js) | Three.js camera and geometry math, Canvas terrain, buildings, roads, walkers, hero markers and incursion effects |
| [app.js](app.js) | Simulation clock, controls and live counters |
| [index.html](index.html) and [style.css](style.css) | Responsive command center, opening animation and mission report |
| [server.js](server.js) | Local Node.js HTTP server |

The map connects Marvel locations across a fictional multiverse. Geography, travel times, populations, risk scores and supplies are simulated for the hackathon.
