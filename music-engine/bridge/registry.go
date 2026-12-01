package bridge

import (
	"slices"

	"github.com/guohuiyuan/music-lib/apple"
	"github.com/guohuiyuan/music-lib/bilibili"
	"github.com/guohuiyuan/music-lib/fivesing"
	"github.com/guohuiyuan/music-lib/jamendo"
	"github.com/guohuiyuan/music-lib/joox"
	"github.com/guohuiyuan/music-lib/kugou"
	"github.com/guohuiyuan/music-lib/kuwo"
	"github.com/guohuiyuan/music-lib/migu"
	"github.com/guohuiyuan/music-lib/netease"
	"github.com/guohuiyuan/music-lib/provider"
	"github.com/guohuiyuan/music-lib/qianqian"
	"github.com/guohuiyuan/music-lib/qq"
	"github.com/guohuiyuan/music-lib/soda"
	"github.com/guohuiyuan/music-lib/spotify"
)

type Platform struct {
	Platform     string   `json:"platform"`
	Source       string   `json:"source"`
	Actions      []string `json:"actions"`
	Experimental []string `json:"experimental,omitempty"`
	Note         string   `json:"note,omitempty"`
}
type entry struct {
	Platform
	new func(string) provider.MusicProvider
}

var base = []string{"song.search", "song.parse", "song.url", "song.url.quality", "song.quality", "song.lyric", "playlist.search", "playlist.tracks", "playlist.parse"}

func register(id, source string, newProvider func(string) provider.MusicProvider, album, recommended, category, ranking, user, vip, login bool, note string) entry {
	a := append([]string{}, base...)
	if album {
		a = append(a, "album.search", "album.tracks", "album.parse")
	}
	if recommended {
		a = append(a, "playlist.recommended")
	}
	if category {
		a = append(a, "playlist.categories", "playlist.category")
	}
	if ranking {
		a = append(a, "ranking.list", "ranking.tracks", "song.hot")
	}
	if user {
		a = append(a, "playlist.user")
	}
	if vip {
		a = append(a, "account.vip")
	}
	if login {
		a = append(a, "login.create", "login.check")
	}
	p := Platform{Platform: id, Source: source, Actions: a, Note: note}
	if source == "soda" {
		p.Experimental = []string{"login.create", "login.check"}
	}
	if source == "qianqian" {
		p.Actions = slices.DeleteFunc(p.Actions, func(action string) bool { return action == "playlist.search" })
	}
	if source == "jamendo" {
		p.Experimental = []string{"playlist.search"}
	}
	if source == "qq" {
		p.Actions = append(p.Actions, "song.lyric.qq")
	}
	if source == "kugou" {
		p.Actions = append(p.Actions, "song.url.songinfo")
	}
	return entry{p, newProvider}
}

var entries = []entry{
	register("wy", "netease", func(c string) provider.MusicProvider { return netease.New(c) }, true, true, true, true, true, true, true, ""),
	register("qq", "qq", func(c string) provider.MusicProvider { return qq.New(c) }, true, true, true, true, true, true, true, "QR: qq/wx"),
	register("kg", "kugou", func(c string) provider.MusicProvider { return kugou.New(c) }, true, true, true, true, true, true, true, ""),
	register("kw", "kuwo", func(c string) provider.MusicProvider { return kuwo.New(c) }, true, true, true, true, false, false, false, ""),
	register("migu", "migu", func(c string) provider.MusicProvider { return migu.New(c) }, true, false, true, true, false, false, false, ""),
	register("qianqian", "qianqian", func(c string) provider.MusicProvider { return qianqian.New(c) }, true, false, true, false, false, false, false, "Upstream does not support playlist search"),
	register("soda", "soda", func(c string) provider.MusicProvider { return soda.New(c) }, true, false, true, true, true, true, false, "QR login experimental; authorized playback only"),
	register("fivesing", "fivesing", func(c string) provider.MusicProvider { return fivesing.New(c) }, false, false, false, false, false, false, false, ""),
	register("jamendo", "jamendo", func(c string) provider.MusicProvider { return jamendo.New(c) }, true, false, false, false, false, false, false, "Playlist search may be unstable"),
	register("joox", "joox", func(c string) provider.MusicProvider { return joox.New(c) }, true, false, true, false, false, false, false, ""),
	register("bilibili", "bilibili", func(c string) provider.MusicProvider { return bilibili.New(c) }, false, false, false, false, false, true, true, ""),
	register("apple", "apple", func(c string) provider.MusicProvider { return apple.New(c) }, true, false, true, true, false, false, false, "Preview only"),
	register("spotify", "spotify", func(c string) provider.MusicProvider { return spotify.New(c) }, true, true, true, true, true, false, false, "Preview only; user playlists require authorization"),
}

func find(name string) *entry {
	for i := range entries {
		if entries[i].Platform.Platform == name || entries[i].Source == name {
			return &entries[i]
		}
	}
	return nil
}
func (e *entry) supports(action string) bool {
	for _, a := range e.Actions {
		if a == action {
			return true
		}
	}
	return false
}
func platforms() []Platform {
	p := make([]Platform, 0, len(entries))
	for _, e := range entries {
		p = append(p, e.Platform)
	}
	return p
}
