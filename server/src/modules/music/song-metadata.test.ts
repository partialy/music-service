import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapKgQuality, mapWyQuality, mapQqQuality, queryFavoriteSongs, querySongQualities } from './song-metadata';

test('KG explicit exists and native VIP metadata are separate', () => {
  const q = mapKgQuality('ABC', {quality_vip:[{hash:'abc',qualities:[{quality:'flac',exists:true,size:1200,need_vip:true},{quality:'320',exists:false}]}]});
  assert.equal(q.find(x=>x.quality==='flac')?.exists,true);
  assert.equal(q.find(x=>x.quality==='flac')?.needVip,true);
  assert.equal(q.find(x=>x.quality==='320')?.exists,false);
  assert.equal(q.find(x=>x.quality==='high')?.exists,null);
});
test('WY uses explicit files and maximum without inventing intermediate tiers', () => {
  const q=mapWyQuality({l:{size:123,br:128000},sq:null},{maxBrLevel:'jymaster',fee:8});
  assert.equal(q.find(x=>x.quality==='standard')?.size,123);
  assert.equal(q.find(x=>x.quality==='lossless')?.exists,false);
  assert.equal(q.find(x=>x.quality==='hires')?.exists,null);
  assert.equal(q.find(x=>x.quality==='jymaster')?.exists,true);
});
test('QQ missing advanced index remains unknown; zero explicitly absent', () => {
  const q=mapQqQuality({file:{size_128mp3:42,size_flac:0,size_new:[123]}});
  assert.equal(q.find(x=>x.quality==='standard')?.exists,true);
  assert.equal(q.find(x=>x.quality==='lossless')?.exists,false);
  assert.equal(q.find(x=>x.quality==='master')?.size,123);
  assert.equal(q.find(x=>x.quality==='atmos')?.exists,null);
});
test('KG system red heart, not an identically named custom playlist; arbitrary offset', async () => {
  const data=await queryFavoriteSongs('kg',1,2,async(path,params)=>{
    if(path==='/user/playlist') return {data:{info:[{name:'我喜欢',is_def:0,type:0,listid:9},{is_def:2,type:0,listid:7}]}};
    assert.equal(params?.listid,'7');
    return {data:{count:4,info:Number(params?.page)===1?[{hash:'a'},{hash:'b'}]:[{hash:'c'},{hash:'d'}]}};
  });
  assert.deepEqual(data.list.map(x=>x.id),['b','c']);
  assert.equal(data.total,4); assert.equal(data.hasMore,true);
});
test('WY favorite order follows own account list, not song detail order', async () => {
  const data=await queryFavoriteSongs('wy',1,2,async(path,params)=>{
    if(path==='/user/account') return {account:{id:123}};
    if(path==='/likelist'){assert.equal(params?.uid,'123');return {ids:[1,2,3]};}
    assert.equal(params?.ids,'2,3'); return {songs:[{id:3},{id:2}]};
  });
  assert.deepEqual(data.list.map(x=>x.id),['2','3']); assert.equal(data.hasMore,false);
});
test('QQ rejects a playlist belonging to a different owner',async()=>{
  await assert.rejects(queryFavoriteSongs('qq',0,2,async(path)=>{
    if(path==='/login/check_expired')return {data:{expired:false}};
    if(path.includes('created_songlists'))return {data:{playlists:[{dirid:201,uin:'123',id:'987'}]}};
    return {data:{info:{creator:{musicid:'456'}}}};
  },'123'));
});
test('quality response matches requested song, not first result',async()=>{
  await assert.rejects(querySongQualities('wy',['1'],async()=>({songs:[{id:2,l:{size:123}}]})));
});
