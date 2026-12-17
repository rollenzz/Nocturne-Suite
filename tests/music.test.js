import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSpotifyLink,parseMusicMarker,selectMatch,searchURL,metadata,imageURL,MUSIC_PROMPT} from '../modules/music-core.js';
const id='0123456789ABCDEFGHIJKL',url='https://open.spotify.com/track/'+id;
const track=(name,artist)=>({type:'track',name,artists:[{name:artist}],external_urls:{spotify:url},album:{images:[{width:300,url:'https://i.scdn.co/image/test'}]}});
test('canonical Spotify URLs with locale and share parameters',()=>{
 assert.deepEqual(parseSpotifyLink(url+'?si=123'),{type:'track',id,url});
 assert.equal(parseSpotifyLink('https://open.spotify.com/intl-de/album/'+id)?.type,'album');
 assert.equal(parseSpotifyLink('https://open.spotify.com/playlist/'+id)?.type,'playlist');
 for(const bad of ['https://open.spotify.com.evil.test/track/'+id,'http://open.spotify.com/track/'+id,'https://evil@open.spotify.com/track/'+id,'https://open.spotify.com:9000/track/'+id,'https://open.spotify.com/track/short','https://open.spotify.com/track/'+id+'/evil'])assert.equal(parseSpotifyLink(bad),null);
});
test('music marker only supports explicit track or album searches',()=>{
 assert.deepEqual(parseMusicMarker('[MUSIC: Tamino | Habibi]'),{type:'track',artist:'Tamino',title:'Habibi'});
 assert.deepEqual(parseMusicMarker('[MUSIC: album | Tamino | Amir]'),{type:'album',artist:'Tamino',title:'Amir'});
 for(const bad of ['[MUSIC: playlist | a | b]','[MUSIC: track | | a]','[MUSIC: a | b | c | d]','[MUSIC: a\n | b]'])assert.equal(parseMusicMarker(bad),null);
});
test('match requires correct title, type and artist, otherwise fallback search',()=>{
 const query={type:'track',artist:'Tamino',title:'Habibi'};
 const other=track('Habibi','Other'),remix=track('Habibi - Remix','Tamino'),correct=track('HABIBI','tamino');
 assert.equal(selectMatch([other,remix,correct],query),correct);
 assert.equal(selectMatch([other,remix],query),null);
 assert.equal(selectMatch([{...correct,type:'album'}],query),null);
 assert.equal(searchURL(query),'https://open.spotify.com/search/Tamino%20Habibi');
});
test('metadata comes from a verified Spotify record with safe artwork URL',()=>{
 const m=metadata(track('Habibi','Tamino'));
 assert.equal(m.title,'Habibi');assert.equal(m.artist,'Tamino');assert.equal(m.url,url);
 assert.equal(m.image,'https://i.scdn.co/image/test');
 assert.equal(imageURL('https://i.scdn.co.evil.test/image/test'),'');
 assert.equal(imageURL('javascript:alert(1)'),'');
 assert.equal(metadata({name:'invalid',external_urls:{spotify:'https://evil.test'}}),null);
 assert.match(MUSIC_PROMPT,/Не выдумывай Spotify URL/);
});
