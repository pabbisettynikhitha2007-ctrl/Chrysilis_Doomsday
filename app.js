import {scenario,plan,dispatch,demand,supplies,priority} from './world.js'
import {createMap} from './map.js'

const $=id=>document.getElementById(id)
const fmt=value=>value.toLocaleString('en-US')
let world=scenario(), selected=null
const map=createMap(select)
function select(i) {
  selected=i
  render()
}
function render() {
  const {nodes,roads}=world
  const {queue,trips,waiting}=plan(world)
  const shelters=nodes.filter(n=>n.beds)
  const sum=(list,get)=>list.reduce((a,n)=>a+get(n),0)
  const atRisk=sum(queue,i=>nodes[i].people)
  const arrived=sum(shelters,n=>n.arrived)
  const beds=sum(shelters,n=>n.beds)-arrived
  $('stats').innerHTML=[['At risk',atRisk],['Free beds',beds],['Evacuated',arrived]]
    .map(([label,value])=>`<div><small>${label.toUpperCase()}</small><b>${fmt(value)}</b></div>`).join('')
  $('queue').innerHTML=queue.map((id,i)=>{
    const n=nodes[id]
    const targets=trips.filter(t=>t.from===id).map(t=>nodes[t.to].name)
    return `<button class="row ${selected===id?'active':''}" data-site="${id}">
      <span class="rank">0${i+1}</span><span><b>${n.name}</b><em>${targets.join(' + ')||'Awaiting space'}</em></span>
      <strong>${fmt(n.people)}</strong></button>`
  }).join('') || '<em>All critical regions evacuated.</em>'
  for(const button of $('queue').children) {
    if(button.dataset.site) button.onclick=()=>select(Number(button.dataset.site))
  }
  const forecast=structuredClone(world)
  dispatch(forecast)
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
        ...(queue.includes(selected)?[`Priority score ${priority(site)}/100`]:[]),
        ...trips.filter(t=>t.from===selected).map(t=>`${fmt(t.count)} via ${t.path.slice(1).map(i=>nodes[i].name).join(' → ')} · ${t.time} min`)]
    detail.innerHTML=`<button aria-label="Close">×</button><b>${site.name}</b><br>${info.join('<br>')}`
    detail.firstChild.onclick=()=>select(null)
  }
  $('status').textContent=waiting?`${fmt(waiting)} waiting for a route or bed. ${fmt(atRisk-waiting)} assigned.`:
    trips.length?`${fmt(atRisk)} assigned across ${trips.length} routes. ${roads[0].closed?'Haven road closed. Detours active.':''}`:
    `Evacuation complete. ${fmt(arrived)} sheltered. Select a shelter to inspect supplies.`
  $('road').textContent=roads[0].closed?'Reopen Haven road':'Block Haven road'
  $('run').disabled=!trips.length
  $('event').disabled=nodes.every(n=>n.beds || n.risk>=70)
  map(world,trips,selected)
}
$('road').onclick=()=>{
  world.roads[0].closed=!world.roads[0].closed
  select(0)
}
$('event').onclick=()=>{
  const id=[5,4,3,6,7].find(i=>world.nodes[i].risk<70)
  world.nodes[id].risk=98
  select(id)
}
$('run').onclick=()=>{
  dispatch(world)
  select(8)
}
$('reset').onclick=()=>{
  world=scenario()
  $('home').click()
  select(null)
}
render()
