// Coordinates in map units, risk and urgency on a 0–100 scale.
export function scenario() {
  const regions = [
    ['New York', -3.9, 0, 2500, 94, 88],
    ['Sokovia', 0, -3.4, 1100, 82, 71],
    ['Madripoor', 3.8, 0, 850, 76, 65],
    ['Latveria', -5, -3, 640, 32, 24],
    ['Kamar-Taj', -1, -.6, 920, 47, 42],
    ['Genosha', -1.2, 3.4, 700, 55, 59],
    ['Xandar', 5, -3, 480, 24, 12],
    ['Knowhere', 5, 3, 520, 39, 27]
  ].map(([name,x,z,people,risk,urgency]) => ({name,x,z,people,initial:people,risk,urgency}))
  // Scenario injury reports are a subset of residents, activated on a strike.
  const injuries=[82,36,21,12,24,18,9,11]
  regions.forEach((region,i)=>region.injuries=injuries[i])
  const shelters = [
    ['Wakanda', -5, 3, 1800],
    ['Asgard', -2.6, -3.5, 1600],
    ['New Asgard', 2, 2.5, 2100]
  ].map(([name,x,z,beds]) => ({name,x,z,beds,arrived:0,stock:[0,0,0]}))
  const roads = [
    [0,8,5],[0,3,4],[3,9,4],[0,4,6],[4,9,5],[4,5,6],[5,8,5],
    [5,10,4],[4,10,7],[1,9,4],[1,4,6],[1,6,7],[6,2,4],[2,10,5],
    [2,7,5],[7,10,4],[4,2,8]
  ].map(([a,b,time]) => ({a,b,time,closed:false}))
  const teams=['🦅 Falcon','Vanguard','Sentinel'].map((name,i)=>({name,location:8+i,available:true}))
  const heroes=[
    ['🛡️ Captain America',8],
    ['⚡ Thor',9],
    ['🕷️ Spider-Man',10],
    ['🚀 Iron Man',8],
    ['🌀 Doctor Strange',10]
  ].map(([name,base])=>({name,base,zone:null,rescued:0,flight:0}))
  return {nodes:[...regions,...shelters], roads, teams, heroes, reserve:[3600,760,2100], relief:true}
}
export const critical = node => node.risk >= 70
export const priority = node => Math.round(.5*node.risk + .3*node.urgency + 20*node.people/2500)

function paths({nodes,roads}, start) {
  const pending = new Set(nodes.keys())
  const routes = nodes.map(()=>({time:Infinity,path:[]}))
  routes[start] = {time:0,path:[start]}
  while (pending.size) {
    const next = [...pending].sort((a,b)=>routes[a].time-routes[b].time)[0]
    pending.delete(next)
    if (!Number.isFinite(routes[next].time)) break
    for (const {a,b,time,closed} of roads) {
      if (closed || (a!==next && b!==next)) continue
      const dest = next===a ? b : a
      if (critical(nodes[dest]) || nodes[dest].unsafe) continue
      const cost = routes[next].time + time
      if (cost < routes[dest].time) routes[dest] = {time:cost,path:[...routes[next].path,dest]}
    }
  }
  return routes
}

export function nearby(world,id,forecast) {
  const routes=paths(world,id)
  return forecast.nodes.flatMap((node,i)=>{
    const free=node.beds-node.arrived
    if(!free || !routes[i].path.length) return []
    return [{name:node.name,free,time:routes[i].time}]
  }).sort((a,b)=>a.time-b.time)
}

// Alert the closest available field team when a zone becomes an active crisis.
export function nearestSquad(world,zone) {
  const routes=paths(world,zone)
  return world.teams
    .filter(team=>team.available && Number.isFinite(routes[team.location].time))
    .map(team=>({team,time:routes[team.location].time}))
    .sort((a,b)=>a.time-b.time)[0] ?? null
}

export function collapseShelter(world,id) {
  const shelter=world.nodes[id]
  if(!shelter?.beds || shelter.unsafe) return false
  shelter.unsafe=true
  shelter.risk=100
  shelter.incursion=0
  shelter.people=shelter.arrived
  shelter.initial=shelter.arrived
  shelter.arrived=0
  shelter.beds=0
  const routes=paths(world,id)
  const alternate=world.nodes.flatMap((node,i)=>node.beds && Number.isFinite(routes[i].time)?[{i,time:routes[i].time}]:[])
    .sort((a,b)=>a.time-b.time)[0]
  for(const team of world.teams) if(team.location===id && alternate) team.location=alternate.i
  for(const hero of world.heroes) if(hero.base===id && alternate) hero.base=alternate.i
  return true
}

