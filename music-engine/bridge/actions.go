package bridge

import (
	"encoding/json"
	"errors"
	"fmt"
	"github.com/guohuiyuan/music-lib/model"
	"github.com/guohuiyuan/music-lib/provider"
	"github.com/guohuiyuan/music-lib/qq"
	"net/url"
	"strings"
)

type params struct {
	Keyword    string      `json:"keyword"`
	ID         string      `json:"id"`
	Link       string      `json:"link"`
	Song       *model.Song `json:"song"`
	Quality    string      `json:"quality"`
	CategoryID string      `json:"categoryId"`
	Page       int         `json:"page"`
	Limit      int         `json:"limit"`
	Key        string      `json:"key"`
	LoginType  string      `json:"loginType"`
}
type apiError struct {
	status        int
	kind, message string
}

func (e *apiError) Error() string { return e.message }
func bad(msg string) error        { return &apiError{400, "input", msg} }
func unsupported() error {
	return &apiError{501, "unsupported", "Platform does not support this action"}
}

var linkHosts = map[string][]string{
	"netease": {"music.163.com", "163cn.tv", "163.com"}, "qq": {"qq.com", "y.qq.com", "c6.y.qq.com"}, "kugou": {"kugou.com", "kugou.net", "kugou.com.cn"}, "kuwo": {"kuwo.cn"}, "migu": {"migu.cn", "migumusic.com"}, "qianqian": {"taihe.com", "qianqian.com", "baidu.com", "91q.com"}, "soda": {"qishui.com", "douyin.com", "iesdouyin.com"}, "fivesing": {"5sing.com", "kugou.com"}, "jamendo": {"jamendo.com"}, "joox": {"joox.com"}, "bilibili": {"bilibili.com", "b23.tv"}, "apple": {"apple.com"}, "spotify": {"spotify.com", "spotify.link"},
}

