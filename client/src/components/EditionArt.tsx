import type {PuzzleType} from '../types';

const inks = {
  equationle: ['#d3ece0','#12634c'], krillion:['#a3e0e8','#125972'],
  target24:['#f6d6cf','#a2303d'], calcudoku:['#e2dcf4','#5d4694'], murdoku:['#f5dfab','#845025']
};
export function EditionArt({id}:{id:PuzzleType}){
 const [paper,ink]=inks[id];
 return <svg viewBox="0 0 300 130" overflow="hidden" aria-hidden="true" style={{width:'100%',height:'100%',display:'block',background:paper,color:ink}}>
  <g fill="none" stroke={ink} opacity=".21">
   {Array.from({length:16},(_,i)=><path key={i} d={id==='krillion'?'M-160 '+(20+12*i)+' q70 -20 155 0 t155 0 t155 0 t155 0':'M'+(i*50-270)+' 140l155 -150'}/>)}
  </g>
  <g fill={ink} opacity=".73">{[[38,38],[264,87],[75,110],[220,20]].map(([x,y],i)=><path key={i} transform={'translate('+x+' '+y+')'} d="M0 -7 Q0 0 6 0 Q0 0 0 7 Q0 0 -6 0 Q0 0 0 -7"/>)}</g>
  <ellipse cx="150" cy="111" rx="85" ry="7" fill={ink} opacity=".15"/>
  <g stroke={ink} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
   {id==='equationle'&&<g transform="rotate(-6 150 65)">{['4','×','3','=','1','2'].map((char,i)=>{
     const x=i%3*46+82,y=16+47*Math.floor(i/3);
     return <g key={i}><rect x={x+2} y={y+4} width="40" height="40" rx="6" fill={ink}/><rect x={x} y={y} width="40" height="40" rx="6" fill={i===1?'#ffcf66':i===4?ink:'#fffdf5'}/><text x={x+20} y={y+30} fontSize="29" textAnchor="middle" fontFamily="Georgia" fontWeight="bold" fill={i===4?'white':ink} stroke="none">{char}</text></g>
    })}</g>}
   {id==='krillion'&&<g>
     <path d="M130 54V26q0 -8 8 -8h18v10h-14v26" fill="#f49a3c"/><rect x="118" y="38" width="53" height="23" rx="9" fill="#ffe68d"/>
     <path d="M97 71l-35 -16v38l35 -15" fill="#f7825c"/>
     <rect x="80" y="48" width="137" height="55" rx="28" fill="#ffc24d"/>
     <path d="M85 87q50 16 127 0Q200 105 185 103h-75q-18 0 -25 -16" fill="#ed883e"/>
     {[111,145,181].map(x=><g key={x}><circle cx={x} cy="72" r="13" fill="ivory"/><circle cx={x} cy="72" r="8" fill="#42a9b7"/><path d={'M'+(x-3)+' 70l3 -2'} stroke="white"/></g>)}
     <g fill="none" stroke="white" strokeWidth="2">{[0,1,2,3].map(i=><circle key={i} cx={222+i*10} cy={64-14*i} r={3+i}/>)}</g>
   </g>}
   {id==='target24'&&[-26,0,26].map((angle,i)=><g key={i} transform={'rotate('+angle+' 150 119)'}><rect x="116" y="18" width="68" height="92" rx="8" fill="#fffcf3"/><rect x="121" y="23" width="58" height="82" rx="5" fill={i===2?ink:'none'} strokeWidth="1"/><text x="150" y="77" textAnchor="middle" fill={i===2?'ivory':ink} stroke="none" fontSize="36" fontWeight="bold" fontFamily="Georgia">{[6,4,24][i]}</text></g>)}
   {id==='calcudoku'&&<g transform="rotate(-8 150 65)"><rect x="100" y="15" width="100" height="100" rx="5" fill="#fffdf5"/><path d="M133 15v100m34 -100v100M100 48h100m-100 34h100" strokeDasharray="2 4" strokeWidth="1"/><path d="M167 15v33h-34v34h67m-100 -34h33m0 34v33" fill="none" strokeWidth="3.5"/><g stroke="none" fill={ink} fontWeight="bold"><text x="106" y="30">4+</text><text x="176" y="40" fontSize="23">2</text><text x="109" y="75" fontSize="23">3</text><text x="141" y="98">6×</text></g><path d="M175 97l4 -18 45 -44 12 12 -45 45z" fill="#ffd578"/><path d="M175 97l4 -18 12 13z" fill="#fff9e2"/></g>}
   {id==='murdoku'&&<g><g transform="rotate(-9 140 62)"><rect x="79" y="23" width="121" height="84" rx="3" fill="#fff7da"/><path d="M90 35h98v60H90zm40 0v34H90m40 10v16m29 -60v35h29" fill="none"/><path d="M101 44h18v15h-18zm40 34h9v9h-9z" fill="#d38356"/></g><path d="M201 75l33 30" strokeWidth="12"/><circle cx="179" cy="53" r="34" fill="#ffc34f"/><circle cx="179" cy="53" r="27" fill="#f4fbeb"/><path d="M161 49q3 -12 15 -14" strokeWidth="4" stroke="#fff" fill="none"/><circle cx="179" cy="49" r="6" fill={ink}/><path d="M179 51v12" strokeWidth="6"/></g>}
  </g>
 </svg>
}