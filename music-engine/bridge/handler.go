package bridge

import (
	"crypto/subtle"
	"encoding/json"
	"io"
	"net/http"

	"context"
)

type invocation struct {
	Platform       string          `json:"platform"`
	Action         string          `json:"action"`
	Params         json.RawMessage `json:"params"`
	Credential     string          `json:"credential"`
	RequestID      string          `json:"request_id"`
	CaptureCookies bool            `json:"capture_cookies,omitempty"`
}
type outcome struct {
	value   any
	err     error
	cookies []string
}

func send(w http.ResponseWriter, status int, v any, max int64) {
	data, err := json.Marshal(v)
	if err != nil || int64(len(data)) > max {
		status = 502
		data = []byte("{\"kind\":\"upstream\",\"message\":\"Invalid or oversized upstream response\"}")
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = w.Write(data)
}
func fail(w http.ResponseWriter, e *apiError, max int64) {
	send(w, e.status, map[string]string{"kind": e.kind, "message": e.message}, max)
}
func New(c Config) http.Handler {
	mux := http.NewServeMux()
	slots := make(chan struct{}, c.Concurrent)
	auth := func(w http.ResponseWriter, r *http.Request) bool {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+c.Token)) != 1 {
			fail(w, &apiError{401, "input", "Unauthorized"}, c.MaxResponse)
			return false
		}
		return true
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		send(w, 200, map[string]any{"status": "ok", "upstream": UpstreamVersion, "platforms": len(entries)}, c.MaxResponse)
	})
	mux.HandleFunc("GET /platforms", func(w http.ResponseWriter, r *http.Request) {
		if auth(w, r) {
			send(w, 200, platforms(), c.MaxResponse)
		}
	})
	mux.HandleFunc("POST /invoke", func(w http.ResponseWriter, r *http.Request) {
		if !auth(w, r) {
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, c.MaxBody)
		d := json.NewDecoder(r.Body)
		d.DisallowUnknownFields()
		var req invocation
		if err := d.Decode(&req); err != nil {
			fail(w, &apiError{400, "input", "Invalid request"}, c.MaxResponse)
			return
		}
		if d.Decode(new(any)) != io.EOF || len(req.Credential) > 16384 {
			fail(w, &apiError{400, "input", "Invalid request"}, c.MaxResponse)
			return
		}
		e := find(req.Platform)
		if e == nil {
			fail(w, &apiError{400, "input", "Unknown platform"}, c.MaxResponse)
			return
		}
		if !e.supports(req.Action) {
			fail(w, unsupported().(*apiError), c.MaxResponse)
			return
		}
		select {
		case slots <- struct{}{}:
		default:
			fail(w, &apiError{503, "server", "Music engine busy"}, c.MaxResponse)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), c.Timeout)
		defer cancel()
		done := make(chan outcome, 1)
		go func() {
			defer func() {
				<-slots
				if recover() != nil {
					done <- outcome{err: &apiError{502, "upstream", "Upstream operation failed"}}
				}
			}()
			if req.CaptureCookies {
				done <- invokeCookieWorker(ctx, c, req)
				return
			}
			p := e.new(req.Credential)
			value, err := run(e, p, req.Action, req.Params)
			done <- outcome{value: value, err: err}
		}()
		select {
		case result := <-done:
			for _, cookie := range result.cookies {
				w.Header().Add("Set-Cookie", cookie)
			}
			if result.err != nil {
				fail(w, classify(result.err), c.MaxResponse)
				return
			}
			send(w, 200, result.value, c.MaxResponse)
		case <-ctx.Done():
			fail(w, &apiError{504, "timeout", "Music engine timed out"}, c.MaxResponse)
		}
	})
	return mux
}
