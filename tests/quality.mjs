import assert from 'node:assert/strict';
import {generateCalcudoku, generateMurdoku, countCalcudokuSolutions} from '../shared/puzzleEngine.js';
for (const year of [7,8,9]) {
  let max=0, duplicates=0;
  for(let i=0;i<365;i++){
    const date=new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10);
    const grid=generateCalcudoku(date,year);
    const given=grid.cages.filter(c=>c.cells.length===1).length;
    max=Math.max(max,given);
    assert(given<=grid.size);
    assert.equal(countCalcudokuSolutions(grid.size,grid.cages,2),1);
    assert.deepEqual(grid,generateCalcudoku(date,year));
    const plan=generateMurdoku(date,year);
    assert(plan.roomGrid.flat().every(id => plan.rooms[id]));
    for(const obj of plan.objects){
      if(plan.objects.filter(o=>o.name===obj.name).length<2)continue;
      for(const clue of plan.clues){
        if(clue.includes('the '+obj.name+'.'))duplicates++;
      }
    }
  }
  assert.equal(duplicates,0);
  console.log({year,dates:365,max,duplicates});
}