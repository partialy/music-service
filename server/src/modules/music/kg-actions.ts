// Shared-account read policy and documented examples; native caller requests are not route-whitelisted.
export const kgActions = [
  {
    "path": "/search",
    "title": "歌曲/歌单/歌手搜索",
    "params": [
      "keywords",
      "keyword",
      "type",
      "page",
      "pagesize"
    ],
    "example": "keywords=晴天&type=song",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/search/hot",
    "title": "热搜",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/search/default",
    "title": "默认搜索词",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/search/suggest",
    "title": "搜索建议",
    "params": [
      "keywords",
      "keyword",
      "albumTipCount",
      "correctTipCount",
      "mvTipCount",
      "musicTipCount"
    ],
    "example": "keywords=晴天",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/search/lyric",
    "title": "歌词搜索",
    "params": [
      "keywords",
      "keyword",
      "hash",
      "album_audio_id",
      "duration",
      "man"
    ],
    "example": "keywords=晴天",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/lyric",
    "title": "歌词详情",
    "params": [
      "id",
      "accesskey",
      "fmt",
      "decode"
    ],
    "example": "id=替换歌词ID&accesskey=替换歌词accesskey&fmt=lrc",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/album",
    "title": "专辑信息",
    "params": [
      "album_id",
      "fields"
    ],
    "example": "album_id=替换专辑ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/album/detail",
    "title": "专辑详情",
    "params": [
      "id"
    ],
    "example": "id=替换专辑ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/album/songs",
    "title": "专辑歌曲",
    "params": [
      "id",
      "page",
      "pagesize"
    ],
    "example": "id=替换专辑ID&page=1&pagesize=30",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/detail",
    "title": "歌手详情",
    "params": [
      "id"
    ],
    "example": "id=替换歌手ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/albums",
    "title": "歌手专辑",
    "params": [
      "id",
      "page",
      "pagesize",
      "sort"
    ],
    "example": "id=替换歌手ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/audios",
    "title": "歌手单曲",
    "params": [
      "id",
      "page",
      "pagesize",
      "sort"
    ],
    "example": "id=替换歌手ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/lists",
    "title": "歌手列表",
    "params": [
      "sextypes",
      "type",
      "musician",
      "hotsize"
    ],
    "example": "type=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/detail",
    "title": "歌单详情",
    "params": [
      "ids"
    ],
    "example": "ids=替换歌单ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/track/all",
    "title": "歌单曲目",
    "params": [
      "id",
      "page",
      "pagesize"
    ],
    "example": "id=替换歌单ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/tags",
    "title": "歌单分类",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/similar",
    "title": "相似歌单",
    "params": [
      "ids"
    ],
    "example": "ids=替换歌单ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/top/playlist",
    "title": "推荐及分类歌单",
    "params": [
      "category_id",
      "withsong",
      "withtag",
      "page",
      "pagesize"
    ],
    "example": "category_id=0",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/top/album",
    "title": "新碟上架",
    "params": [
      "type",
      "page",
      "pagesize"
    ],
    "example": "page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/top/song",
    "title": "新歌速递",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/rank/list",
    "title": "排行榜列表",
    "params": [
      "withsong"
    ],
    "example": "withsong=0",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/rank/info",
    "title": "排行榜详情",
    "params": [
      "rankid",
      "rank_cid",
      "album_img",
      "zone"
    ],
    "example": "rankid=替换榜单ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/rank/audio",
    "title": "排行榜曲目",
    "params": [
      "rankid",
      "rank_cid",
      "page",
      "pagesize"
    ],
    "example": "rankid=替换榜单ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/rank/top",
    "title": "排行榜推荐",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/audio",
    "title": "音乐相关信息",
    "params": [
      "hash"
    ],
    "example": "hash=替换歌曲hash",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/images",
    "title": "歌手专辑图片",
    "params": [
      "hash",
      "album_id",
      "album_audio_id",
      "count"
    ],
    "example": "hash=替换歌曲hash",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/images/audio",
    "title": "歌手图片",
    "params": [
      "hash",
      "audio_id",
      "album_audio_id",
      "filename",
      "count"
    ],
    "example": "hash=替换歌曲hash",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/comment/music",
    "title": "歌曲评论",
    "params": [
      "mixsongid",
      "page",
      "pagesize",
      "show_classify",
      "show_hotword_list",
      "ver"
    ],
    "example": "mixsongid=替换歌曲ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/comment/album",
    "title": "专辑评论",
    "params": [
      "id",
      "page",
      "pagesize",
      "show_classify",
      "show_hotword_list"
    ],
    "example": "id=替换专辑ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/comment/playlist",
    "title": "歌单评论",
    "params": [
      "id",
      "page",
      "pagesize",
      "show_classify",
      "show_hotword_list"
    ],
    "example": "id=替换歌单ID&page=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/user/playlist",
    "title": "本人歌单",
    "params": [
      "page",
      "pagesize"
    ],
    "example": "page=1&pagesize=30",
    "proxy": false,
    "credential": true
  },
  {
    "path": "/playlist/track/all/new",
    "title": "本人收藏歌单曲目",
    "params": [
      "listid",
      "page",
      "pagesize"
    ],
    "example": "listid=替换本人歌单ID&page=1",
    "proxy": false,
    "credential": true
  },
  {
    "path": "/song/url",
    "title": "授权歌曲地址",
    "params": [
      "hash",
      "album_id",
      "album_audio_id",
      "quality",
      "free_part"
    ],
    "example": "hash=替换歌曲hash&quality=128",
    "proxy": false,
    "credential": true
  }
] as const;
