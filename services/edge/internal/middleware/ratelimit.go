package middleware

import (
	"net/http"
	"sync"
	"time"
)

type bucket struct {
	tokens     float64
	lastRefill time.Time
}

// RateLimiter is a token bucket per user, keyed on the JWT sub so nobody shares a pool (INV-AUTH-04). It
// lives in this process and starts afresh with it: accepted at this scale (THREAT_MODEL §2.8). Several instances
// would need Redis (ARCHITECTURE §11).
type RateLimiter struct {
	rps      float64 // token refill rate (tokens per second)
	capacity float64 // maximum burst capacity
	idleTTL  time.Duration

	mu          sync.Mutex
	buckets     map[string]*bucket
	now         func() time.Time
	lastCleanup time.Time
}

// NewRateLimiter allows rps requests a second, and burst at once.
func NewRateLimiter(rps float64, burst int) *RateLimiter {
	return &RateLimiter{
		rps:      rps,
		capacity: float64(burst),
		idleTTL:  maxDuration(time.Minute, 2*time.Duration(float64(time.Second)*float64(burst)/rps)),
		buckets:  make(map[string]*bucket),
		now:      time.Now,
	}
}

// Middleware must run after JWTAuth, which puts the user in the context.
func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		userID := UserIDFromContext(r.Context())
		if userID == "" {
			writeUnauthorized(w)
			return
		}

		if !rl.allow(userID) {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"error":"rate_limit_exceeded"}`))
			return
		}

		next.ServeHTTP(w, r)
	})
}

func (rl *RateLimiter) allow(userID string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := rl.now()
	if rl.lastCleanup.IsZero() || now.Sub(rl.lastCleanup) >= time.Minute {
		rl.removeIdle(now)
		rl.lastCleanup = now
	}
	b, ok := rl.buckets[userID]
	if !ok {
		rl.buckets[userID] = &bucket{tokens: rl.capacity, lastRefill: now}
		b = rl.buckets[userID]
	}

	elapsed := now.Sub(b.lastRefill).Seconds()
	b.tokens = min(rl.capacity, b.tokens+elapsed*rl.rps)
	b.lastRefill = now

	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

func (rl *RateLimiter) removeIdle(now time.Time) {
	for userID, bucket := range rl.buckets {
		if now.Sub(bucket.lastRefill) >= rl.idleTTL {
			delete(rl.buckets, userID)
		}
	}
}

func min(a, b float64) float64 {
	if a < b {
		return a
	}
	return b
}

func maxDuration(a, b time.Duration) time.Duration {
	if a > b {
		return a
	}
	return b
}
