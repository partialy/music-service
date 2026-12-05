# QQ 歌曲地址

GET /api/v1/qq/song/:mid/url

调用者本人授权凭据。file_type 13=MP3 128、12=MP3 320、7=FLAC、1=母带，media_mid 取自搜索/详情，其他参数查原版 OpenAPI。HTTP200、code=0、data.data[0].result=0、purl 非空才能认为取得有效地址。取链不缓存。具体版权与权益以上游为准；不将外层成功当作歌曲授权成功。
