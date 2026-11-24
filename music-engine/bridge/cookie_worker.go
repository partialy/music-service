package bridge

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"sync"
)

// The SDK's HTTP helper has no invocation context. Collect only inside a
// dedicated invocation process; never install a mutable global collector in
// the concurrent HTTP server.
type cookieTransport struct {
	base    http.RoundTripper
	source  string
	mu      sync.Mutex
	cookies []string
	size    int
}

func (t *cookieTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	resp, err := t.base.RoundTrip(r)
	if err != nil || resp == nil {
		return resp, err
	}
	host := strings.ToLower(r.URL.Hostname())
	trusted := false
	for _, domain := range linkHosts[t.source] {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			trusted = true
			break
		}
	}
	if trusted {
		t.mu.Lock()
		for _, value := range resp.Header.Values("Set-Cookie") {
			if len(value) > 4096 || strings.ContainsAny(value, "\r\n") || t.size+len(value) > 8192 || len(t.cookies) >= 32 {
				continue
			}
			t.cookies = append(t.cookies, value)
			t.size += len(value)
		}
		t.mu.Unlock()
	}
	return resp, err
}
func (t *cookieTransport) snapshot() []string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return append([]string(nil), t.cookies...)
}

type workerResult struct {
	Value   json.RawMessage `json:"value,omitempty"`
	Cookies []string        `json:"cookies,omitempty"`
	Status  int             `json:"status"`
	Kind    string          `json:"kind,omitempty"`
	Message string          `json:"message,omitempty"`
}
type limitedBuffer struct {
	bytes.Buffer
	max int64
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	if int64(b.Len())+int64(len(p)) > b.max {
		return 0, io.ErrShortBuffer
	}
	return b.Buffer.Write(p)
}

// RunCookieWorker is invoked only as a child process with private stdin/stdout.
// Spotify clones *http.Transport directly, so leave that SDK path unmodified.
func RunCookieWorker(c Config, input io.Reader, output io.Writer) error {
	var req invocation
	d := json.NewDecoder(io.LimitReader(input, c.MaxBody+65536))
	if err := d.Decode(&req); err != nil {
		return err
	}
	result := workerResult{Status: 502, Kind: "upstream", Message: "Upstream operation failed"}
	func() {
		defer func() { _ = recover() }()
		e := find(req.Platform)
		if e == nil || !e.supports(req.Action) {
			result = workerResult{Status: 400, Kind: "input", Message: "Invalid worker request"}
			return
		}
		if e.Source != "spotify" {
			t := &cookieTransport{base: http.DefaultTransport, source: e.Source}
			http.DefaultTransport = t
			defer func() { result.Cookies = t.snapshot() }()
		}
		value, err := run(e, e.new(req.Credential), req.Action, req.Params)
		if err != nil {
			failure := classify(err)
			result.Status = failure.status
			result.Kind = failure.kind
			result.Message = failure.message
			return
		}
		raw, err := json.Marshal(value)
		if err != nil || int64(len(raw)) > c.MaxResponse {
			return
		}
		result = workerResult{Value: raw, Status: 200}
	}()
	return json.NewEncoder(output).Encode(result)
}

func invokeCookieWorker(ctx context.Context, c Config, req invocation) outcome {
	exe, err := os.Executable()
	if err != nil {
		return outcome{err: &apiError{502, "upstream", "Cookie worker unavailable"}}
	}
	input, err := json.Marshal(req)
	if err != nil {
		return outcome{err: bad("Invalid request")}
	}
	cmd := exec.CommandContext(ctx, exe, "cookie-worker")
	cmd.Stdin = bytes.NewReader(input)
	out := &limitedBuffer{max: c.MaxResponse + 65536}
	cmd.Stdout = out
	cmd.Stderr = io.Discard
	if err = cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return outcome{err: &apiError{504, "timeout", "Music engine timed out"}}
		}
		return outcome{err: &apiError{502, "upstream", "Cookie worker failed"}}
	}
	var result workerResult
	if json.Unmarshal(out.Bytes(), &result) != nil {
		return outcome{err: &apiError{502, "upstream", "Invalid cookie worker response"}}
	}
	if result.Status != 200 {
		return outcome{err: &apiError{result.Status, result.Kind, result.Message}, cookies: result.Cookies}
	}
	return outcome{value: result.Value, cookies: result.Cookies}
}