func validateLink(source, link string) error {
	if strings.TrimSpace(link) == "" || len(link) > 4096 {
		return bad("Invalid link")
	}
	u, err := url.Parse(link)
	if err != nil || u.User != nil || (u.Scheme != "https" && u.Scheme != "http") || (u.Port() != "" && u.Port() != "80" && u.Port() != "443") {
		return bad("Invalid link")
	}
	h := strings.ToLower(u.Hostname())
	for _, domain := range linkHosts[source] {
		if h == domain || strings.HasSuffix(h, "."+domain) {
			return nil
		}
	}
	return bad("Unsupported link host")
}
func run(e *entry, p provider.MusicProvider, action string, raw json.RawMessage) (any, error) {
	if !e.supports(action) {
		return nil, unsupported()
	}
	var v params
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &v); err != nil {
			return nil, bad("Invalid params")
		}
	}
	switch action {
	case "song.search", "playlist.search", "album.search":
		if strings.TrimSpace(v.Keyword) == "" || len(v.Keyword) > 512 {
			return nil, bad("keyword required")
		}
	case "song.parse", "album.parse", "playlist.parse":
		if err := validateLink(e.Source, v.Link); err != nil {
			return nil, err
		}
	case "song.url", "song.url.quality", "song.lyric", "song.url.songinfo":
		if v.Song == nil || strings.TrimSpace(v.Song.ID) == "" || (v.Song.Source != "" && v.Song.Source != e.Source) {
			return nil, bad("song with matching source and id required")
		}
	case "album.tracks", "playlist.tracks", "ranking.tracks":
		if strings.TrimSpace(v.ID) == "" || len(v.ID) > 1024 {
			return nil, bad("id required")
		}
	case "playlist.category":
		if strings.TrimSpace(v.CategoryID) == "" {
			return nil, bad("categoryId required")
		}
	case "login.check":
		if strings.TrimSpace(v.Key) == "" || len(v.Key) > 4096 {
			return nil, bad("key required")
		}
	}
	if v.Page == 0 {
		v.Page = 1
	}
	if v.Limit == 0 {
		v.Limit = 20
	}
	if v.Page < 1 || v.Page > 10000 || v.Limit < 1 || v.Limit > 200 {
		return nil, bad("Invalid page or limit")
	}
	switch action {
	case "song.search":
		return p.Search(v.Keyword)
	case "song.parse":
		return p.Parse(v.Link)
	case "song.url":
		return p.GetDownloadURL(v.Song)
	case "song.lyric":
		return p.GetLyrics(v.Song)
	case "song.quality", "song.url.quality":
		a, ok := p.(provider.AudioQualityProvider)
		if !ok {
			return nil, unsupported()
		}
		if action == "song.quality" {
			return a.AvailableQualityOptions()
		}
		if _, ok := model.NormalizeAudioQuality(v.Quality); !ok {
			return nil, bad("Invalid quality")
		}
		return a.GetDownloadURLWithQuality(v.Song, v.Quality)
	case "album.search", "album.tracks", "album.parse":
		a, ok := p.(provider.AlbumProvider)
		if !ok {
			return nil, unsupported()
		}
		switch action {
		case "album.search":
			return a.SearchAlbum(v.Keyword)
		case "album.tracks":
			return a.GetAlbumSongs(v.ID)
		}
		album, songs, err := a.ParseAlbum(v.Link)
		return map[string]any{"album": album, "songs": songs}, err
	case "playlist.search", "playlist.tracks", "playlist.parse":
		a, ok := p.(provider.PlaylistProvider)
		if !ok {
			return nil, unsupported()
		}
		switch action {
		case "playlist.search":
			return a.SearchPlaylist(v.Keyword)
		case "playlist.tracks":
			return a.GetPlaylistSongs(v.ID)
		}
		playlist, songs, err := a.ParsePlaylist(v.Link)
		return map[string]any{"playlist": playlist, "songs": songs}, err
	case "playlist.recommended":
		a, ok := p.(provider.RecommendedPlaylistProvider)
		if !ok {
			return nil, unsupported()
		}
		return a.GetRecommendedPlaylists()
	case "playlist.categories", "playlist.category":
		a, ok := p.(provider.PlaylistCategoryProvider)
		if !ok {
			return nil, unsupported()
		}
		if action == "playlist.categories" {
			return a.GetPlaylistCategories()
		}
		return a.GetCategoryPlaylists(v.CategoryID, v.Page, v.Limit)
	case "ranking.list", "ranking.tracks":
		a, ok := p.(provider.TopListProvider)
		if !ok {
			return nil, unsupported()
		}
		if action == "ranking.list" {
			return a.GetTopLists()
		}
		return a.GetTopListSongs(v.ID)
	case "song.hot":
		a, ok := p.(provider.HotSongProvider)
		if !ok {
			return nil, unsupported()
		}
		return a.GetHotSongs(v.Limit)
	case "playlist.user":
		a, ok := p.(provider.UserPlaylistProvider)
		if !ok {
			return nil, unsupported()
		}
		return a.GetUserPlaylists(v.Page, v.Limit)
	case "account.vip":
		a, ok := p.(interface{ IsVipAccount() (bool, error) })
		if !ok {
			return nil, unsupported()
		}
		return a.IsVipAccount()
	case "song.url.songinfo":
		a, ok := p.(interface {
			GetDownloadURLBySonginfo(*model.Song) (string, error)
		})
		if !ok {
			return nil, unsupported()
		}
		return a.GetDownloadURLBySonginfo(v.Song)
	case "login.create", "login.check":
		if v.LoginType != "" && v.LoginType != "qq" && v.LoginType != "wx" {
			return nil, bad("Invalid login type")
		}
		if a, ok := p.(*qq.QQ); ok {
			if action == "login.create" {
				return a.CreateQRLoginByType(v.LoginType)
			}
			return a.CheckQRLoginByType(v.LoginType, v.Key)
		}
		if v.LoginType != "" {
			return nil, bad("loginType only supported by qq")
		}
		a, ok := p.(provider.QRLoginProvider)
		if !ok {
			return nil, unsupported()
		}
		if action == "login.create" {
			return a.CreateQRLogin()
		}
		return a.CheckQRLogin(v.Key)
	}
	return nil, fmt.Errorf("unknown action")
}
func classify(err error) *apiError {
	var e *apiError
	if errors.As(err, &e) {
		return e
	}
	for _, u := range []error{model.ErrPlaylistCategoriesUnsupported, model.ErrUserPlaylistsUnsupported, model.ErrTopListsUnsupported, model.ErrHotSongsUnsupported} {
		if errors.Is(err, u) {
			return unsupported().(*apiError)
		}
	}
	return &apiError{502, "upstream", "Upstream operation failed"}
}
