// Coordinates in map units, risk and urgency on a 0–100 scale.
export function scenario() {
  const regions = [
    ['Rift City', -3.9, 0, 2500, 94, 88],
    ['Vesper', 0, -3.4, 1100, 82, 71],
    ['Solace', 3.8, 0, 850, 76, 65],
    ['Westfall', -5, -3, 640, 32, 24],
    ['Meridian', -1, -.6, 920, 47, 42],
    ['Echo Bay', -1.2, 3.4, 700, 55, 59],
    ['Zenith', 5, -3, 480, 24, 12],
    ['Orion', 5, 3, 520, 39, 27]
  ].map(([name,x,z,people,risk,urgency]) => ({name,x,z,people,risk,urgency}))
  const shelters = [
    ['Haven', -5, 3, 1800],
    ['Atlas', -2.6, -3.5, 1600],
    ['Eden', 2, 2.5, 2100]
  ].map(([name,x,z,beds]) => ({name,x,z,beds,arrived:0,stock:[0,0,0]}))
  const roads = [
    [0,8,5],[0,3,4],[3,9,4],[0,4,6],[4,9,5],[4,5,6],[5,8,5],
    [5,10,4],[4,10,7],[1,9,4],[1,4,6],[1,6,7],[6,2,4],[2,10,5],
    [2,7,5],[7,10,4],[4,2,8]
  ].map(([a,b,time]) => ({a,b,time,closed:false}))
  return {nodes:[...regions,...shelters], roads, reserve:[3600,760,2100]}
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
      if (critical(nodes[dest])) continue
      const cost = routes[next].time + time
      if (cost < routes[dest].time) routes[dest] = {time:cost,path:[...routes[next].path,dest]}
    }
  }
  return routes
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
  return {queue,trips,waiting}
}

export const supplies = ['Food packs','Med kits','Power cells']
export function demand(n) {
  return [n.arrived,Math.ceil(n.arrived/5),Math.ceil(n.arrived/2)]
}

export function dispatch(world) {
  for (const {from,to,count} of plan(world).trips) {
    world.nodes[from].people-=count
    world.nodes[to].arrived+=count
  }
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
