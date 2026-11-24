package bridge

import (
	"fmt"
	"os"
	"strconv"
	"time"
)

const UpstreamVersion = "v1.1.3-0.20261122145328-3c48a6bb2394"

type Config struct {
	Host, Port, Token    string
	Timeout              time.Duration
	Concurrent           int
	MaxBody, MaxResponse int64
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
func number(key string, fallback, min, max int) (int, error) {
	n, e := strconv.Atoi(env(key, strconv.Itoa(fallback)))
	if e != nil || n < min || n > max {
		return 0, fmt.Errorf("invalid %s", key)
	}
	return n, nil
}
func LoadConfig() (Config, error) {
	c := Config{Host: env("MUSIC_GO_HOST", "127.0.0.1"), Port: env("MUSIC_GO_PORT", "3201"), Token: os.Getenv("MUSIC_GO_TOKEN")}
	if len(c.Token) < 16 {
		return c, fmt.Errorf("MUSIC_GO_TOKEN must contain at least 16 characters")
	}
	if _, e := number("MUSIC_GO_PORT", 3201, 1, 65535); e != nil {
		return c, e
	}
	n, e := number("MUSIC_GO_TIMEOUT_MS", 30000, 1000, 120000)
	if e != nil {
		return c, e
	}
	c.Timeout = time.Duration(n) * time.Millisecond
	c.Concurrent, e = number("MUSIC_GO_MAX_CONCURRENT", 16, 1, 256)
	if e != nil {
		return c, e
	}
	b, e := number("MUSIC_GO_MAX_BODY_BYTES", 1<<20, 1024, 8<<20)
	if e != nil {
		return c, e
	}
	c.MaxBody = int64(b)
	b, e = number("MUSIC_GO_MAX_RESPONSE_BYTES", 32<<20, 1024, 128<<20)
	c.MaxResponse = int64(b)
	return c, e
}
