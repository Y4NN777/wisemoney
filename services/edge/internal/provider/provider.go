// Package provider calls the AI providers and falls back from one to the next.
//
//   - INV-PROXY-03: nothing outside this package sees a provider's own response format.
//   - INV-PROXY-04: when every provider fails, an error comes back, never a made-up answer.
//   - FR-AIORCH-05: the fallback is another provider; retrying the same one does not count.
//   - M-PROXY-01: provider URLs are constants, so no request can choose where the server calls (SSRF).
//
// A new provider is an adapter here and its name in taskRouting (router.go).
package provider

import (
	"context"
	"encoding/json"
	"errors"
)

// NormalizedResponse is the one response shape (INV-PROXY-03).
type NormalizedResponse struct {
	Content string

	// Provider names who answered. Never log it beside the content (INV-PROXY-02).
	Provider string
}

// Provider is what an adapter implements.
type Provider interface {
	Name() string
	Dispatch(ctx context.Context, taskType string, payload json.RawMessage) (*NormalizedResponse, error)
}

// ErrProviderUnavailable is what makes the Router try the next provider (FR-AIORCH-05).
var ErrProviderUnavailable = errors.New("provider: unavailable")
