export const wyActions = [
  {
    "path": "/search",
    "title": "搜索",
    "params": [
      "keywords",
      "limit",
      "offset",
      "type"
    ],
    "example": "keywords=晴天&type=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/cloudsearch",
    "title": "云搜索",
    "params": [
      "keywords",
      "limit",
      "offset",
      "type"
    ],
    "example": "keywords=晴天&type=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/search/suggest",
    "title": "搜索建议",
    "params": [
      "keywords",
      "type"
    ],
    "example": "keywords=晴天",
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
    "path": "/search/hot/detail",
    "title": "热搜详情",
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
    "path": "/lyric",
    "title": "歌词",
    "params": [
      "id"
    ],
    "example": "id=186016",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/lyric/new",
    "title": "新版歌词",
    "params": [
      "id"
    ],
    "example": "id=186016",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/song/detail",
    "title": "歌曲详情",
    "params": [
      "ids"
    ],
    "example": "ids=186016",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/detail",
    "title": "歌单详情",
    "params": [
      "id",
      "s"
    ],
    "example": "id=3778678",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/track/all",
    "title": "歌单曲目",
    "params": [
      "id",
      "limit",
      "offset",
      "s"
    ],
    "example": "id=3778678&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/catlist",
    "title": "歌单分类",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/hot",
    "title": "热门分类",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/top/playlist",
    "title": "热门歌单",
    "params": [
      "cat",
      "limit",
      "offset",
      "order"
    ],
    "example": "cat=全部&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/top/playlist/highquality",
    "title": "精品歌单",
    "params": [
      "before",
      "cat",
      "limit"
    ],
    "example": "cat=全部&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/playlist/highquality/tags",
    "title": "精品歌单标签",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/album",
    "title": "专辑",
    "params": [
      "id"
    ],
    "example": "id=替换专辑ID",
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
    "path": "/album/new",
    "title": "新碟",
    "params": [
      "area",
      "limit",
      "offset"
    ],
    "example": "area=ALL&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/album/newest",
    "title": "最新专辑",
    "params": [],
    "example": "",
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
    "path": "/artists",
    "title": "歌手热门歌曲",
    "params": [
      "id"
    ],
    "example": "id=替换歌手ID",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/songs",
    "title": "歌手歌曲",
    "params": [
      "id",
      "limit",
      "offset",
      "order"
    ],
    "example": "id=替换歌手ID&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/album",
    "title": "歌手专辑",
    "params": [
      "id",
      "limit",
      "offset"
    ],
    "example": "id=替换歌手ID&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/artist/list",
    "title": "歌手列表",
    "params": [
      "area",
      "initial",
      "limit",
      "offset",
      "type"
    ],
    "example": "limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/toplist",
    "title": "榜单",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/toplist/detail",
    "title": "榜单详情",
    "params": [],
    "example": "",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/toplist/artist",
    "title": "歌手榜",
    "params": [
      "type"
    ],
    "example": "type=1",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/top/song",
    "title": "新歌",
    "params": [
      "limit",
      "offset",
      "type"
    ],
    "example": "type=0&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/comment/music",
    "title": "歌曲评论",
    "params": [
      "id",
      "before",
      "limit",
      "offset"
    ],
    "example": "id=186016&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/comment/album",
    "title": "专辑评论",
    "params": [
      "id",
      "before",
      "limit",
      "offset"
    ],
    "example": "id=替换专辑ID&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/comment/playlist",
    "title": "歌单评论",
    "params": [
      "id",
      "before",
      "limit",
      "offset"
    ],
    "example": "id=3778678&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/related/playlist",
    "title": "相关歌单",
    "params": [
      "id"
    ],
    "example": "id=3778678",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/simi/playlist",
    "title": "相似歌单",
    "params": [
      "id",
      "limit",
      "offset"
    ],
    "example": "id=186016&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/simi/song",
    "title": "相似歌曲",
    "params": [
      "id",
      "limit",
      "offset"
    ],
    "example": "id=186016&limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/banner",
    "title": "首页横幅",
    "params": [
      "type"
    ],
    "example": "type=0",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/personalized",
    "title": "推荐歌单",
    "params": [
      "limit",
      "offset"
    ],
    "example": "limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/personalized/newsong",
    "title": "推荐新歌",
    "params": [
      "areaId",
      "limit"
    ],
    "example": "limit=20",
    "proxy": true,
    "credential": false
  },
  {
    "path": "/user/playlist",
    "title": "本人歌单",
    "params": [
      "uid",
      "limit",
      "offset"
    ],
    "example": "uid=替换本人ID&limit=20",
    "proxy": false,
    "credential": true
  },
  {
    "path": "/song/url",
    "title": "授权歌曲地址",
    "params": [
      "id",
      "br"
    ],
    "example": "id=186016&br=128000",
    "proxy": false,
    "credential": true
  },
  {
    "path": "/song/url/v1",
    "title": "授权歌曲地址新版",
    "params": [
      "id",
      "level",
      "immerseType"
    ],
    "example": "id=186016&level=standard",
    "proxy": false,
    "credential": true
  }
] as const;