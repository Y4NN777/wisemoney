package middleware

import (
	"log/slog"
	"net/http"
	"time"
)

// responseRecorder keeps the status code and never the body (INV-PROXY-02).
type responseRecorder struct {
	http.ResponseWriter
	status      int
	wroteHeader bool
}

func (rr *responseRecorder) WriteHeader(status int) {
	if rr.wroteHeader {
		return
	}
	rr.wroteHeader = true
	rr.status = status
	rr.ResponseWriter.WriteHeader(status)
}

func (rr *responseRecorder) Unwrap() http.ResponseWriter {
	return rr.ResponseWriter
}

// LogSanitizer logs method, path, status, latency and user ID. Never headers (they carry the JWT), API keys
// or bodies (they may carry financial context): INV-PROXY-02, M-KEY-04, M-PROXY-03, THREAT_MODEL §2.8.
func LogSanitizer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		rr := &responseRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rr, r)

		// The user ID is empty on routes without authentication.
		userID := UserIDFromContext(r.Context())
		if userID == "" {
			userID = "-"
		}

		slog.InfoContext(r.Context(), "http_request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rr.status,
			"latency_ms", time.Since(start).Milliseconds(),
			"user_id", userID,
		)
	})
}
