# QQ 自建歌单

GET /api/v1/qq/user/:uin/created_songlists

使用本人 Cookie，uin 保持字符串 ID，响应 data.playlists/total。另有 /user/:euin/fav/songs 与 /user/:euin/fav/songlists 等原版路由。收藏专辑空集合模型错误已由补丁修复，空列表返回 albums=[]、failed_album_ids=[]。
