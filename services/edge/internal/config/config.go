// Package config loads edge configuration from environment variables.
// All secrets (JWT signing key, provider keys, DB credentials) are injected at
// runtime — never committed to version control (SOPS/age).
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"time"
)

// Config is the validated environment; its fields follow .env.example.
type Config struct {
	Port string

	// DatabaseURL points to the auth database: users and refresh tokens, never financial data (INV-PROXY-01).
	DatabaseURL string

	// INV-AUTH-03: the signing key never leaves the server.
	JWTSigningKey string
	JWTAccessTTL  time.Duration
	JWTRefreshTTL time.Duration

	// At least 64 MiB (65536 KiB) and 3 iterations (INV-AUTH-02, THREAT_MODEL §2.2).
	Argon2MemoryKiB   uint32
	Argon2Iterations  uint32
	Argon2Parallelism uint8

	// Per process; Redis is the way to share it between several (ARCHITECTURE §11).
	RateLimitRPS   float64
	RateLimitBurst int

	// TrustProxyHeaders reads the client IP from X-Forwarded-For. Only behind a proxy that sets it: anyone else
	// can forge it.
	TrustProxyHeaders bool

	// INV-KEY-01: never sent to a client.
	GeminiAPIKey     string
	OpenRouterAPIKey string
	DeepSeekAPIKey   string
}

// Load reports every missing or malformed variable at once.
func Load() (*Config, error) {
	var errs []error

	port := envOr("EDGE_PORT", "8080")
	portNumber, err := strconv.Atoi(port)
	if err != nil || portNumber < 1 || portNumber > 65535 {
		errs = append(errs, fmt.Errorf("EDGE_PORT must be an integer between 1 and 65535, got %q", port))
	}

	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		errs = append(errs, errors.New("DATABASE_URL is required"))
	}

	jwtKey := os.Getenv("JWT_SIGNING_KEY")
	if jwtKey == "" {
		errs = append(errs, errors.New("JWT_SIGNING_KEY is required"))
	}
	if len(jwtKey) < 32 {
		errs = append(errs, errors.New("JWT_SIGNING_KEY must be at least 32 bytes"))
	}

	accessTTL, err := parseDuration("JWT_ACCESS_TTL", "15m")
	if err != nil {
		errs = append(errs, err)
	} else if accessTTL <= 0 {
		errs = append(errs, errors.New("JWT_ACCESS_TTL must be greater than zero"))
	}
	refreshTTL, err := parseDuration("JWT_REFRESH_TTL", "720h")
	if err != nil {
		errs = append(errs, err)
	} else if refreshTTL <= 0 {
		errs = append(errs, errors.New("JWT_REFRESH_TTL must be greater than zero"))
	} else if accessTTL > 0 && refreshTTL <= accessTTL {
		errs = append(errs, errors.New("JWT_REFRESH_TTL must be greater than JWT_ACCESS_TTL"))
	}

	memKiB, err := parseUint32("ARGON2_MEMORY_KIB", 65536)
	if err != nil {
		errs = append(errs, err)
	}
	if memKiB < 65536 {
		errs = append(errs, errors.New("ARGON2_MEMORY_KIB must be >= 65536 (64 MiB) per THREAT_MODEL §2.2"))
	}

	iters, err := parseUint32("ARGON2_ITERATIONS", 3)
	if err != nil {
		errs = append(errs, err)
	}
	if iters < 3 {
		errs = append(errs, errors.New("ARGON2_ITERATIONS must be >= 3 per THREAT_MODEL §2.2"))
	}

	parallelism, err := parseUint8("ARGON2_PARALLELISM", 2)
	if err != nil {
		errs = append(errs, err)
	} else if parallelism == 0 {
		errs = append(errs, errors.New("ARGON2_PARALLELISM must be greater than zero"))
	}

	rlRPS, err := parseFloat64("RATE_LIMIT_RPS", 2.0)
	if err != nil {
		errs = append(errs, err)
	} else if rlRPS <= 0 {
		errs = append(errs, errors.New("RATE_LIMIT_RPS must be greater than zero"))
	}
	rlBurst, err := parseInt("RATE_LIMIT_BURST", 10)
	if err != nil {
		errs = append(errs, err)
	} else if rlBurst <= 0 {
		errs = append(errs, errors.New("RATE_LIMIT_BURST must be greater than zero"))
	}
	trustProxyHeaders, err := parseBool("TRUST_PROXY_HEADERS", false)
	if err != nil {
		errs = append(errs, err)
	}

	if len(errs) > 0 {
		return nil, errors.Join(errs...)
	}

	return &Config{
		Port:              port,
		DatabaseURL:       dbURL,
		JWTSigningKey:     jwtKey,
		JWTAccessTTL:      accessTTL,
		JWTRefreshTTL:     refreshTTL,
		Argon2MemoryKiB:   memKiB,
		Argon2Iterations:  iters,
		Argon2Parallelism: parallelism,
		RateLimitRPS:      rlRPS,
		RateLimitBurst:    rlBurst,
		TrustProxyHeaders: trustProxyHeaders,
		GeminiAPIKey:      os.Getenv("GEMINI_API_KEY"),
		OpenRouterAPIKey:  os.Getenv("OPENROUTER_API_KEY"),
		DeepSeekAPIKey:    os.Getenv("DEEPSEEK_API_KEY"),
	}, nil
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func parseDuration(key, def string) (time.Duration, error) {
	s := envOr(key, def)
	d, err := time.ParseDuration(s)
	if err != nil {
		return 0, fmt.Errorf("%s: invalid duration %q: %w", key, s, err)
	}
	return d, nil
}

func parseUint32(key string, def uint32) (uint32, error) {
	s := os.Getenv(key)
	if s == "" {
		return def, nil
	}
	v, err := strconv.ParseUint(s, 10, 32)
	if err != nil {
		return 0, fmt.Errorf("%s: invalid uint32 %q: %w", key, s, err)
	}
	return uint32(v), nil
}

func parseUint8(key string, def uint8) (uint8, error) {
	s := os.Getenv(key)
	if s == "" {
		return def, nil
	}
	v, err := strconv.ParseUint(s, 10, 8)
	if err != nil {
		return 0, fmt.Errorf("%s: invalid uint8 %q: %w", key, s, err)
	}
	return uint8(v), nil
}

func parseFloat64(key string, def float64) (float64, error) {
	s := os.Getenv(key)
	if s == "" {
		return def, nil
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0, fmt.Errorf("%s: invalid float64 %q: %w", key, s, err)
	}
	return v, nil
}

func parseInt(key string, def int) (int, error) {
	s := os.Getenv(key)
	if s == "" {
		return def, nil
	}
	v, err := strconv.Atoi(s)
	if err != nil {
		return 0, fmt.Errorf("%s: invalid int %q: %w", key, s, err)
	}
	return v, nil
}

func parseBool(key string, def bool) (bool, error) {
	s := os.Getenv(key)
	if s == "" {
		return def, nil
	}
	v, err := strconv.ParseBool(s)
	if err != nil {
		return false, fmt.Errorf("%s: invalid boolean %q: %w", key, s, err)
	}
	return v, nil
}
