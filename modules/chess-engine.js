import {keyFor} from './chess-core.js';

// One UCI search at a time in a dedicated local worker. Reject results from
// cancelled games and include move history for repetition and en passant.
export class Engine {
 constructor(){this.generation=0;this.queue=Promise.resolve();}
 close(){
  this.generation++;
  this.worker?.terminate();this.worker=null;
  this.waiter?.finish(null,new Error('Расчёт отменён'));
  this.queue=Promise.resolve();
 }
 async init(){
  if(this.worker)return;
  const worker=this.worker=new Worker(new URL('../vendor/stockfish/stockfish-19-lite-single.js',import.meta.url));
  worker.onerror=()=>this.waiter?.finish(null,new Error('Не удалось запустить Stockfish'));
  worker.onmessage=({data})=>this.waiter?.receive(String(data));
  await this.request(['uci'],s=>s.trim()==='uciok');
  await this.request(['setoption name Hash value 16','isready'],s=>s.trim()==='readyok');
 }
 request(commands,accept){
  return new Promise((resolve,reject)=>{
   const finish=(answer,error)=>{
    if(this.waiter?.finish!==finish)return;
    clearTimeout(timeout);this.waiter=null;
    if(error)reject(error);else resolve(answer);
   };
   const timeout=setTimeout(()=>finish(null,new Error('Stockfish не ответил')),20000);
   this.waiter={finish,receive:s=>{if(accept(s))finish(s);}};
   for(const cmd of commands)this.worker.postMessage(cmd);
  });
 }
 search(game,ply,level=3,analysis=false){
  const key=keyFor(game,ply),moves=game.moves.slice(0,ply);
  const gen=this.generation;
  const run=async()=>{
   if(gen!==this.generation)throw Error('Расчёт отменён');
   await this.init();
   if(gen!==this.generation)throw Error('Расчёт отменён');
   const skill=[0,5,12,20][level]??20;
   const limit=analysis?'depth 13 movetime 480':['depth 5 movetime 200','depth 9 movetime 380','depth 13 movetime 750','depth 19 movetime 1600'][level];
   const setup=this.gameId===game.id?[]:['ucinewgame'];
   this.gameId=game.id;
   const ready=[...setup,'setoption name Skill Level value '+skill,'isready'];
   await this.request(ready,s=>s.trim()==='readyok');
   if(gen!==this.generation)throw Error('Расчёт отменён');
   let cp=null,pv=[];
   const answer=await this.request(['position startpos'+(moves.length?' moves '+moves.join(' '):''),'go '+limit],s=>{
    const score=s.match(/score (cp|mate) (-?\d+)/),line=s.match(/ pv (.+)/);
    if(score&&line&&!/multipv (?!1 )\d+/.test(s)){
     cp=score[1]==='mate'?Math.sign(+score[2])*10000:+score[2];
     pv=line[1].trim().split(/\s+/).slice(0,5);
    }
    return /^bestmove /.test(s);
   });
   const best=answer.split(/\s+/)[1];
   if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best))throw Error('Нет допустимого хода');
   return {key,cp,best,line:pv[0]===best?pv:[best]};
  };
  const task=this.queue.then(run);
  this.queue=task.catch(()=>{if(gen===this.generation)this.close();});
  return task;
 }
}
