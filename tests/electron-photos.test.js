import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {planElectronPhoto} from '../modules/electron-photos.js';

async function serverFor(t,routes,{status=200,error}={}){
 const settings={model:'flux-1-kontext-pro',apiKey:'fake-test-credential'};
 const calls=[];
 const server=http.createServer(async(req,res)=>{
  const chunks=[];
  for await(const part of req)chunks.push(part);
  const body=Buffer.concat(chunks).toString('latin1');
  calls.push({path:req.url,method:req.method,auth:req.headers.authorization,body,encoding:req.headers['content-type']});
  res.setHeader('content-type','application/json');
  if(req.url==='/v1/models')res.end(JSON.stringify({data:[{id:settings.model,endpoints:routes}]}));
  else{
   res.statusCode=status;
   res.end(JSON.stringify(error??{data:[{b64_json:'aW1hZ2U='}]}));
  }
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
 return {settings,calls,url:'http://127.0.0.1:'+server.address().port+'/v1'};
}

test('scene sends minimal JSON to the listed generation endpoint',async t=>{
 const {settings,calls,url}=await serverFor(t,['/v1/images/generations','/v1/images/edits']);
 const generate=await planElectronPhoto(settings,url,false);
 assert.equal(await generate({prompt:'scene',references:[]}), 'data:image/png;base64,aW1hZ2U=');
 assert.deepEqual(calls.map(c=>c.path),['/v1/images/generations']);
 assert.deepEqual(JSON.parse(calls[0].body),{model:settings.model,prompt:'scene',response_format:'b64_json'});
 assert.ok(calls.every(c=>c.auth==='Bearer '+settings.apiKey));
});

test('edit-only model gets an actual multipart image for a scene, with no portrait',async t=>{
 const {settings,calls,url}=await serverFor(t,['/v1/images/edits']);
 settings.model='flux-1-kontext-dev';
 const original=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}}),toBlob:done=>done(new Blob(['canvas-fixture'],{type:'image/png'}))})};
 t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
 const generate=await planElectronPhoto(settings,url,false);
 await generate({prompt:'window',references:[]});
 assert.equal(calls[0].path,'/v1/images/edits');
 assert.match(calls[0].encoding,/multipart\/form-data; boundary=/);
 assert.match(calls[0].body,/name="image"; filename="reference.png"/);
 assert.match(calls[0].body,/canvas-fixture/);
 assert.match(calls[0].body,/window/);
 assert.match(calls[0].body,/name="response_format"\r\n\r\nb64_json/);
});

test('selfie preserves its reference and reports a rejected field without exposing the token',async t=>{
 const {settings,calls,url}=await serverFor(t,['/images/edits'],{status:400,error:{error:{message:'Invalid model for fake-test-credential'}}});
 const generate=await planElectronPhoto(settings,url,true);
 await assert.rejects(generate({prompt:'selfie',references:[btoa('portrait-fixture')]}),e=>
  e.status===400&&e.photoDetail.includes('Invalid model')&&!e.photoDetail.includes(settings.apiKey));
 assert.equal(calls[0].path,'/v1/images/edits');
 assert.match(calls[0].body,/portrait-fixture/);
 assert.equal(calls.length,1);
});

test('unsupported selfie is detected before a generation request',async t=>{
 const {settings,calls,url}=await serverFor(t,['/v1/images/generations']);
 await assert.rejects(planElectronPhoto(settings,url+'/images/generations',true),e=>!!e.photoDetail);
 assert.deepEqual(calls.map(c=>c.method),[]);
});

test('a paid image survives a local upload error and a CORS-blocked CDN',async t=>{
 const {storeImage}=await import('../modules/electron-photos.js');
 const image='data:image/png;base64,aW1hZ2U=';
 assert.equal(await storeImage(image,async()=>{throw Error('upload');},{}),image);
 const url='https://cdn.example.invalid/paid.png';
 t.mock.method(globalThis,'fetch',async()=>{throw TypeError('CORS');});
 assert.equal(await storeImage(url,()=>assert.fail('save expects data URL'),{}),url);
});
