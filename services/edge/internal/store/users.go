package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// User holds what signing in needs, and no financial data (INV-PROXY-01).
type User struct {
	ID           string
	Email        string
	PasswordHash string // Argon2id PHC string (INV-AUTH-02)
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

type UserRepository struct {
	pool *pgxpool.Pool
}

func NewUserRepository(pool *pgxpool.Pool) *UserRepository {
	return &UserRepository{pool: pool}
}

// Create returns the unique violation as it is; the caller must not reveal that the account exists
// (M-AUTH-03).
func (r *UserRepository) Create(ctx context.Context, email, passwordHash string) (*User, error) {
	const q = `
		INSERT INTO users (email, password_hash)
		VALUES ($1, $2)
		RETURNING id, email, password_hash, created_at, updated_at
	`
	var u User
	err := r.pool.QueryRow(ctx, q, email, passwordHash).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("store: users.Create: %w", err)
	}
	return &u, nil
}

// FindByEmail returns (nil, nil) when there is no such user; the caller must answer as for a wrong password
// (M-AUTH-03).
func (r *UserRepository) FindByEmail(ctx context.Context, email string) (*User, error) {
	const q = `
		SELECT id, email, password_hash, created_at, updated_at
		FROM users
		WHERE email = $1
	`
	var u User
	err := r.pool.QueryRow(ctx, q, email).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("store: users.FindByEmail: %w", err)
	}
	return &u, nil
}

// FindByID returns (nil, nil) when the user was deleted since the token was issued (INV-AUTH-03).
func (r *UserRepository) FindByID(ctx context.Context, id string) (*User, error) {
	const q = `
		SELECT id, email, password_hash, created_at, updated_at
		FROM users
		WHERE id = $1
	`
	var u User
	err := r.pool.QueryRow(ctx, q, id).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("store: users.FindByID: %w", err)
	}
	return &u, nil
}
