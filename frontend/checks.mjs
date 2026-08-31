import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rank,solve,parse} from './logic.ts'
const items=JSON.parse(readFileSync('public/catalogue.json'))
test('session exclusion and hard cap',()=>{
 const rows=rank(items,[[items[0].id,-1]],'under £3 without candles')
 assert(rows.length>5&&rows.every(i=>i.price<300&&!/candle/i.test(i.title)&&i.id!==items[0].id))
 assert.equal(parse('under £3.123').error,true)
 assert.equal(solve(rows.slice(0,10),0,2,[],0).length,0)
 assert(solve(rows.slice(0,10),600,2,[],0)[0].cost<=600)
})
