package main

import (
	"context"
	"log"
	"music-service/music-engine/bridge"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	cfg, err := bridge.LoadConfig()
	if err != nil {
		log.Fatal(err)
	}
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		client := &http.Client{Timeout: 3 * time.Second}
		r, err := client.Get("http://127.0.0.1:" + cfg.Port + "/healthz")
		if err != nil {
			os.Exit(1)
		}
		defer r.Body.Close()
		if r.StatusCode != 200 {
			os.Exit(1)
		}
		return
	}
	for _, key := range []string{"SPOTIFY_ACCESS_TOKEN", "SPOTIFY_REFRESH_TOKEN"} {
		if os.Getenv(key) != "" {
			log.Fatal("Global Spotify user credentials are not supported")
		}
	}
	_ = os.Setenv("NO_PROXY", "*")
	bridge.RestrictOutbound()
	if len(os.Args) > 1 && os.Args[1] == "cookie-worker" {
		output := os.Stdout
		// SDK diagnostics must not contaminate the private result protocol.
		os.Stdout = os.Stderr
		if err := bridge.RunCookieWorker(cfg, os.Stdin, output); err != nil {
			os.Exit(1)
		}
		return
	}
	srv := &http.Server{Addr: cfg.Host + ":" + cfg.Port, Handler: bridge.New(cfg), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: cfg.Timeout + 10*time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 32 << 10}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	log.Printf("music-go listening on %s", srv.Addr)
	if err = srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
