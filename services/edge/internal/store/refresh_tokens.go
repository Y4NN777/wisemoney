package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RefreshToken is a stored token. Only the SHA-256 is kept, never the token (M-AUTH-04, data-model.md §B.2).
// No financial column may ever be added (INV-PROXY-01).
type RefreshToken struct {
	ID        string
	UserID    string
	TokenHash string
	IssuedAt  time.Time
	ExpiresAt time.Time
	RevokedAt *time.Time // nil = active
}

type RefreshTokenRepository struct {
	pool *pgxpool.Pool
}

func NewRefreshTokenRepository(pool *pgxpool.Pool) *RefreshTokenRepository {
	return &RefreshTokenRepository{pool: pool}
}

func (r *RefreshTokenRepository) Create(ctx context.Context, userID, tokenHash string, expiresAt time.Time) (*RefreshToken, error) {
	const q = `
		INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
		RETURNING id, user_id, token_hash, issued_at, expires_at, revoked_at
	`
	var t RefreshToken
	err := r.pool.QueryRow(ctx, q, userID, tokenHash, expiresAt).Scan(
		&t.ID, &t.UserID, &t.TokenHash, &t.IssuedAt, &t.ExpiresAt, &t.RevokedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("store: refresh_tokens.Create: %w", err)
	}
	return &t, nil
}

// FindByTokenHash also returns a revoked token, so the caller can see it being used again; nil when unknown.
func (r *RefreshTokenRepository) FindByTokenHash(ctx context.Context, hash string) (*RefreshToken, error) {
	const q = `
		SELECT id, user_id, token_hash, issued_at, expires_at, revoked_at
		FROM refresh_tokens
		WHERE token_hash = $1
	`
	var t RefreshToken
	err := r.pool.QueryRow(ctx, q, hash).Scan(
		&t.ID, &t.UserID, &t.TokenHash, &t.IssuedAt, &t.ExpiresAt, &t.RevokedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("store: refresh_tokens.FindByTokenHash: %w", err)
	}
	return &t, nil
}

// Rotate consumes a token and inserts its replacement in one transaction. rotated is false when another
// request consumed it first.
func (r *RefreshTokenRepository) Rotate(
	ctx context.Context,
	presentedID, userID, replacementHash string,
	replacementExpiresAt time.Time,
) (replacement *RefreshToken, rotated bool, err error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, false, fmt.Errorf("store: refresh_tokens.Rotate begin: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, `
		UPDATE refresh_tokens
		SET revoked_at = now()
		WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
	`, presentedID, userID)
	if err != nil {
		return nil, false, fmt.Errorf("store: refresh_tokens.Rotate revoke: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return nil, false, nil
	}

	const insert = `
		INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
		RETURNING id, user_id, token_hash, issued_at, expires_at, revoked_at
	`
	var created RefreshToken
	if err := tx.QueryRow(ctx, insert, userID, replacementHash, replacementExpiresAt).Scan(
		&created.ID,
		&created.UserID,
		&created.TokenHash,
		&created.IssuedAt,
		&created.ExpiresAt,
		&created.RevokedAt,
	); err != nil {
		return nil, false, fmt.Errorf("store: refresh_tokens.Rotate create: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, fmt.Errorf("store: refresh_tokens.Rotate commit: %w", err)
	}
	return &created, true, nil
}

// RevokeAllForUser answers the reuse of a token (THREAT_MODEL §2.2).
func (r *RefreshTokenRepository) RevokeAllForUser(ctx context.Context, userID string) error {
	const q = `
		UPDATE refresh_tokens
		SET revoked_at = now()
		WHERE user_id = $1 AND revoked_at IS NULL
	`
	_, err := r.pool.Exec(ctx, q, userID)
	if err != nil {
		return fmt.Errorf("store: refresh_tokens.RevokeAllForUser: %w", err)
	}
	return nil
}

// DeleteExpiredRevoked is table hygiene (data-model.md §B.2), for a periodic job.
func (r *RefreshTokenRepository) DeleteExpiredRevoked(ctx context.Context) error {
	const q = `DELETE FROM refresh_tokens WHERE expires_at < now() AND revoked_at IS NOT NULL`
	_, err := r.pool.Exec(ctx, q)
	if err != nil {
		return fmt.Errorf("store: refresh_tokens.DeleteExpiredRevoked: %w", err)
	}
	return nil
}
