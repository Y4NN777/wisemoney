// Package httpapi wires the routes and their middleware.
//
// LogSanitizer is outermost so that even a refused request is logged without its headers or body
// (INV-PROXY-02, M-PROXY-03); JWTAuth comes before RateLimit, which counts per user.
package httpapi

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	chiMiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/y4nn/wisemoney/services/edge/internal/auth"
	"github.com/y4nn/wisemoney/services/edge/internal/config"
	"github.com/y4nn/wisemoney/services/edge/internal/egress"
	"github.com/y4nn/wisemoney/services/edge/internal/middleware"
	"github.com/y4nn/wisemoney/services/edge/internal/provider"
	"github.com/y4nn/wisemoney/services/edge/internal/store"
)

// Body limits (CWE-400), one per kind of route.
const (
	// bodySizeSmall is far above any valid credentials or refresh token.
	bodySizeSmall = 8 * 1024 // 8 KiB

	// bodySizeProxy leaves room for a full redacted context.
	bodySizeProxy = 1 * 1024 * 1024 // 1 MiB
)

// withBodyLimit makes decoding fail past maxBytes; the handler then answers 413.
func withBodyLimit(maxBytes int64, h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
		h(w, r)
	}
}

// NewRouter returns the wired router.
func NewRouter(cfg *config.Config, pool *pgxpool.Pool) http.Handler {
	r := chi.NewRouter()

	// chi's own logger is left out: LogSanitizer must be the only one to write (INV-PROXY-02).
	r.Use(chiMiddleware.Recoverer)
	r.Use(middleware.LogSanitizer)

	r.Get("/health", healthHandler)

	userRepo := store.NewUserRepository(pool)
	tokenRepo := store.NewRefreshTokenRepository(pool)
	authSvc := auth.NewService(cfg, userRepo, tokenRepo)

	r.Post("/v1/auth/register", withBodyLimit(bodySizeSmall, authSvc.HandleRegister))
	r.Post("/v1/auth/login", withBodyLimit(bodySizeSmall, authSvc.HandleLogin))
	r.Post("/v1/auth/refresh", withBodyLimit(bodySizeSmall, authSvc.HandleRefresh))

	jwtAuth := middleware.NewJWTAuth(cfg.JWTSigningKey)
	rateLimiter := middleware.NewRateLimiter(cfg.RateLimitRPS, cfg.RateLimitBurst)

	r.Group(func(r chi.Router) {
		r.Use(jwtAuth.Middleware)
		r.Use(rateLimiter.Middleware)

		providerRouter := provider.NewRouter(cfg)
		egressValidator := egress.NewValidator()

		r.Post("/v1/ai/proxy", withBodyLimit(bodySizeProxy, newProxyHandler(providerRouter, egressValidator)))
	})

	return r
}

func healthHandler(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}
