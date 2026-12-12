# 三方红心与逐曲音质 V1

GET /api/v1/{kg|kg-lite|wy|qq}/user/favorite/songs?offset=0&limit=50
（limit 1–100）。必须提供本人对应音源 Cookie 或 X-Music-Credential 请求头，不使用共享账号或缓存。
返回 data: {source,list,total,offset,limit,hasMore}；list 为统一歌曲字段（duration 毫秒，playback 为原生标识）。

GET /api/v1/{kg|kg-lite|wy|qq}/song/quality
KG hash，WY id，QQ mid/id；支持逗号分隔至多 50 首。KG 可选 album_id/album_audio_id，批量时与 hash 一一对应。
单曲 data: {source,songId,qualities}；批量 data: {list:[...]}。
qualities 保留 size/bitrate/sampleRate/hash/format 和原生权益字段；exists=true/false/null 分别为明确存在/不存在/未知。
VIP 权益不用于过滤资源；资源存在不代表当前账号一定能取链。
匿名音质缓存成功24小时，失败30秒，合并并发；带 Cookie 时不缓存。红心响应始终 no-store。
原 /api/v1/lib/song/quality 静态目录不变。
