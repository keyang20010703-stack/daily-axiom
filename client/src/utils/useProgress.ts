import {useEffect, useRef} from 'react';

// Keep attempts separate across pupils, editions and teacher re-rolls.
// The clock uses wall time so reloading or changing tabs does not pause a speed run.
export function useProgress<T extends Record<string,unknown>>(
 id:string,puzzle:unknown,finished:boolean,state:T,restore:(s:T)=>void,tick:(n:number)=>void
){
 const key='axiom.progress.2:'+id;
 const stamp=JSON.stringify(puzzle);
 const timer=useRef(0);
 const ready=useRef(false);
 const saved=JSON.stringify(state);
 useEffect(()=>{
   if(!puzzle||finished)return;
   ready.current=false;
   timer.current=Date.now();
   try{
     const draft=JSON.parse(localStorage.getItem(key)||'null');
     if(draft?.stamp===stamp && draft.state && Number.isFinite(draft.started)){
       timer.current=draft.started;
       restore(draft.state);
     }
   }catch{ /* Storage is optional on managed devices. */ }
   const update=()=>tick(Math.max(0,Math.floor((Date.now()-timer.current)/1000)));
   update();
   const handle=window.setInterval(update,500);
   return ()=>window.clearInterval(handle);
 },[key,stamp,finished]);
 useEffect(()=>{
   if(!puzzle)return;
   try{
     if(finished){localStorage.removeItem(key);return}
     const save=()=>localStorage.setItem(key,JSON.stringify({stamp,started:timer.current,state}));
     if(ready.current)save();
     else{
       ready.current=true;
       const prior=localStorage.getItem(key);
       if(!prior || JSON.parse(prior).stamp!==stamp)save();
     }
   }catch{ /* No persistent storage. */ }
 },[key,stamp,finished,saved]);
}