// Package auth registers users, logs them in and refreshes their tokens.
//
//   - INV-AUTH-02: passwords are stored as Argon2id PHC strings, never in plaintext.
//   - INV-AUTH-03: JWTs are signed with a key that never leaves the server.
//   - INV-AUTH-04, M-AUTH-06: a user is known by the JWT sub, never by an ID the client sends.
//   - M-AUTH-01: attempts are limited per IP and per account.
//   - M-AUTH-03: an unknown account and a wrong password answer the same, in the same time.
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"golang.org/x/crypto/argon2"

	"github.com/y4nn/wisemoney/services/edge/internal/config"
	"github.com/y4nn/wisemoney/services/edge/internal/httpjson"
	"github.com/y4nn/wisemoney/services/edge/internal/store"
)

// emailRE only rejects what is plainly not an address; nothing proves an address but a message sent to it.
var emailRE = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

// minPasswordLen is a floor (NFR-SEC-05, M-KEY-01), not a strength measure.
const minPasswordLen = 12

// maxPasswordLen keeps a huge password from exhausting memory and CPU in Argon2id (CWE-400). The router's
// body limit comes first; this one holds if that limit grows.
const maxPasswordLen = 128

// maxEmailLen is the longest address RFC 5321 allows.
const maxEmailLen = 254

// Service handles auth HTTP endpoints.
type Service struct {
	cfg    *config.Config
	users  *store.UserRepository
	tokens *store.RefreshTokenRepository
	// dummyPHC is checked when no user is found, so both answers take the same time (M-AUTH-03). It must be
	// hashed with the parameters of real passwords: cheaper ones would show in the timing.
	dummyPHC             string
	authIPAttempts       *attemptLimiter
	loginAccountAttempts *attemptLimiter
}

// NewService panics when the system has no working random generator: nothing here is safe without one.
func NewService(cfg *config.Config, users *store.UserRepository, tokens *store.RefreshTokenRepository) *Service {
	dummy, err := hashPassword("dummy-password-wisemoney-placeholder", cfg)
	if err != nil {
		panic("auth: NewService: failed to compute dummy PHC (RNG unavailable): " + err.Error())
	}
	return &Service{
		cfg: cfg, users: users, tokens: tokens, dummyPHC: dummy,
		authIPAttempts:       newAttemptLimiter(authAttemptLimit, authAttemptWindow),
		loginAccountAttempts: newAttemptLimiter(authAttemptLimit, authAttemptWindow),
	}
}

// validateCredentialLengths runs before Argon2id (CWE-400). Its error names the field, so callers must
// answer with a generic 400 instead of repeating it (M-AUTH-03).
func validateCredentialLengths(email, password string) error {
	if len(email) > maxEmailLen {
		return errors.New("email exceeds maximum length")
	}
	if len(password) > maxPasswordLen {
		return errors.New("password exceeds maximum length")
	}
	return nil
}

// HandleRegister handles POST /v1/auth/register. A 409 tells that an address is registered: an accepted
// trade-off (M-AUTH-03, THREAT_MODEL §2.3), kept quiet by a generic message.
func (s *Service) HandleRegister(w http.ResponseWriter, r *http.Request) {
	if !s.authIPAttempts.allow(requestIP(r, s.cfg.TrustProxyHeaders)) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "rate_limit_exceeded", "too many authentication attempts")
		return
	}

	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpjson.DecodeObject(r.Body, &body); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large", "request body exceeds limit")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_request", "malformed request body")
		return
	}

	if body.Email == "" || !emailRE.MatchString(body.Email) {
		writeError(w, http.StatusBadRequest, "invalid_request", "invalid email address")
		return
	}
	if len(body.Password) < minPasswordLen {
		writeError(w, http.StatusBadRequest, "invalid_request", "password does not meet minimum requirements")
		return
	}
	if err := validateCredentialLengths(body.Email, body.Password); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "invalid request")
		return
	}

	hash, err := hashPassword(body.Password, s.cfg)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "registration failed")
		return
	}

	_, err = s.users.Create(r.Context(), body.Email, hash)
	if err != nil {
		// 23505 is PostgreSQL's unique violation; the message does not name the address (M-AUTH-03).
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			writeError(w, http.StatusConflict, "conflict", "account conflict")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal_error", "registration failed")
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_, _ = w.Write([]byte(`{"status":"created"}`))
}

