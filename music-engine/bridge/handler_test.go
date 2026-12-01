package bridge

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"
)

func TestContract(t *testing.T) {
	h := New(Config{Token: "test-token-123456789", Timeout: time.Second, Concurrent: 2, MaxBody: 1 << 20, MaxResponse: 1 << 20})
	call := func(method, path, body string, auth bool) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		if auth {
			r.Header.Set("Authorization", "Bearer test-token-123456789")
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	if w := call("GET", "/healthz", "", false); w.Code != 200 {
		t.Fatal(w.Code, w.Body)
	}
	if w := call("GET", "/platforms", "", false); w.Code != 401 {
		t.Fatal(w.Code, w.Body)
	}
	w := call("GET", "/platforms", "", true)
	var got []Platform
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil || len(got) != 13 {
		t.Fatal(w.Code, w.Body)
	}
	for _, p := range got {
		e := find(p.Platform)
		if e == nil || e.new("") == nil {
			t.Fatal(p)
		}
		if e.supports("song.lyric.qq") != (p.Source == "qq") {
			t.Fatal("structured lyric action leaked to other platform", p)
		}
	}
	cases := []struct {
		body   string
		status int
	}{
		{`{"platform":"missing","action":"song.search"}`, 400},
		{`{"platform":"qq","action":"song.lyric.qq","params":{}}`, 400},
		{`{"platform":"wy","action":"song.lyric.qq","params":{"song":{"id":"1","source":"netease"}}}`, 501},
		{`{"platform":"wy","action":"song.search","params":{"keyword":""}}`, 400},
		{`{"platform":"fivesing","action":"album.search","params":{"keyword":"x"}}`, 501},
		{`{"platform":"wy","action":"song.parse","params":{"link":"http://127.0.0.1/"}}`, 400},
	}
	for _, c := range cases {
		w = call(http.MethodPost, "/invoke", c.body, true)
		if w.Code != c.status {
			t.Fatal(w.Code, w.Body)
		}
	}
}
func TestOutbound(t *testing.T) {
	for _, ip := range []string{"127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "198.18.0.1", "::1", "::ffff:127.0.0.1", "fc00::1"} {
		if allowed(netip.MustParseAddr(ip)) {
			t.Fatal(ip)
		}
	}
	if !allowed(netip.MustParseAddr("8.8.8.8")) {
		t.Fatal("public address rejected")
	}
}