export function plan(world) {
  const {nodes} = world
  const free = nodes.map(n=>n.beds-n.arrived)
  const queue = [...nodes.keys()].filter(i=>critical(nodes[i]) && nodes[i].people)
    .sort((a,b)=>priority(nodes[b])-priority(nodes[a]))
  const trips = []
  let waiting = 0
  for (const from of queue) {
    let left = nodes[from].people
    const routes = paths(world,from)
    const destinations = [...nodes.keys()].filter(i=>free[i]>0 && routes[i].path.length)
      .sort((a,b)=>routes[a].time-routes[b].time)
    for (const to of destinations) {
      if (!left) break
      const count = Math.min(left,free[to])
      trips.push({from,to,count,...routes[to]})
      free[to]-=count
      left-=count
    }
    waiting+=left
  }
  const available=world.teams.filter(t=>t.available)
  const assignments=new Map()
  for(const trip of trips) {
    if(!available.length) break
    if(assignments.has(trip.from)) continue
    const routes=paths(world,trip.from)
    const index=available.findIndex(team=>Number.isFinite(routes[team.location].time))
    if(index>=0) assignments.set(trip.from,available.splice(index,1)[0])
  }
  const active=trips.filter(t=>assignments.has(t.from))
  for(const t of trips) if(!assignments.has(t.from)) waiting+=t.count
  return {queue,trips:active,waiting,assignments}
}

export const supplies = ['Food packs','Med kits','Power cells']
export function debrief(world) {
  const zones=world.nodes.filter(critical)
  const shelters=world.nodes.filter(n=>n.beds)
  const safe=shelters.reduce((total,n)=>total+n.arrived,0)
  const assisted=world.heroes.reduce((total,h)=>total+h.rescued,0)
  return {
    zones,safe,teamOnly:safe-assisted,
    saved:zones.filter(n=>!n.people).length,
    waiting:zones.reduce((total,n)=>total+n.people,0),
    injured:zones.reduce((total,n)=>total+n.injuries,0),
    used:supplies.map((_,i)=>shelters.reduce((total,n)=>total+n.stock[i],0))
  }
}

export function demand(n) {
  return [n.arrived,Math.ceil(n.arrived/5),Math.ceil(n.arrived/2)]
}

export function canReach(world,hero,zone) {
  return Number.isFinite(paths(world,zone)[hero.base].time)
}

export function heroStatus(world,hero,zone,orders) {
  if(hero.zone!==null) return (hero.flight?'En route to ':'Assigned to ')+world.nodes[hero.zone].name
  if(zone===null) return 'No active rescue'
  if(world.heroes.some(h=>h.zone===zone)) return 'Zone covered'
  if(!orders.assignments.has(zone)) return 'Awaiting team or route'
  if(!canReach(world,hero,zone)) return 'Base cut off'
  return 'Available'
}

// Compress the remaining schedule around the current instant. Walkers keep their position.
export function assist(mission,hero) {
  const zone=hero.zone
  for(const group of mission.groups) {
    if(group.trip.from!==zone || group.arrived) continue
    group.start=mission.elapsed+(group.start-mission.elapsed)/2
    group.end=mission.elapsed+(group.end-mission.elapsed)/2
    group.speed=2
    group.escort=hero
  }
  mission.duration=Math.max(...mission.groups.map(g=>g.end))
}

// One walker represents up to 100 people. Times are in simulation minutes.
export function mobilize(world) {
  const orders = plan(world)
  const groups = []
  for (const trip of orders.trips) {
    const legs = trip.path.slice(1).map((b,i)=>{
      const a = trip.path[i]
      const road = world.roads.find(r=>(r.a===a && r.b===b)||(r.a===b && r.b===a))
      return {a,b,time:road.time}
    })
    for (let offset=0;offset<trip.count;offset+=100) {
      const start=offset/100*.48
      groups.push({trip,legs,start,end:start+trip.time,count:Math.min(100,trip.count-offset)})
    }
  }
  const mission={...orders,groups,elapsed:0,paused:false,duration:Math.max(0,...groups.map(g=>g.end))}
  for(const hero of world.heroes) if(orders.assignments.has(hero.zone) && !hero.flight) assist(mission,hero)
  return mission
}

export function advance(world,mission,minutes) {
  mission.elapsed=Math.min(mission.duration,mission.elapsed+minutes)
  for (const group of mission.groups) {
    if (!group.departed && mission.elapsed>=group.start) {
      world.nodes[group.trip.from].people-=group.count
      group.departed=true
    }
    if (!group.arrived && mission.elapsed>=group.end) {
      world.nodes[group.trip.to].arrived+=group.count
      if(group.escort) group.escort.rescued+=group.count
      group.arrived=true
    }
  }
  if (mission.elapsed===mission.duration) allocate(world)
}

export function dispatch(world) {
  for (const {from,to,count} of plan(world).trips) {
    world.nodes[from].people-=count
    world.nodes[to].arrived+=count
  }
  allocate(world)
}

export function allocate(world) {
  const shelters = world.nodes.filter(n=>n.beds)
  // Give each shelter the same fraction of outstanding demand, rounding by largest remainder.
  supplies.forEach((_,k)=>{
    const needs = shelters.map(n=>demand(n)[k]-n.stock[k])
    const total = needs.reduce((a,b)=>a+b,0)
    if (!total) return
    const amount = Math.min(total,world.reserve[k])
    const shares = needs.map(need=>need*amount/total)
    let extras = amount
    shares.forEach((value,i)=>{
      shelters[i].stock[k]+=Math.floor(value)
      extras-=Math.floor(value)
    })
    const order = [...shares.keys()].sort((a,b)=>shares[b]%1-shares[a]%1)
    for (const i of order.slice(0,extras)) shelters[i].stock[k]++
    world.reserve[k]-=amount
  })
}
