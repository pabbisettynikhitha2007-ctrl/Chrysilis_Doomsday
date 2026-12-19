import {scenario,plan,dispatch,demand,supplies,priority,mobilize,advance,nearby,nearestSquad,collapseShelter,allocate,assist,heroStatus,critical,canReach,debrief} from './world.js'
import {createMap} from './map.js'

const $=id=>document.getElementById(id)
const fmt=value=>value.toLocaleString('en-US')
let world=scenario(), selected=null, mission=null, projection=null, collapseComparison=null, lastTick=0
const map=createMap(select)
let attack='New York · Sokovia · Madripoor'
const tabs=document.querySelectorAll('nav button')
function pane(name) {
  for(const tab of tabs) {
    const active=tab.dataset.pane===name
    $(tab.dataset.pane).hidden=!active
    tab.classList.toggle('active',active)
  }
}
for(const tab of tabs) tab.onclick=()=>pane(tab.dataset.pane)
pane('ops')
$('intro').showModal()
$('enter').onclick=()=>{
  $('intro').close()
  window.scrollTo(0,0)
  world.nodes[0].incursion=performance.now()
  notifySquad(0)
}
function notifySquad(zone) {
  const response=nearestSquad(world,zone)
  const message=response
    ? `AUTO DISPATCH · ${response.team.name} notified for ${world.nodes[zone].name} · ${response.time} min route`
    : `AUTO DISPATCH · No available squad can reach ${world.nodes[zone].name}`
  $('dispatchAlert').textContent=message
  $('dispatchAlert').hidden=false
  $('radio').textContent=message+'. Response logged automatically.'
}

