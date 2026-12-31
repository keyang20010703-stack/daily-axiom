// Run against a fresh, local Express instance. No remote services.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import worker from '../worker/index.js';
import { PUZZLE_TYPES } from '../shared/puzzleEngine.js';
const db=new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('../worker/schema.sql',import.meta.url),'utf8'));
const DB={prepare(q){return {args:[],bind(...args){this.args=args;return this},first(){return db.prepare(q).get(...this.args)??null},run(){return db.prepare(q).run(...this.args)},all(){return {results:db.prepare(q).all(...this.args)}}}}};
const base='http://127.0.0.1:'+(process.env.PORT || 3060);
for(const date of ['2026-04-05','2026-10-04','2026-12-31']){
 for(const year of [7,8,9]){
  for(const name of PUZZLE_TYPES){
   const url=base+'/api/puzzle/'+name+'?date='+date+'&year='+year;
   const a=await fetch(url),b=await worker.fetch(new Request(url),{DB});
   assert(a.ok&&b.ok);
   const p=await a.json(),q=await b.json();
   assert.deepEqual(p,q);
  }
 }
}
console.log('45 Express / Worker puzzle responses match.');
