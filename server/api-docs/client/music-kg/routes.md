# 酷狗原生路由清单

下表来自当前服务路由清单。原生路由统一添加 `/api/v1/kg` 前缀。登录、账号修改和上传等操作会产生真实业务副作用，按对应上游说明使用。封面上传使用二进制请求体。设备验证由官方客户端完成，`/sidedt` 返回 501。路由出现在清单中表示已注册，实际结果依赖上游状态、账号和网络条件。

完整参数见 [固定版本的酷狗上游文档](https://github.com/MakcRe/KuGouMusicApi/blob/786fe07514b99158d19b24f7f5cea11977a1db67/docs/README.md)。

| 路由 | 上游文档标题或模块 |
| --- | --- |
| `/api/v1/kg/ai/recommend` | AI 推荐 |
| `/api/v1/kg/ai/recommend/song` | 概念版 - 免费听 |
| `/api/v1/kg/album` | 专辑信息 |
| `/api/v1/kg/album/detail` | 专辑详情 |
| `/api/v1/kg/album/dycover` | 专辑动态封面 |
| `/api/v1/kg/album/shop` | album_shop |
| `/api/v1/kg/album/songs` | 专辑音乐列表 |
| `/api/v1/kg/artist/albums` | 获取歌手专辑 |
| `/api/v1/kg/artist/audios` | 获取歌手单曲 |
| `/api/v1/kg/artist/audios/new` | 获取歌手单曲（新版） |
| `/api/v1/kg/artist/detail` | 获取歌手详情 |
| `/api/v1/kg/artist/follow` | 关注歌手 |
| `/api/v1/kg/artist/follow/newsongs` | 获取关注歌手新歌 |
| `/api/v1/kg/artist/honour` | artist_honour |
| `/api/v1/kg/artist/lists` | 获取歌手列表 |
| `/api/v1/kg/artist/unfollow` | 取消关注歌手 |
| `/api/v1/kg/artist/videos` | 获取歌手 MV |
| `/api/v1/kg/audio` | 获取音乐相关信息 |
| `/api/v1/kg/audio/accompany/matching` | 获取音乐伴奏信息 |
| `/api/v1/kg/audio/ktv/total` | 获取音乐 K 歌数量 |
| `/api/v1/kg/audio/match` | 听歌识曲 |
| `/api/v1/kg/audio/related` | 获取更多音乐版本 |
| `/api/v1/kg/blacklist` | 编辑内容黑名单 |
| `/api/v1/kg/blacklist/list` | 获取内容黑名单 |
| `/api/v1/kg/brush` | 刷刷 |
| `/api/v1/kg/captcha/sent` | 发送验证码 |
| `/api/v1/kg/comment/album` | 专辑评论 |
| `/api/v1/kg/comment/album/send` | 发送专辑评论 |
| `/api/v1/kg/comment/count` | 歌曲评论数 |
| `/api/v1/kg/comment/floor` | 楼层评论 |
| `/api/v1/kg/comment/floor/send` | 发送楼层评论 |
| `/api/v1/kg/comment/music` | 歌曲评论 |
| `/api/v1/kg/comment/music/classify` | 歌曲评论-根据分类返回 |
| `/api/v1/kg/comment/music/del` | 删除评论 |
| `/api/v1/kg/comment/music/hotword` | 歌曲评论-根据热词返回 |
| `/api/v1/kg/comment/music/send` | 发送歌曲评论 |
| `/api/v1/kg/comment/playlist` | 歌单评论 |
| `/api/v1/kg/comment/playlist/send` | 发送歌单评论 |
| `/api/v1/kg/discovery/card/channel` | 频道推荐（概念版发现页） |
| `/api/v1/kg/discovery/card/lab` | 概念实验室 |
| `/api/v1/kg/discovery/card/longaudio` | 长音频推荐（概念版发现页） |
| `/api/v1/kg/discovery/card/recommend` | 发现页推荐卡片（批量代理） |
| `/api/v1/kg/discovery/card/single` | 发现页单卡片推荐 |
| `/api/v1/kg/discovery/card/tag` | 曲风盲盒·随机心动 |
| `/api/v1/kg/effects/artist` | 音效 - 明星音效 |
| `/api/v1/kg/effects/brand` | 音效 - 耳机列表 |
| `/api/v1/kg/effects/brand/detail` | 音效 - 耳机音效 |
| `/api/v1/kg/effects/car/brand` | 音效 - 汽车音效 |
| `/api/v1/kg/effects/car/brand/lists` | effects_car_brand_lists |
| `/api/v1/kg/effects/match` | 音效 - 通用耳机音效 |
| `/api/v1/kg/everyday/friend` | everyday_friend |
| `/api/v1/kg/everyday/history` | 历史推荐 |
| `/api/v1/kg/everyday/recommend` | 每日推荐 |
| `/api/v1/kg/everyday/style/recommend` | 风格推荐 |
| `/api/v1/kg/favorite/count` | 歌曲收藏数 |
| `/api/v1/kg/fm/class` | 电台 |
| `/api/v1/kg/fm/image` | 电台 - 图片 |
| `/api/v1/kg/fm/recommend` | 电台 - 推荐 |
| `/api/v1/kg/fm/songs` | 电台 - 音乐列表 |
| `/api/v1/kg/get/mode/info` | get_mode_info |
| `/api/v1/kg/get/model` | 获取社区音效 |
| `/api/v1/kg/get/verify/info` | 验证码 - 获取验证码格式 |
| `/api/v1/kg/home/discover` | 首页刷歌推荐 |
| `/api/v1/kg/images` | 获取歌手和专辑图片 |
| `/api/v1/kg/images/audio` | 获取歌手图片 |
| `/api/v1/kg/import/playlist` | import_playlist |
| `/api/v1/kg/ip` | 编辑精选数据 |
| `/api/v1/kg/ip/dateil` | ip_dateil |
| `/api/v1/kg/ip/playlist` | 编辑精选歌单 |
| `/api/v1/kg/ip/zone` | 编辑精选专区 |
| `/api/v1/kg/ip/zone/home` | 编辑精选专区详情 |
| `/api/v1/kg/kmr/audio/mv` | 获取歌曲 MV |
| `/api/v1/kg/krm/audio` | 获取音乐专辑/歌手信息 |
| `/api/v1/kg/lastest/songs/listen` | 获取继续播放信息（对应手机版首页显示继续播放入口） |
| `/api/v1/kg/listen/together/chat` | listen_together_chat |
| `/api/v1/kg/listen/together/discovery` | listen_together_discovery |
| `/api/v1/kg/listen/together/music` | listen_together_music |
| `/api/v1/kg/listen/together/room` | listen_together_room |
| `/api/v1/kg/listen/together/study` | listen_together_study |
| `/api/v1/kg/login` | 登录 |
| `/api/v1/kg/login/cellphone` | 登录 |
| `/api/v1/kg/login/device` | login_device |
| `/api/v1/kg/login/device/kick` | login_device_kick |
| `/api/v1/kg/login/openplat` | 登录 |
| `/api/v1/kg/login/qq` | 登录 |
| `/api/v1/kg/login/qq/qr/check` | 登录 |
| `/api/v1/kg/login/qq/qr/create` | 登录 |
| `/api/v1/kg/login/qr/authorize` | 登录 |
| `/api/v1/kg/login/qr/check` | 登录 |
| `/api/v1/kg/login/qr/create` | 登录 |
| `/api/v1/kg/login/qr/key` | 登录 |
| `/api/v1/kg/login/token` | 刷新登录 |
| `/api/v1/kg/login/wx/check` | 登录 |
| `/api/v1/kg/login/wx/create` | 登录 |
| `/api/v1/kg/longaudio/album/audios` | 听书 - 专辑音乐列表 |
| `/api/v1/kg/longaudio/album/detail` | 听书 - 专辑详情 |
| `/api/v1/kg/longaudio/album/list` | longaudio_album_list |
| `/api/v1/kg/longaudio/daily/recommend` | 听书 - 每日推荐 |
| `/api/v1/kg/longaudio/rank/recommend` | 听书 - 排行榜推荐 |
| `/api/v1/kg/longaudio/search` | longaudio_search |
| `/api/v1/kg/longaudio/tag/list` | longaudio_tag_list |
| `/api/v1/kg/longaudio/vip/recommend` | 听书 - VIP 推荐 |
| `/api/v1/kg/longaudio/week/recommend` | 听书 - 每周推荐 |
| `/api/v1/kg/lyric` | 获取歌词 |
| `/api/v1/kg/mv/collect` | mv_collect |
| `/api/v1/kg/mv/collect/del` | mv_collect_del |
| `/api/v1/kg/pc/diantai` | banner |
| `/api/v1/kg/personal/fm` | 私人 FM(对应手机和 pc 端的猜你喜欢) |
| `/api/v1/kg/playhistory/upload` | 提交听歌历史 |
| `/api/v1/kg/playlist/add` | 收藏歌单/新建歌单 |
| `/api/v1/kg/playlist/del` | 取消收藏歌单/删除歌单 |
| `/api/v1/kg/playlist/detail` | 获取歌单详情 |
| `/api/v1/kg/playlist/effect` | 音效歌单 |
| `/api/v1/kg/playlist/pic` | 修改歌单封面 |
| `/api/v1/kg/playlist/pic/upload` | 上传图片 |
| `/api/v1/kg/playlist/share/official` | playlist_share_official |
| `/api/v1/kg/playlist/similar` | 相似歌单 |
| `/api/v1/kg/playlist/sort` | 对歌单列表排序 |
| `/api/v1/kg/playlist/tags` | 歌单分类 |
| `/api/v1/kg/playlist/track/all` | 获取歌单所有歌曲 |
| `/api/v1/kg/playlist/track/all/new` | 获取歌单所有歌曲(新版) |
| `/api/v1/kg/playlist/tracks/add` | 对歌单添加歌曲 |
| `/api/v1/kg/playlist/tracks/del` | 对歌单删除歌曲 |
| `/api/v1/kg/playlist/tracks/sort` | 对歌单内歌曲排序 |
| `/api/v1/kg/playlist/update` | 修改歌单信息 |
| `/api/v1/kg/privilege/lite` | 获取音乐详情 |
| `/api/v1/kg/rank/audio` | 排行榜歌曲列表 |
| `/api/v1/kg/rank/info` | 排行榜信息 |
| `/api/v1/kg/rank/list` | 排行列表 |
| `/api/v1/kg/rank/top` | 排行榜推荐列表 |
| `/api/v1/kg/rank/vol` | 排行榜往期列表 |
| `/api/v1/kg/recommend/songs` | recommend_songs |
| `/api/v1/kg/register/dev` | dfid 获取 |
| `/api/v1/kg/scene/audio/list` | 获取场景音乐音乐列表 |
| `/api/v1/kg/scene/collection/list` | 获取场景音乐歌单列表 |
| `/api/v1/kg/scene/lists` | 场景音乐列表 |
| `/api/v1/kg/scene/lists/v2` | scene_lists_v2 |
| `/api/v1/kg/scene/module` | 场景音乐详情 |
| `/api/v1/kg/scene/module/info` | 获取场景音乐模块 Tag |
| `/api/v1/kg/scene/music` | scene_music |
| `/api/v1/kg/scene/video/list` | 获取场景音乐视频列表 |
| `/api/v1/kg/search` | 搜索 |
| `/api/v1/kg/search/complex` | 综合搜索 |
| `/api/v1/kg/search/default` | 默认搜索关键词 |
| `/api/v1/kg/search/hot` | 热搜列表 |
| `/api/v1/kg/search/lyric` | 歌词搜索 |
| `/api/v1/kg/search/mixed` | search_mixed |
| `/api/v1/kg/search/suggest` | 搜索建议 |
| `/api/v1/kg/server/now` | 获取服务器时间 |
| `/api/v1/kg/sheet/collection` | sheet_collection |
| `/api/v1/kg/sheet/detail` | 曲谱 - 曲谱详情 |
| `/api/v1/kg/sheet/explore` | 曲谱 - 曲谱广场 |
| `/api/v1/kg/sheet/rank` | 曲谱 - 曲谱排行榜 |
| `/api/v1/kg/sheet/song` | 曲谱 - 获取歌曲曲谱 |
| `/api/v1/kg/sheet/tags` | 曲谱 - 曲谱标签 |
| `/api/v1/kg/sidedt` | sidedt |
| `/api/v1/kg/singer/list` | singer_list |
| `/api/v1/kg/song/auth` | 获取音乐 Auth |
| `/api/v1/kg/song/barrage` | 获取歌曲弹幕 |
| `/api/v1/kg/song/barrage/send` | 发送歌曲弹幕 |
| `/api/v1/kg/song/climax` | 获取歌曲高潮部分 |
| `/api/v1/kg/song/ranking` | 歌曲详情 - 歌曲成绩单 |
| `/api/v1/kg/song/ranking/filter` | 歌曲详情 - 歌曲成绩单详情 |
| `/api/v1/kg/song/url` | 获取音乐 URL |
| `/api/v1/kg/song/url/auth` | 获取音乐 URL （Auth 版本） |
| `/api/v1/kg/song/url/auth/merge` | 获取音乐 URL （Auth 聚合版本） |
| `/api/v1/kg/song/url/new` | 获取音乐 URL（新版） |
| `/api/v1/kg/team/history` | team_history |
| `/api/v1/kg/team/join` | 组队领取 VIP - 加入组队队伍（需要登陆，该接口为测试接口，仅限概念版使用） |
| `/api/v1/kg/team/my` | 组队领取 VIP - 创建用户自己的组队队伍（需要登陆，该接口为测试接口，仅限概念版使用） |
| `/api/v1/kg/team/my/info` | 组队领取 VIP - 获取用户自己的队伍信息（需要登陆，该接口为测试接口，仅限概念版使用） |
| `/api/v1/kg/team/my/status` | 组队领取 VIP - 获取用户组队信息（需要登陆，该接口为测试接口，仅限概念版使用） |
| `/api/v1/kg/team/period/info` | 组队领取 VIP - 获取本期活动信息（需要登陆，该接口为测试接口，仅限概念版使用） |
| `/api/v1/kg/theme/music` | 获取主题音乐 |
| `/api/v1/kg/theme/music/detail` | 获取主题音乐详情 |
| `/api/v1/kg/theme/playlist` | 主题歌单 |
| `/api/v1/kg/theme/playlist/track` | 获取主题歌单所有歌曲 |
| `/api/v1/kg/top/album` | 新碟上架 |
| `/api/v1/kg/top/card` | 歌曲推荐（概念版） |
| `/api/v1/kg/top/card/youth` | top_card_youth |
| `/api/v1/kg/top/ip` | 编辑精选 |
| `/api/v1/kg/top/playlist` | 歌单 |
| `/api/v1/kg/top/song` | 新歌速递 |
| `/api/v1/kg/user/batch/union/vipinfo` | 批量查询概念版会员产品（YVipInfo） |
| `/api/v1/kg/user/cloud` | 获取用户云盘 |
| `/api/v1/kg/user/cloud/del` | 删除用户云盘音乐 |
| `/api/v1/kg/user/cloud/match` | 云盘上传前曲库匹配 |
| `/api/v1/kg/user/cloud/upload` | 上传音乐到云盘 |
| `/api/v1/kg/user/cloud/url` | 获取用户云盘音乐 URL |
| `/api/v1/kg/user/detail` | 获取用户额外信息 |
| `/api/v1/kg/user/fans` | 获取粉丝列表 |
| `/api/v1/kg/user/follow` | 获取用户关注列表 |
| `/api/v1/kg/user/follow/add` | 关注用户 |
| `/api/v1/kg/user/follow/chat` | 发送私信 |
| `/api/v1/kg/user/follow/del` | 取消关注用户 |
| `/api/v1/kg/user/follow/message` | 获取私信会话历史 |
| `/api/v1/kg/user/friends` | 获取好友列表 |
| `/api/v1/kg/user/grade/info` | 获取听歌等级信息 |
| `/api/v1/kg/user/history` | 获取用户最近听歌历史 |
| `/api/v1/kg/user/info` | user_info |
| `/api/v1/kg/user/listen` | 获取用户听歌历史排行 |
| `/api/v1/kg/user/listen/report` | user_listen_report |
| `/api/v1/kg/user/playlist` | 获取用户歌单 |
| `/api/v1/kg/user/preference` | 获取听歌偏好设置 |
| `/api/v1/kg/user/preference/update` | 更新听歌偏好设置 |
| `/api/v1/kg/user/purchased/albums` | 获取已购专辑 |
| `/api/v1/kg/user/purchased/songs` | 获取已购单曲 |
| `/api/v1/kg/user/update` | 修改个人资料 |
| `/api/v1/kg/user/update/avatar` | 修改头像 |
| `/api/v1/kg/user/verify` | 获取用户 Auth |
| `/api/v1/kg/user/video/collect` | 获取用户收藏的视频 |
| `/api/v1/kg/user/video/love` | 获取用户喜欢的视频 |
| `/api/v1/kg/user/vip/detail` | 获取用户 vip 信息 |
| `/api/v1/kg/user/visitors` | 获取访客列表 |
| `/api/v1/kg/verify/user/info` | 验证码 - 验证验证码格式 |
| `/api/v1/kg/video/barrage` | 获取视频弹幕 |
| `/api/v1/kg/video/barrage/send` | 发送视频弹幕 |
| `/api/v1/kg/video/detail` | 获取视频详情 |
| `/api/v1/kg/video/privilege` | 获取视频相关信息 |
| `/api/v1/kg/video/url` | 获取视频 url |
| `/api/v1/kg/youth/channel/all` | 频道 - 获取用户所有频道 |
| `/api/v1/kg/youth/channel/amway` | 频道 - 频道安利 |
| `/api/v1/kg/youth/channel/detail` | 频道 - 详情 |
| `/api/v1/kg/youth/channel/similar` | 频道 - 相似频道 |
| `/api/v1/kg/youth/channel/song` | 频道 - 音乐故事 |
| `/api/v1/kg/youth/channel/song/detail` | 频道 - 音乐故事详情 |
| `/api/v1/kg/youth/channel/song/list` | youth_channel_song_list |
| `/api/v1/kg/youth/channel/sub` | 频道 - 订阅 |
| `/api/v1/kg/youth/day/vip` | 领取一天 VIP（需要登陆，该接口为测试接口,仅限概念版使用） |
| `/api/v1/kg/youth/day/vip/upgrade` | 升级概念版 VIP（需要登录，需要先领取一天 VIP，该接口为测试接口,仅限概念版使用） |
| `/api/v1/kg/youth/dynamic` | youth_dynamic |
| `/api/v1/kg/youth/dynamic/recent` | 动态 - 最常访问 |
| `/api/v1/kg/youth/listen/song` | youth_listen_song |
| `/api/v1/kg/youth/month/vip/record` | 获取当月已领取 VIP 天数（需要登陆，该接口为测试接口,仅限概念版使用） |
| `/api/v1/kg/youth/union/vip` | 获取已领取 VIP 状态（需要登陆，该接口为测试接口,仅限概念版使用） |
| `/api/v1/kg/youth/user/song` | 获取用户公开的音乐 |
| `/api/v1/kg/youth/vip` | 领取 VIP（需要登陆，该接口为测试接口,仅限概念版使用，该接口目前不可使用） |
| `/api/v1/kg/yueku` | 乐库 |
| `/api/v1/kg/yueku/banner` | 乐库 banner |
| `/api/v1/kg/yueku/fm` | 乐库电台 |
