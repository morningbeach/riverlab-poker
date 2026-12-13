const test = require('node:test')
const assert = require('node:assert/strict')
const D = require('../drill'), P = require('../push'), data = require('../equities')
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-7, a + ' vs ' + b)
let seed = 83
const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32

test('enumerated counts cover every legal board, with independent best-of-21 fixtures', () => {
  let legal = 0
  assert.equal(data.boards, 1712304)
  for (const [i,a] of data.pool.entries())
    for (const [j,b] of data.pool.entries()) {
      const cell = data.matrix[i][j]
      if (new Set((a+b).match(/../g)).size < 4) { assert.equal(cell, null); continue }
      legal++
      assert.equal(cell[1], data.matrix[j][i][1])
      assert.equal(cell[0]+cell[1]+data.matrix[j][i][0], data.boards)
    }
  assert.equal(legal, 366)
  assert.deepEqual(data.matrix[0][1], [1399204, 7923])
  assert.deepEqual(data.matrix[9][10], [649971, 708332])
  assert.deepEqual(data.matrix[16][18], [808435, 570800])
})

test('push/fold: posted blind is sunk, tie and unreachable nodes have correct values', () => {
  for (const d of P.depths) {
    const split = D.solve([[0.5]],0,d)
    near(split.attack[0][1],0.5)
    near(split.defend[0][1],1)
    near(split.y[0],1)
    const nuts = D.solve([[1]],0,d)
    near(nuts.attack[0][1],1.5)
    near(nuts.defend[0][1],1-d)
    assert.equal(D.solve([[0]],0,d).defend[0],null)
  }
})

test('800 exact preflop games: independently price both best responses, blockers and all depths', () => {
  for (let n=0;n<800;n++) {
    const d=P.depths[n%4], q=P.deal(n%8<4?'bet':'call',rng,d)
    const r=P.analyze(q), row=P.grade(q,n%2)
    assert.ok(P.valid(row) && row.status==='scored' && row.gap<=1e-8)
    assert.equal(row.additionalBB,n%2 ? d-(q.role==='bet'?0.5:1) : 0)
    const gains=Array(6).fill(0), mass=Array(6).fill(0)
    for (let i=0;i<6;i++) {
      let value=0,count=0
      for(let j=0;j<6;j++) {
        const cell=data.matrix[q.ids.bb[j]][q.ids.btn[i]]
        if(!cell) continue
        count++
        const [wins,ties]=cell
        const call=(wins*2+ties)*d/data.boards-(d-1)
        gains[j]+=r.x[i]*call
        mass[j]+=r.x[i]
        value+=1.5-r.y[j]*call
      }
      near(r.attack[i][0],0)
      near(r.attack[i][1],value/count)
      near(Math.max(value,0),r.x[i]*value)
    }
    for(let j=0;j<6;j++) {
      near(Math.max(gains[j],0),r.y[j]*gains[j])
      if(mass[j]>1e-9)near(r.defend[j][1],gains[j]/mass[j])
      else assert.equal(r.defend[j],null)
    }
    const remixed=P.remix(q,n)
    assert.notDeepEqual(remixed.btn,q.btn)
    assert.deepEqual(P.analyze(remixed),r)
  }
})

test('unsupported depth stays unscored, and trends never mix the two models', () => {
  const q=P.deal('call',rng,8), row=P.grade(q,0)
  const bad=P.grade({...q,depth:17},1)
  assert.equal(bad.status,'unscored')
  assert.equal(bad.loss,null)
  const both=[bad,row,D.grade(D.deal(),1)]
  assert.equal(P.trend(both,7,Date.now(),8).current.n,1)
  assert.equal(D.trend(both).current.n,1)
  assert.equal(P.scenarios(both,7,Date.now(),8)[0].current.n,1)
})

test('post-decision explanations reconcile equity, fold probability and EV', () => {
  for (let i=0;i<150;i++) {
    const q=P.deal('mix',rng), r=P.grade(q,1)
    if (q.role==='call') near(r.ev[1],2*q.depth*r.showdownEquity-(q.depth-1))
    else near(r.ev[1],1.5*r.foldEquity+(1-r.foldEquity)*(2*q.depth*r.showdownEquity-q.bet))
  }
})

test('all 366 oriented counts match the independently verified matrix', () => {
  const hash = require('node:crypto').createHash('sha256')
  assert.equal(hash.update(JSON.stringify(data.matrix)).digest('hex'),
    '95e959188d565a68d86a0b9b7cebd904402162a99f76f2dd0267855bf00be470')
})