// HandleLogin handles POST /v1/auth/login.
func (s *Service) HandleLogin(w http.ResponseWriter, r *http.Request) {
	if !s.authIPAttempts.allow(requestIP(r, s.cfg.TrustProxyHeaders)) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "rate_limit_exceeded", "too many authentication attempts")
		return
	}

	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpjson.DecodeObject(r.Body, &body); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large", "request body exceeds limit")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_request", "malformed request body")
		return
	}
	if !s.loginAccountAttempts.allow(accountAttemptKey(body.Email)) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "rate_limit_exceeded", "too many authentication attempts")
		return
	}

	user, err := s.users.FindByEmail(r.Context(), body.Email)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "login failed")
		return
	}

	// The Argon2id cost is paid whether or not the account exists (M-AUTH-03).
	hashToCheck := s.dummyPHC
	if user != nil {
		hashToCheck = user.PasswordHash
	}

	ok, err := verifyPassword(body.Password, hashToCheck)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "login failed")
		return
	}

	if user == nil || !ok {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "invalid credentials")
		return
	}

	accessToken, err := s.issueAccessJWT(user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "login failed")
		return
	}

	rawRefresh, tokenHash, err := generateRefreshToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "login failed")
		return
	}

	_, err = s.tokens.Create(r.Context(), user.ID, tokenHash, time.Now().UTC().Add(s.cfg.JWTRefreshTTL))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "login failed")
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"access_token":  accessToken,
		"refresh_token": rawRefresh,
		"token_type":    "Bearer",
		"expires_in":    int(s.cfg.JWTAccessTTL.Seconds()),
	})
}

// HandleRefresh handles POST /v1/auth/refresh. A token works once: one presented again, or beaten by a
// concurrent request, revokes every token of its user (M-AUTH-05, THREAT_MODEL §2.2).
func (s *Service) HandleRefresh(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := httpjson.DecodeObject(r.Body, &body); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large", "request body exceeds limit")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_request", "malformed request body")
		return
	}

	if body.RefreshToken == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "refresh_token is required")
		return
	}

	tokenHash := hashRefreshToken(body.RefreshToken)

	found, err := s.tokens.FindByTokenHash(r.Context(), tokenHash)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "refresh failed")
		return
	}
	if found == nil {
		writeError(w, http.StatusUnauthorized, "invalid_token", "invalid or expired token")
		return
	}

	// Used twice: someone may have stolen it, so every token of the user goes.
	if found.RevokedAt != nil {
		_ = s.tokens.RevokeAllForUser(r.Context(), found.UserID)
		writeError(w, http.StatusUnauthorized, "invalid_token", "invalid or expired token")
		return
	}

	if !found.ExpiresAt.After(time.Now().UTC()) {
		writeError(w, http.StatusUnauthorized, "invalid_token", "invalid or expired token")
		return
	}

	user, err := s.users.FindByID(r.Context(), found.UserID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "refresh failed")
		return
	}
	if user == nil {
		_ = s.tokens.RevokeAllForUser(r.Context(), found.UserID)
		writeError(w, http.StatusUnauthorized, "invalid_token", "invalid or expired token")
		return
	}

	rawRefresh, newTokenHash, err := generateRefreshToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "refresh failed")
		return
	}

	accessToken, err := s.issueAccessJWT(user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "refresh failed")
		return
	}

	_, rotated, err := s.tokens.Rotate(
		r.Context(),
		found.ID,
		user.ID,
		newTokenHash,
		time.Now().UTC().Add(s.cfg.JWTRefreshTTL),
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "refresh failed")
		return
	}
	if !rotated {
		_ = s.tokens.RevokeAllForUser(r.Context(), user.ID)
		writeError(w, http.StatusUnauthorized, "invalid_token", "invalid or expired token")
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"access_token":  accessToken,
		"refresh_token": rawRefresh,
		"token_type":    "Bearer",
		"expires_in":    int(s.cfg.JWTAccessTTL.Seconds()),
	})
}

type claims struct {
	jwt.RegisteredClaims
}

// issueAccessJWT signs a short-lived access JWT (INV-AUTH-03, M-AUTH-05).
func (s *Service) issueAccessJWT(userID string) (string, error) {
	now := time.Now().UTC()
	c := claims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.cfg.JWTAccessTTL)),
			Issuer:    "wisemoney-edge",
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, c)
	return token.SignedString([]byte(s.cfg.JWTSigningKey))
}

// hashPassword returns an Argon2id PHC string (https://github.com/P-H-C/phc-string-format).
func hashPassword(password string, cfg *config.Config) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("auth: generating argon2id salt: %w", err)
	}

	hash := argon2.IDKey(
		[]byte(password),
		salt,
		cfg.Argon2Iterations,
		cfg.Argon2MemoryKiB,
		cfg.Argon2Parallelism,
		32,
	)

	return encodeArgon2idPHC(salt, hash, cfg.Argon2MemoryKiB, cfg.Argon2Iterations, cfg.Argon2Parallelism), nil
}