function roster(assignments) {
  const {nodes,teams}=world
  const markup=teams.map((team,i)=>{
    const zone=[...assignments.keys()].find(id=>assignments.get(id)===team)
    const busy=mission && zone!==undefined
    const groups=busy?mission.groups.filter(g=>g.trip.from===zone):[]
    const count=groups.reduce((n,g)=>n+g.count,0)
    const done=groups.reduce((n,g)=>n+(g.arrived?g.count:0),0)
    const state=!team.available?'Standby':busy && done<count?'Deployed':busy?'Complete':'Available'
    const task=zone===undefined?'Unassigned':(busy?'Rescue · ':'Proposed · ')+nodes[zone].name
    const location=busy?nodes[zone].name:nodes[team.location].name
    return `<div class="unit"><b>${team.name}</b> · ${state}<em>${location} / ${task}</em>
      ${busy?`<progress value="${done}" max="${count}"></progress> ${done}/${count}`:''}
      <div><button data-call="${i}">Contact</button> <button data-toggle="${i}" ${mission?'disabled':''}>${team.available?'Stand down':'Activate'}</button></div></div>`
  }).join('')
  if($('roster').dataset.last!==markup) {
    $('roster').innerHTML=markup
    $('roster').dataset.last=markup
  }
}
$('roster').onclick=e=>{
  const {call,toggle}=e.target.dataset
  if(call!==undefined) {
    const unit=e.target.closest('.unit')
    $('radio').textContent='Radio reply · '+unit.querySelector('b').textContent+' — '+unit.querySelector('em').textContent+'. Orders received.'
  }
  if(toggle!==undefined && !mission) {
    const team=world.teams[toggle]
    team.available=!team.available
    render()
  }
}
$('drop').onclick=()=>{
  if(!world.relief) return
  world.relief=false
  const cargo=[1000,300,600]
  for(const data of [world,projection].filter(Boolean)) {
    cargo.forEach((value,i)=>data.reserve[i]+=value)
    allocate(data)
  }
  render()
}
let origin=null
function showHeroes(orders) {
  const {heroes,nodes}=world
  const eligible=[...new Set([...orders.queue,...plan(world).queue])].filter(id=>nodes[id].people || mission?.groups.some(g=>g.trip.from===id && !g.arrived))
  if(!eligible.includes(origin)) origin=eligible[0] ?? null
  const options=eligible.map(id=>`<option value="${id}">${nodes[id].name}</option>`).join('')
  if($('origin').dataset.options!==options) {
    $('origin').innerHTML=options || '<option>No active rescue</option>'
    $('origin').dataset.options=options
  }
  if(origin!==null) $('origin').value=origin
  const markup=heroes.map((hero,i)=>{
    const status=heroStatus(world,hero,origin,orders)
    const release=hero.zone!==null && !mission
    return `<div class="line hero"><div><b>${hero.name}</b>
      <em>${nodes[hero.base].name} · ${status}</em>
      <strong class="tally">${fmt(hero.rescued)} rescued</strong></div>
      <button data-hero="${i}" ${status==='Available'||release?'':'disabled'}>${release?'Recall':hero.zone!==null?'Deployed':'Request'}</button></div>`
  }).join('')
  if($('heroesList').dataset.last!==markup) {
    $('heroesList').innerHTML=markup
    $('heroesList').dataset.last=markup
  }
}
$('origin').onchange=()=>{
  origin=Number($('origin').value)
  $('reply').textContent=''
  select(origin)
}
$('heroesList').onclick=e=>{
  const hero=world.heroes[e.target.dataset.hero]
  if(!hero) return
  if(hero.zone!==null && !mission) {
    hero.zone=null
    $('reply').textContent=hero.name+' recalled.'
  } else if(heroStatus(world,hero,origin,mission ?? plan(world))==='Available') {
    hero.zone=origin
    hero.flight=performance.now()
    const destination=origin
    const departure=hero.flight
    const simulation=world
    setTimeout(()=>{
      if(world!==simulation || hero.zone!==destination || hero.flight!==departure) return
      hero.flight=0
      if(mission) assist(mission,hero)
      $('reply').textContent=hero.name+' on site in '+world.nodes[destination].name+'.'
      render()
    },1800)
    selected=null
    if(matchMedia('(max-width:850px)').matches) window.scrollTo(0,0)
    $('reply').textContent=hero.name+' confirmed for '+world.nodes[origin].name+'.'
  }
  render()
}
function select(i) {
  if(i!==null && critical(world.nodes[i])) origin=i
  selected=i
  render()
}
$('queue').onclick=e=>{
  const row=e.target.closest('[data-site]')
  if(row) select(Number(row.dataset.site))
}
function render() {
  const {nodes,roads}=world
  const next=plan(world)
  const {trips,assignments}=mission ?? next
  const queue=mission?[...new Set([...mission.queue,...next.queue])]:next.queue
  const waiting=mission?0:next.waiting
  if(!mission) for(const hero of world.heroes) {
    if(hero.zone!==null && (!assignments.has(hero.zone) || !canReach(world,hero,hero.zone))) {
      hero.zone=null
      $('reply').textContent=hero.name+' recalled after route or team change.'
    }
  }
  showHeroes(mission ?? next)
  roster(assignments)
  $('attack').textContent='⚠  DOOM STRIKE  /  '+attack
  const targets=[5,4,3,6,7].filter(i=>nodes[i].risk<70 && !mission?.trips.some(t=>t.path.includes(i)))
  const options=targets.map(i=>`<option value="${i}">Target · ${nodes[i].name}</option>`).join('')
  if($('target').dataset.options!==options) {
    $('target').innerHTML=options || '<option>No open targets</option>'
    $('target').dataset.options=options
  }
  $('drop').disabled=!world.relief
  $('collapse').disabled=!!mission || !!nodes[8].unsafe
  $('collapse').textContent=nodes[8].unsafe?'Wakanda marked unsafe':'Collapse primary safe zone'
  const comparison=$('comparison')
  comparison.hidden=!collapseComparison
  if(collapseComparison) comparison.innerHTML=`<b>PLAN ADAPTATION · WAKANDA LOST</b><span>Original · ${fmt(collapseComparison.originalPeople)} assigned / ${fmt(collapseComparison.originalBeds)} beds</span><span>Revised · ${fmt(collapseComparison.revisedPeople)} assigned / ${fmt(collapseComparison.revisedBeds)} beds</span><span>${fmt(collapseComparison.waiting)} people still need shelter</span>`
  $('drop').textContent=world.relief?'Release 1,000 food · 300 kits · 600 cells':'Emergency supplies released'
  $('stock').textContent='Reserve · '+world.reserve.map((v,i)=>fmt(v)+' '+supplies[i].toLowerCase()).join(' / ')
  const shelters=nodes.filter(n=>n.beds)
  const sum=(list,get)=>list.reduce((a,n)=>a+get(n),0)
  const moving=mission ? sum(mission.groups,g=>g.departed && !g.arrived?g.count:0) : 0
  const atRisk=sum(queue,i=>nodes[i].people)
  const arrived=sum(shelters,n=>n.arrived)
  const beds=sum(shelters,n=>n.beds)-arrived
  $('stats').innerHTML=[['At risk',atRisk],mission?['Moving',moving]:['Free beds',beds],['Evacuated',arrived]]
    .map(([label,value])=>`<div><small>${label.toUpperCase()}</small><b>${fmt(value)}</b></div>`).join('')
  const origins=[...new Set([...queue,...nodes.flatMap((n,i)=>critical(n)?[i]:[])])]
  const rows=origins.map(id=>{
    const n=nodes[id]
    const transit=mission?sum(mission.groups,g=>g.trip.from===id && g.departed && !g.arrived?g.count:0):0
    const rescued=n.initial-n.people-transit
    const hero=world.heroes.find(h=>h.zone===id)
    const targets=trips.filter(t=>t.from===id).map(t=>nodes[t.to].name)
    const route=targets.join(' + ') || (n.people?'Awaiting dispatch':'Complete')
    return `<button class="row origin ${selected===id?'active':''}" data-site="${id}">
      <span><b>${n.name}</b><strong>${fmt(rescued)} / ${fmt(n.initial)} safe</strong></span>
      <progress value="${rescued}" max="${n.initial}"></progress>
      <span>${fmt(n.people)} waiting · ${fmt(transit)} moving · ${n.risk}% risk</span>
      <em>${assignments.has(id)?assignments.get(id).name+' → ':''}${route}</em>
      ${hero?'<em class="support">'+hero.name+(hero.flight?' · En route':' · 2× speed')+'</em>':''}</button>`
  }).join('')
  if($('queue').dataset.last!==rows) {
    $('queue').innerHTML=rows
    $('queue').dataset.last=rows
  }
  const forecast=projection ?? structuredClone(world)
  if (!projection) dispatch(forecast)
  const planned=forecast.nodes.filter(n=>n.beds)
  $('resources').innerHTML=`<em>${trips.length?'Projected after evacuation':'Delivered'} / required at shelters</em>`+
    supplies.map((name,k)=>{
      const need=sum(planned,n=>demand(n)[k])
      const given=sum(planned,n=>n.stock[k])
      return `<div class="line">${name}<span>${fmt(given)} / ${fmt(need)}</span></div>
        <div class="track"><div style="width:${need?100*given/need:0}%"></div></div>`
    }).join('')
  const site=nodes[selected]
  const detail=$('detail')
  detail.innerHTML=''
  if(site) {
    const target=forecast.nodes[selected]
    const info=site.beds?
      [`${fmt(site.arrived)} / ${fmt(site.beds)} occupied · ${fmt(target.arrived-site.arrived)} incoming`,
        ...supplies.map((s,k)=>`${s} · ${fmt(target.stock[k])} / ${fmt(demand(target)[k])} planned`)]:
      [`${fmt(site.people)} residents · Risk ${site.risk}/100 · Urgency ${site.urgency}/100`,
        ...(critical(site)?[fmt(site.injuries)+' reported injuries']:[]),
        ...(queue.includes(selected)?[`Priority score ${priority(mission?.assignments.has(selected)?mission.original[selected]:site)}/100`]:[]),
        ...trips.filter(t=>t.from===selected).map(t=>`${fmt(t.count)} via ${t.path.slice(1).map(i=>nodes[i].name).join(' → ')} · ${t.time} min`)]
    if(!site.beds) {
      const safe=nearby(world,selected,mission?projection:world)
      info.push('Nearest open shelters · '+(safe.slice(0,2).map(n=>n.name+' ('+n.time+' min, '+fmt(n.free)+' beds)').join(' / ')||'None reachable'))
    }
    detail.innerHTML=`<button aria-label="Close">×</button><b>${site.name}</b><br>${info.join('<br>')}`
    detail.firstChild.onclick=()=>select(null)
  }
  $('progress').hidden=!mission
  $('mapPause').hidden=!mission
  $('mapPause').textContent=mission?.paused?'▷ Resume':'Ⅱ Pause'
  $('road').disabled=!!mission
  $('run').textContent=mission?(mission.paused?'Resume evacuation ▷':'Pause evacuation Ⅱ'):'Run evacuation  →'
  if(mission) {
    const percent=Math.floor(mission.elapsed/mission.duration*100)
    $('progress').querySelector('.line').textContent=`EVACUATION  /  ${percent}% elapsed`
    $('progress').querySelector('.track div').style.width=percent+'%'
  }
  $('status').textContent=mission?`${mission.paused?'Paused':'In transit'} · Each figure represents up to 100 civilians. ${fmt(beds)} beds open.`:waiting?`${fmt(waiting)} waiting for a team, route or bed. ${fmt(atRisk-waiting)} assigned.`:
    trips.length?`${fmt(atRisk)} assigned across ${trips.length} routes. ${roads[0].closed?'NY–Wakanda closed. Detours active.':''}`:
    `Evacuation complete. ${fmt(arrived)} sheltered. Select a shelter to inspect supplies.`
  $('road').textContent=roads[0].closed?'Reopen NY–Wakanda':'Block NY–Wakanda'
  $('summary').hidden=!!mission || !arrived
  $('run').disabled=!trips.length
  $('event').disabled=!targets.length
  map(world,trips,selected,mission)
}
$('road').onclick=()=>{
  world.roads[0].closed=!world.roads[0].closed
  select(0)
}
$('event').onclick=()=>{
  const id=Number($('target').value)
  attack=world.nodes[id].name+(mission?' · Next wave requested':'')
  if(mission) projection.nodes[id].risk=98
  world.nodes[id].risk=98
  world.nodes[id].incursion=performance.now()
  notifySquad(id)
  select(null)
  if(mission) map(world,mission.trips,null,mission,true)
  if(matchMedia('(max-width:850px)').matches) window.scrollTo(0,0)
}
$('collapse').onclick=()=>{
  const original=plan(world)
  const originalBeds=world.nodes.reduce((total,node)=>total+(node.beds||0),0)
  if(mission || !collapseShelter(world,8)) return
  world.nodes[8].incursion=performance.now()
  const revised=plan(world)
  collapseComparison={
    originalPeople:original.trips.reduce((total,trip)=>total+trip.count,0),
    originalBeds,
    revisedPeople:revised.trips.reduce((total,trip)=>total+trip.count,0),
    revisedBeds:world.nodes.reduce((total,node)=>total+(node.beds||0),0),
    waiting:revised.waiting
  }
  attack='SANCTUARY LOST  /  WAKANDA'
  notifySquad(8)
  select(8)
}
$('run').onclick=()=>{
  if(mission) {
    mission.paused=!mission.paused
    lastTick=performance.now()
    render()
    return
  }
  mission=mobilize(world)
  mission.original=structuredClone(world.nodes)
  projection=structuredClone(world)
  dispatch(projection)
  lastTick=performance.now()
  select(null)
  if(matchMedia('(max-width:850px)').matches) window.scrollTo(0,0)
  requestAnimationFrame(tick)
}
$('mapPause').onclick=()=>$('run').click()
function showReport() {
  const totals=debrief(world)
  const row=(label,value)=>`<div class="line"><span>${label}</span><b>${value}</b></div>`
  $('report').classList.toggle('partial',totals.waiting>0)
  $('result').textContent=totals.waiting?'Evacuation incomplete':'Evacuation complete'
  $('score').innerHTML=`<div><b id="savedCount">0</b>Sheltered</div>
    <div><b>${totals.saved} / ${totals.zones.length}</b>Zones evacuated</div>
    <div><b>${fmt(totals.waiting)}</b>Waiting</div>`
  $('outcomes').innerHTML=totals.zones.map(n=>row(
    (n.people?'◷ ':'✓ ')+n.name,fmt(n.initial-n.people)+' / '+fmt(n.initial)
  )).join('')
  $('credits').innerHTML=world.heroes.map(h=>row(h.name,fmt(h.rescued))).join('')+
    row('Rescue teams alone',fmt(totals.teamOnly))
  $('consumed').innerHTML=supplies.map((s,i)=>row(s,fmt(totals.used[i]))).join('')
  $('injuries').innerHTML=row('Reported injuries',fmt(totals.injured))
  $('report').showModal()
  $('report').scrollTop=0
  const counter=$('savedCount')
  const start=performance.now()
  function count(now) {
    const progress=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,Math.max(0,now-start)/1150)
    counter.textContent=fmt(Math.round(totals.safe*(1-(1-progress)**3)))
    if(progress<1 && $('report').open) requestAnimationFrame(count)
  }
  requestAnimationFrame(count)
}
$('summary').onclick=showReport
$('restart').onclick=()=>$('reset').click()
let lastRender=0
function tick(now) {
  if(!mission) return
  if(!mission.paused) {
    advance(world,mission,Math.max(0,Math.min(100,now-lastTick))/850)
    if(mission.elapsed>=mission.duration) {
      for(const trip of mission.trips) mission.assignments.get(trip.from).location=trip.to
      attack=attack.replace(' · Next wave requested','')
      for(const hero of world.heroes) hero.zone=null
      $('reply').textContent='Wave complete. Heroes available for reassignment.'
      mission=null
      projection=null
      select(null)
      if(plan(world).trips.length) $('run').click()
      else showReport()
      return
    }
    if(now-lastRender>250) {
      render()
      lastRender=now
    }
  }
  lastTick=now
  requestAnimationFrame(tick)
}
$('reset').onclick=()=>{
  mission=null
  projection=null
  world=scenario()
  collapseComparison=null
  origin=null
  $('reply').textContent=''
  $('dispatchAlert').hidden=true
  attack='New York · Sokovia · Madripoor'
  pane('ops')
  $('radio').textContent='Simulated team radio online.'
  $('home').click()
  select(null)
  notifySquad(0)
}
render()
