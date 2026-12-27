// Package middleware holds what every request goes through: LogSanitizer, then JWTAuth and RateLimiter on
// authenticated routes.
package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

type contextKey string

const userIDKey contextKey = "user_id"

// JWTAuth refuses any request without a valid, unexpired JWT signed by this server (INV-AUTH-01). Everything
// after it knows the user by the JWT sub alone (INV-AUTH-04, M-AUTH-06).
type JWTAuth struct {
	signingKey []byte
}

// NewJWTAuth takes the server's HMAC-SHA256 key (INV-AUTH-03).
func NewJWTAuth(signingKey string) *JWTAuth {
	return &JWTAuth{signingKey: []byte(signingKey)}
}

func (a *JWTAuth) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw := extractBearerToken(r)
		if raw == "" {
			writeUnauthorized(w)
			return
		}

		token, err := jwt.Parse(raw, func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, jwt.ErrSignatureInvalid
			}
			return a.signingKey, nil
		},
			// HS256 only, the algorithm this server signs with (CWE-347, algorithm confusion).
			jwt.WithValidMethods([]string{"HS256"}),
			jwt.WithExpirationRequired(),
			jwt.WithIssuer("wisemoney-edge"),
		)

		if err != nil || !token.Valid {
			writeUnauthorized(w)
			return
		}

		sub, err := token.Claims.GetSubject()
		if err != nil || sub == "" {
			writeUnauthorized(w)
			return
		}

		ctx := context.WithValue(r.Context(), userIDKey, sub)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// UserIDFromContext returns the user JWTAuth validated, or "" on a route without it.
func UserIDFromContext(ctx context.Context) string {
	v, _ := ctx.Value(userIDKey).(string)
	return v
}

func extractBearerToken(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if !strings.HasPrefix(h, "Bearer ") {
		return ""
	}
	return strings.TrimPrefix(h, "Bearer ")
}

func writeUnauthorized(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusUnauthorized)
	_, _ = w.Write([]byte(`{"error":"unauthorized"}`))
}