// encodeArgon2idPHC uses unpadded base64, as the PHC format requires.
func encodeArgon2idPHC(salt, hash []byte, memKiB, iters uint32, par uint8) string {
	b64Salt := base64.RawStdEncoding.EncodeToString(salt)
	b64Hash := base64.RawStdEncoding.EncodeToString(hash)
	return fmt.Sprintf(
		"$argon2id$v=19$m=%d,t=%d,p=%d$%s$%s",
		memKiB, iters, par, b64Salt, b64Hash,
	)
}

// verifyPassword returns an error only when the stored string is malformed; a wrong password is
// (false, nil).
func verifyPassword(password, encodedHash string) (bool, error) {
	memKiB, iters, par, salt, storedHash, err := parseArgon2idPHC(encodedHash)
	if err != nil {
		return false, fmt.Errorf("auth: verifyPassword: %w", err)
	}

	derived := argon2.IDKey([]byte(password), salt, iters, memKiB, par, uint32(len(storedHash)))

	// No early exit on mismatch (M-AUTH-03).
	if subtle.ConstantTimeCompare(derived, storedHash) == 1 {
		return true, nil
	}
	return false, nil
}

// parseArgon2idPHC reads $argon2id$v=19$m=<KiB>,t=<iterations>,p=<parallelism>$<salt>$<hash> and refuses
// anything else.
func parseArgon2idPHC(encoded string) (memKiB, iters uint32, par uint8, salt, hash []byte, err error) {
	// The leading $ gives an empty first part.
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 {
		return 0, 0, 0, nil, nil, errors.New("invalid PHC string: wrong number of fields")
	}
	if parts[1] != "argon2id" {
		return 0, 0, 0, nil, nil, fmt.Errorf("invalid PHC string: unsupported algorithm %q", parts[1])
	}
	if parts[2] != "v=19" {
		return 0, 0, 0, nil, nil, fmt.Errorf("invalid PHC string: unsupported version %q", parts[2])
	}

	memKiB, iters, par, err = parseArgon2Params(parts[3])
	if err != nil {
		return 0, 0, 0, nil, nil, err
	}

	salt, err = base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return 0, 0, 0, nil, nil, fmt.Errorf("invalid PHC string: bad salt encoding: %w", err)
	}

	hash, err = base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil {
		return 0, 0, 0, nil, nil, fmt.Errorf("invalid PHC string: bad hash encoding: %w", err)
	}

	return memKiB, iters, par, salt, hash, nil
}

// parseArgon2Params reads "m=<KiB>,t=<iterations>,p=<parallelism>".
func parseArgon2Params(params string) (memKiB, iters uint32, par uint8, err error) {
	for _, kv := range strings.Split(params, ",") {
		pair := strings.SplitN(kv, "=", 2)
		if len(pair) != 2 {
			return 0, 0, 0, fmt.Errorf("invalid PHC params segment %q", kv)
		}
		v, parseErr := strconv.ParseUint(pair[1], 10, 64)
		if parseErr != nil {
			return 0, 0, 0, fmt.Errorf("invalid PHC param %q: %w", kv, parseErr)
		}
		switch pair[0] {
		case "m":
			memKiB = uint32(v)
		case "t":
			iters = uint32(v)
		case "p":
			par = uint8(v)
		default:
			return 0, 0, 0, fmt.Errorf("unknown PHC param key %q", pair[0])
		}
	}
	if memKiB == 0 || iters == 0 || par == 0 {
		return 0, 0, 0, errors.New("invalid PHC params: m, t, and p must all be non-zero")
	}
	// Far above any real setting: these only stop a corrupted or forged string from exhausting memory or CPU
	// (CWE-20).
	const maxMemKiB = 1 << 20 // 1 GiB
	const maxIters = 64
	if memKiB > maxMemKiB {
		return 0, 0, 0, fmt.Errorf("invalid PHC params: m=%d exceeds maximum %d KiB", memKiB, maxMemKiB)
	}
	if iters > maxIters {
		return 0, 0, 0, fmt.Errorf("invalid PHC params: t=%d exceeds maximum %d", iters, maxIters)
	}
	return memKiB, iters, par, nil
}

// generateRefreshToken returns a random token and its SHA-256: the client gets the token once, only the hash
// is stored (M-AUTH-04, data-model.md §B.2).
func generateRefreshToken() (raw, hash string, err error) {
	b := make([]byte, 32) // 256 bits — exceeds the 128-bit minimum (M-AUTH-04).
	if _, err = rand.Read(b); err != nil {
		return "", "", fmt.Errorf("auth: generating refresh token: %w", err)
	}
	raw = hex.EncodeToString(b)
	hash = hashRefreshToken(raw)
	return raw, hash, nil
}

// hashRefreshToken returns the SHA-256 hex of a raw refresh token for lookup.
func hashRefreshToken(raw string) string {
	h := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(h[:])
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"error":   code,
		"message": message,
	})
}
