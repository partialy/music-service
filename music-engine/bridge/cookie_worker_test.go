package bridge

import (
	"net/http"
	"strings"
	"sync"
	"testing"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestCookieCaptureIsolation(t *testing.T) {
	makeTransport := func(value string) *cookieTransport {
		return &cookieTransport{source: "netease", base: roundTripFunc(func(r *http.Request) (*http.Response, error) {
			h := http.Header{}
			h.Add("Set-Cookie", "first="+value+"; Path=/")
			h.Add("Set-Cookie", "second="+value+"; HttpOnly")
			return &http.Response{StatusCode: 200, Header: h}, nil
		})}
	}
	a, b := makeTransport("alpha"), makeTransport("beta")
	var wg sync.WaitGroup
	for _, collector := range []*cookieTransport{a, b} {
		wg.Add(1)
		go func(c *cookieTransport) {
			defer wg.Done()
			r, _ := http.NewRequest("GET", "https://music.163.com/api/test", nil)
			_, _ = c.RoundTrip(r)
			r, _ = http.NewRequest("GET", "https://unrelated.example/api", nil)
			_, _ = c.RoundTrip(r)
		}(collector)
	}
	wg.Wait()
	for i, c := range []*cookieTransport{a, b} {
		values := c.snapshot()
		expected := []string{"alpha", "beta"}[i]
		if len(values) != 2 || !strings.Contains(values[0], expected) || !strings.Contains(values[1], expected) {
			t.Fatal("Cookie collector isolation failed")
		}
	}
}
