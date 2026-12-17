// Read only the fixed, bundled sticker archive; never write files or execute ZIP content.
const LIMIT=4*1024*1024;
const table=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(bytes){let n=0xffffffff;for(const b of bytes)n=table[(n^b)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
async function inflate(bytes,size){
 if(typeof DecompressionStream!=='function')throw Error('Браузер не поддерживает распаковку ZIP.');
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
 const out=new Uint8Array(size);let offset=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>size)throw Error('Неверный размер GIF');out.set(value,offset);offset+=value.length;}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(offset!==size)throw Error('Неполный GIF');return out;
}
export async function readStickerZip(buffer,matchFile,expectedIds){
 const bytes=new Uint8Array(buffer),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),len=bytes.length;
 const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 if(len<22||len>8*1024*1024)throw Error('Неверный размер архива.');
 let end=-1;for(let i=len-22;i>=Math.max(0,len-65557);i--){if(u32(i)===0x06054b50&&i+22+u16(i+20)===len){end=i;break;}}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('Неверный ZIP.');
 const count=u16(end+10),start=u32(end+16),size=u32(end+12);
 if(count>100||start+size>end)throw Error('Повреждён каталог ZIP.');
 const allowed=new Set(expectedIds),result=new Map();let total=0,pos=start;
 for(let i=0;i<count;i++){
  if(pos+46>start+size||u32(pos)!==0x02014b50)throw Error('Повреждена запись ZIP.');
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),compressed=u32(pos+20),plain=u32(pos+24),nameLen=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),local=u32(pos+42);
  const next=pos+46+nameLen+extra+comment;if(next>start+size)throw Error('Повреждено имя ZIP.');
  const name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+nameLen));pos=next;
  if(!/\.gif$/i.test(name))continue;
  const id=matchFile(name.split('/').at(-1));if(!allowed.has(id))continue;
  if(result.has(id)||flags&1||![0,8].includes(method)||plain<6||plain>LIMIT||total+plain>16*1024*1024)throw Error('Недопустимый GIF в архиве: '+name);
  if(local+30>start||u32(local)!==0x04034b50||u16(local+8)!==method)throw Error('Повреждён заголовок GIF.');
  const off=local+30+u16(local+26)+u16(local+28);if(off+compressed>start)throw Error('Повреждены данные GIF.');
  const raw=bytes.subarray(off,off+compressed),gif=method===0?raw:await inflate(raw,plain);
  if(gif.length!==plain||crc32(gif)!==crc)throw Error('Контрольная сумма GIF не совпадает: '+name);
  result.set(id,gif);total+=plain;
 }
 if(result.size!==allowed.size)throw Error('В архиве отсутствуют стикеры: '+[...allowed].filter(id=>!result.has(id)).join(', '));
 return result;
}
